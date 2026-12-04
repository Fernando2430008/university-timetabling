import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { HOURS, isClassHour } from './calendar.mjs';
import { DEFAULT_OPTIONS } from './genetic-options.mjs';
import { HARD_RULES, TimetableError, auditSchedule, prepareTimetable } from './timetable.mjs';
import { placeTutorials } from './tutoring.mjs';

export { DEFAULT_OPTIONS };
const script = fileURLToPath(new URL('./genetic.py', import.meta.url));
const windows = process.platform === 'win32';
const localPython = fileURLToPath(new URL(windows ? '../.venv/Scripts/python.exe' : '../.venv/bin/python', import.meta.url));
function python() {
    if (process.env.TIMETABLE_PYTHON) return process.env.TIMETABLE_PYTHON;
    if (!process.env.VIRTUAL_ENV && existsSync(localPython)) return localPython;
    return windows ? 'python' : 'python3';
}

function readOptions(options) {
    const values = { ...DEFAULT_OPTIONS, ...options };
    const { seed, population, generations, mutation } = values;
    if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295 ||
        !Number.isInteger(population) || population < 4 || population > 96 ||
        !Number.isInteger(generations) || generations < 1 || generations > 500 ||
        !Number.isFinite(mutation) || mutation < 0.005 || mutation > 0.5) {
        throw new TimetableError('invalid_input', 'Revisa los parámetros de la búsqueda genética.');
    }
    return { seed, population, generations, mutation };
}

function buildExhaustedDiagnostics(model, conflicts, audit) {
    const ruleSummaries = Object.entries(audit.hard)
        .filter(([, count]) => count > 0)
        .map(([rule, count]) => `${HARD_RULES[rule]}: ${count} conflicto(s)`);
    const affectedGroups = new Map();
    const affectedTeachers = new Map();
    const affectedCourses = new Map();

    for (const i of conflicts) {
        const course = model.events[i];
        const groupName = model.groupNames?.get(course.group_id) ?? String(course.group_id);
        const teacherName = model.teachers.get(course.teacher_id)?.name ?? 'Docente';
        affectedGroups.set(groupName, (affectedGroups.get(groupName) ?? 0) + 1);
        affectedTeachers.set(teacherName, (affectedTeachers.get(teacherName) ?? 0) + 1);
        affectedCourses.set(`${course.name} (${groupName})`, (affectedCourses.get(`${course.name} (${groupName})`) ?? 0) + 1);
    }

    const diagnostics = [{
        category: 'search_exhausted',
        title: `Quedaron ${audit.hardTotal} conflicto(s) sin resolver`,
        summary: `El mejor horario encontrado acomodó ${audit.scheduled} sesiones, pero mantuvo ${audit.hardTotal} infracción(es) dura(s) tras completar las generaciones configuradas.`,
        items: [
            ...ruleSummaries,
            ...(affectedCourses.size ? [`Materias con conflicto: ${[...affectedCourses.keys()].slice(0, 6).join(', ')}`] : []),
            ...(affectedTeachers.size ? [`Docentes implicados: ${[...affectedTeachers.keys()].slice(0, 6).join(', ')}`] : []),
        ],
        suggestion: 'Prueba aumentar las generaciones o la población en Evolución, cambiar la semilla, o ampliar la disponibilidad de los docentes implicados en Datos.',
        actionRoute: '/evolution',
    }];

    const details = [
        ...ruleSummaries,
        ...(affectedGroups.size ? [`Grupos con conflicto: ${[...affectedGroups.keys()].join(', ')}`] : []),
        ...(affectedTeachers.size ? [`Docentes implicados: ${[...affectedTeachers.keys()].join(', ')}`] : []),
    ];
    return { details, diagnostics };
}

function prepare(input, initialSchedule) {
    const startedAt = performance.now();
    const model = prepareTimetable(input);
    const options = readOptions(input.options);
    if (!Array.isArray(initialSchedule)) throw new TimetableError('invalid_input', 'El horario inicial debe ser una lista.');
    const history = [];
    const courses = [...model.courses.values()].filter(course => course.tutoring !== true);
    const problem = {
        options, initialSchedule: initialSchedule.filter(entry => Number.isSafeInteger(entry?.course_id) &&
            Number.isSafeInteger(entry.room_id) && Number.isSafeInteger(entry.start_slot)),
        preferEarlyHours: model.preferEarlyHours,
        classHours: Array.from({ length: HOURS }, (_, h) => isClassHour(h)),
        fixedTeachers: [...model.fixedTeachers], fixedGroups: [...model.fixedGroups],
        courses: courses.map(course => ({
            id: course.id, teacher: course.teacher_id, group: course.group_id,
            sessions: course.weekly_sessions, dailyMax: course.dailyMax,
            choices: course.options.map(o => [o.slot, o.room, o.roomKey, o.groupKey, o.teacherKey, o.dayKey]),
        })),
    };

    function finish({ genes = [], conflicts = [] }) {
        const regular = genes.map((choice, index) => {
            const course = model.events[index];
            const { room, slot } = course.options[choice];
            return { course_id: course.id, room_id: room, start_slot: slot };
        });
        const audit = auditSchedule(model, regular);
        const metrics = { history, options, elapsedMs: Math.round(performance.now() - startedAt) };
        if (audit.hardTotal) {
            return { ...metrics, status: 'search_exhausted', audit,
                error: 'No se encontró un horario completamente libre de conflictos dentro del límite actual.',
                ...buildExhaustedDiagnostics(model, conflicts, audit) };
        }
        const { schedule, pendingTutorials } = placeTutorials(model, regular);
        schedule.sort((a, b) => a.room_id - b.room_id || a.start_slot - b.start_slot);
        return { ...metrics, status: 'solved', audit: auditSchedule(model, schedule),
            schedule, fixed: model.fixed, pendingTutorials };
    }
    return { problem, history, finish };
}

function readMessage(line, history, onProgress) {
    const message = JSON.parse(line);
    if (message.type === 'result') return message;
    history.push(message.entry);
    onProgress(message.entry);
}

export function solveTimetable(input, onProgress = () => {}, initialSchedule = input?.initialSchedule ?? []) {
    const { problem, history, finish } = prepare(input, initialSchedule);
    if (!problem.courses.length) return finish({});
    const run = spawnSync(python(), [script], { input: JSON.stringify(problem), encoding: 'utf8', windowsHide: true });
    if (run.error) throw run.error;
    if (run.status !== 0) throw new Error(run.stderr || 'El proceso de Python se interrumpió.');
    let result;
    for (const line of run.stdout.trimEnd().split('\n')) {
        result = readMessage(line, history, onProgress);
    }
    return finish(result);
}

// La API transmite cada generación y termina el proceso de Python al cancelar la búsqueda.
export async function solveTimetableAsync(input, onProgress, signal) {
    const { problem, history, finish } = prepare(input, input?.initialSchedule ?? []);
    if (!problem.courses.length) return finish({});
    const child = spawn(python(), [script], { signal, windowsHide: true });
    let stderr = '';
    child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
    const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
    let result;
    const closed = new Promise((resolve, reject) => {
        child.once('error', reject);
        child.stdin.once('error', reject);
        child.once('close', code => code === 0 ? resolve() : reject(new Error(stderr || 'El proceso de Python se interrumpió.')));
    });
    try {
        child.stdin.end(JSON.stringify(problem));
        await Promise.all([closed, (async () => {
            for await (const line of lines) result = readMessage(line, history, onProgress);
        })()]);
        return finish(result);
    } finally {
        lines.close();
        child.kill();
    }
}
