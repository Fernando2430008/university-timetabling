import { DAYS, HOURS, TIME_SLOTS, isClassSlot } from '../../../backend/calendar.mjs';
import { INITIAL_TEACHERS } from './initialData.js';
import { GROUP_CAPACITY, MAX_GROUPS, personalGroupCount, teacherForGroup } from './teachingAssignments.js';
import { OBSERVED_SLOTS, SOURCE_COURSES, SOURCE_GROUPS, SOURCE_NAMES, SOURCE_RESERVES } from './iti2018-data.js';

import original from './iti2018-original.json' with { type: 'json' };
export { original };
export const REFERENCE_TERMS = [...new Set(SOURCE_GROUPS.map(([id]) => Math.floor(id / 100)))];
export const REFERENCE_GROUP_COUNTS = Object.fromEntries(REFERENCE_TERMS.map(term => [
    term, SOURCE_GROUPS.filter(([id]) => Math.floor(id / 100) === term).length,
]));
export const ACADEMIC_TERMS = Array.from({ length: 10 }, (_, index) => index + 1);

export const SOURCE_NOTES = [
    'Matriz ITI aporta la carga y los docentes por grupo. La hoja ITI identifica a los docentes de las filas compartidas y recupera las seis sesiones de Lógica Computacional de ITI 2-1 y las seis de ITI 2-2.',
    'La disponibilidad parte del DOCX. Para Juan M. Ornelas se conservaron los bloques del lunes y martes de 14:55 y 15:50 registrados en Excel (excluyendo 14:00 porque el DOCX llega a 14:45), y para Omar Jasso Luna se conserva el bloque de 07:00 del grupo ITI 5-2.',
    'La fila 14 de ITI contiene cuatro sesiones de Matemáticas Discretas para ITI 2-3 y cinco de Graficación y Seminario para ITI 7-1. Esos grupos comienzan a las 13:00 en los días indicados.',
    'Inglés, Tutoría, Valores del Ser y Habilidades del Pensamiento tienen franjas en la referencia histórica. Cuando falta el docente de una reserva, se comprueba la ocupación del grupo. En ITI 5-1 se respeta la asignación de Habilidades Organizacionales a Myriam registrada en la hoja ITI.',
    'Cada grupo tiene un aula virtual. El Excel no especifica salones físicos ni matrículas por grupo.',
];

const DOUBLE_SESSIONS = new Set([27, 53, 54, 61]);
const CLASS_SLOTS = Array.from({ length: DAYS.length * HOURS }, (_, slot) => slot).filter(isClassSlot);

export function nameGroup(id, prefix = '') {
    return `${prefix}${Math.floor(id / 100)}-${id % 100}`;
}

export function referenceTeachers() {
    return Object.entries(SOURCE_NAMES).map(([key, name]) => {
        const id = Number(key);
        const observed = OBSERVED_SLOTS[id];
        if (observed) return { id, name, available_slots: observed, source: 'Horario histórico · ITI' };
        const availability = INITIAL_TEACHERS.find(teacher => teacher.id === id).availability;
        if (id === 9) {
            return {
                id, name,
                source: 'DOCX y horario histórico',
                availability: Object.fromEntries(Object.entries(availability).map(([day, times]) => [
                    day,
                    day === DAYS[0] || day === DAYS[1]
                        ? { ...times, [TIME_SLOTS[9]]: false, [TIME_SLOTS[10]]: true, [TIME_SLOTS[11]]: true }
                        : times,
                ])),
            };
        }
        if (id === 20) {
            return {
                id, name,
                source: 'DOCX y horario histórico',
                availability: Object.fromEntries(Object.entries(availability).map(([day, times]) => [
                    day, { ...times, [TIME_SLOTS[0]]: true },
                ])),
            };
        }
        return { id, name, availability, source: 'Disponibilidad del DOCX' };
    });
}

export function referenceInstance(terms = REFERENCE_TERMS, groupCounts = {}) {
    const groups = original.filter(group => {
        const term = Math.floor(group.id / 100);
        return terms.includes(term) && group.id % 100 <= (groupCounts[term] ?? REFERENCE_GROUP_COUNTS[term]);
    });
    const rooms = groups.map(group => {
        const shift = SOURCE_GROUPS.find(([id]) => id === group.id)[1];
        const extra = group.lessons.flatMap(([, , slots]) => slots).filter(slot => shift === 'Vespertino' && slot % HOURS < 8);
        return {
            id: group.id, name: nameGroup(group.id, 'ITI '), group_id: group.id, capacity: GROUP_CAPACITY, shift,
            visible_hours: extra.length ? Array.from({ length: 10 }, (_, i) => i + 7) : undefined,
            available_slots: CLASS_SLOTS.filter(slot => (shift === 'Matutino' ? slot % HOURS < 8 : slot % HOURS > 8) || extra.includes(slot)),
            tutoring_slots: CLASS_SLOTS,
        };
    });
    const teachers = referenceTeachers();
    const selectedGroups = new Set(rooms.map(room => room.group_id));
    const courses = SOURCE_COURSES.filter(([, group]) => selectedGroups.has(group))
        .map(([sourceRow, group_id, name, teacher_id, weekly_sessions]) => {
            const room = rooms.find(item => item.id === group_id);
            const course = { id: group_id * 100 + sourceRow, sourceRow, group_id, name, teacher_id, weekly_sessions,
                max_per_day: DOUBLE_SESSIONS.has(sourceRow) ? 2 : Math.ceil(weekly_sessions / DAYS.length) };
            if (room.visible_hours) {
                const group = groups.find(item => item.id === group_id);
                const documented = group.lessons.find(([row]) => row === sourceRow)[2];
                course.available_slots = room.available_slots.filter(slot => slot % HOURS > 8 || documented.includes(slot));
            }
            return course;
        });
    const fixed = groups.flatMap(group => group.lessons.filter(([row]) => row === null).flatMap(([, text, slots]) =>
        slots.map(start_slot => {
            const reserve = SOURCE_RESERVES.find(([room, slot]) => room === group.id && slot === start_slot);
            return { room_id: group.id, start_slot, name: text.split('\n')[0].trim(), teacher_id: reserve?.[3] ?? null };
        })));
    const used = new Set([...courses, ...fixed].map(item => item.teacher_id));
    return { teachers: teachers.filter(teacher => used.has(teacher.id)), rooms, courses, fixed };
}

export function personalInstance(studentsByQuarter, teachers, allCourses, constraints, terms = ACADEMIC_TERMS, groupCounts = {}) {
    const rooms = [];
    const courses = [];
    for (const quarter of terms) {
        const count = Number(studentsByQuarter[quarter]) || 0;
        const quarterCourses = allCourses.filter(course => Number(course.cuatrimestre) === quarter);
        const groupCount = personalGroupCount(count, groupCounts[quarter]);
        if (!Number.isInteger(groupCount) || groupCount < 1 || groupCount > MAX_GROUPS) {
            throw new Error(`El cuatrimestre ${quarter} admite entre 1 y ${MAX_GROUPS} grupos.`);
        }
        if (count > groupCount * GROUP_CAPACITY) {
            throw new Error(`El cuatrimestre ${quarter} tiene ${count} alumnos. Selecciona al menos ${Math.ceil(count / GROUP_CAPACITY)} grupos para respetar el límite de ${GROUP_CAPACITY} por aula.`);
        }
        for (let index = 1; index <= groupCount; index++) {
            const id = quarter * 100 + index;
            const students = groupCounts[quarter] == null ? Math.min(GROUP_CAPACITY, count - (index - 1) * GROUP_CAPACITY)
                : Math.floor(count / groupCount) + (index <= count % groupCount ? 1 : 0);
            rooms.push({ id, name: nameGroup(id), group_id: id, capacity: GROUP_CAPACITY, students, shift: 'Jornada completa' });
            for (const course of quarterCourses) {
                courses.push({
                    ...course, id: courses.length + 1, teacher_id: teacherForGroup(course, id),
                    max_per_day: course.max_per_day ?? course.weekly_sessions ?? course.duration ?? 1,
                    group_id: id, students,
                });
            }
        }
    }
    return { teachers, rooms, courses, constraints };
}
