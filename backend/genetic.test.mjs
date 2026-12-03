import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ACADEMIC_TERMS, referenceInstance, REFERENCE_GROUP_COUNTS, REFERENCE_TERMS, personalInstance, original } from '../frontend/src/utils/instances.js';
import { analyzeWorkload } from '../frontend/src/utils/workloadAnalysis.js';
import { storage } from '../frontend/src/utils/storage.js';
import { newAvailabilityInstance, newAvailabilityTeachers, NEW_AVAILABILITY_MAX_HOUR } from '../frontend/src/utils/newAvailability.js';
import { INITIAL_COURSES, INITIAL_TEACHERS, TERM_WEEKS } from '../frontend/src/utils/initialData.js';
import { HOURS, TIME_SLOTS, slotDay } from './calendar.mjs';
import { updateStoredCurriculum } from '../frontend/src/utils/curriculum.js';
import { solveTimetable } from './genetic.mjs';
import { auditSchedule, prepareTimetable } from './timetable.mjs';
import { courseTeachers, setTeacherCourses, teacherForGroup, withDefaultTeachers } from '../frontend/src/utils/teachingAssignments.js';
import { isCai, isEnglish, withGroupActivities } from '../frontend/src/utils/groupActivities.js';
import { allCourseRelations, buildBipartiteGraph, courseRelations, getExportRows, originalScheduleView, relatedCourses, scheduleView, teachersInView } from '../frontend/src/utils/scheduleView.js';

const published = JSON.parse(readFileSync(new URL('../frontend/src/utils/iti2018-result.json', import.meta.url), 'utf8'));

test('las ocho tutorías históricas conservan sus franjas y se exportan con el nombre actualizado', () => {
    const view = originalScheduleView(REFERENCE_TERMS);
    const entries = [...view.byRoom.values()].flatMap(cells => [...cells.values()]);
    assert.equal(entries.length, 371);
    const tutoring = entries.filter(cell => cell.name === 'Tutoría');
    assert.equal(tutoring.length, 8);
    assert.ok(tutoring.every(cell => original.find(group => group.id === cell.room_id).lessons
        .some(([, text, slots]) => isCai(text.trim().split('\n')[0]) && slots.includes(cell.slot))));
    const exported = [...view.rooms.values()].flatMap(room => getExportRows(view, room).flat());
    assert.ok(!exported.some(cell => /\bcai\b/i.test(cell)));
    assert.equal(exported.filter(cell => cell === 'Tutoría').length, 8);
});

test('el grafo puede seguir las relaciones de otro grupo y reconoce las reservas y los traslapes', () => {
    const view = scheduleView({
        rooms: [101, 201].map(id => ({ id, group_id: id, name: String(id) })),
        teachers: [{ id: 1, name: 'Docente A' }, { id: 2, name: 'Docente B' }],
        courses: [
            { id: 1, group_id: 101, teacher_id: 1, name: 'Redes' },
            { id: 2, group_id: 201, teacher_id: 1, name: 'Programación' },
            { id: 3, group_id: 201, teacher_id: 2, name: 'Física' },
        ],
    }, {
        schedule: [
            { course_id: 1, room_id: 101, start_slot: 0 },
            { course_id: 2, room_id: 201, start_slot: 1 },
            { course_id: 3, room_id: 201, start_slot: 1 },
        ],
        fixed: [{ room_id: 201, start_slot: 2, teacher_id: null, name: 'Inglés' }],
    });
    const initial = relatedCourses(view, view.courses.get(1));
    assert.deepEqual(initial.map(({ course, type }) => [course.name, type]), [['Programación', 'teacher']]);
    const follow = relatedCourses(view, initial[0].course);
    assert.deepEqual(follow.map(({ course, type }) => [course.name, type]),
        [['Redes', 'teacher'], ['Física', 'conflict'], ['Inglés', 'group']]);
    const matrix = courseRelations(view, 201);
    const english = follow.find(item => item.course.name === 'Inglés').course.id;
    assert.equal(view.byCourse.get(english)[0].slot, 2);
    assert.equal(matrix.edges.get(english).get(2), 'group');
    assert.equal(matrix.edges.get(2).get(3), 'conflict');
});

test('cada materia tiene la misma carga que las celdas de ITI y se conservan todas las reservas', () => {
    const input = referenceInstance();
    for (const group of original) {
        const occupied = new Set();
        const courses = input.courses.filter(course => course.group_id === group.id);
        assert.equal(courses.length, group.lessons.filter(([row]) => row !== null).length);
        for (const [row, text, slots] of group.lessons) {
            if (row !== null) assert.equal(courses.find(course => course.sourceRow === row).weekly_sessions, slots.length);
            for (const slot of slots) {
                assert.ok(!occupied.has(slot));
                occupied.add(slot);
                if (row === null) assert.ok(input.fixed.some(block => block.room_id === group.id &&
                    block.start_slot === slot && block.name === text.split('\n')[0].trim()));
            }
        }
    }
});

test('valida 299 sesiones, 64 reservas y una tutoría sin docente para cada uno de los once grupos', () => {
    const input = withGroupActivities(referenceInstance(), {}, true);
    assert.equal(input.courses.filter(course => course.tutoring && course.teacher_id === null).length, 11);
    assert.ok(input.fixed.every(block => !isCai(block.name)));
    assert.equal(auditSchedule(prepareTimetable(input), published.schedule).hardTotal, 0);
    const result = solveTimetable(input, undefined, published.schedule);
    assert.equal(result.status, 'solved');
    assert.equal(result.schedule.filter(entry => !input.courses.find(course => course.id === entry.course_id).tutoring).length, 299);
    assert.equal(result.schedule.length, 310);
    assert.deepEqual(result.pendingTutorials, []);
    assert.equal(result.fixed.length, 64);
    assert.equal(result.audit.hardTotal, 0);
});

test('la fila 14 aporta las nueve franjas vespertinas de las 13:00', () => {
    const input = referenceInstance([2, 7]);
    for (const [row, group, early] of [[29, 203, [7, 24, 41, 75]], [62, 701, [41, 58]], [63, 701, [7, 24, 75]]]) {
        const course = input.courses.find(c => c.sourceRow === row);
        assert.deepEqual(course.available_slots.filter(s => s % 17 === 7), early);
        assert.equal(course.group_id, group);
    }
});

test('cada selección de cuatrimestres admite el horario validado de sus propios grupos', () => {
    for (let mask = 1; mask < 2 ** REFERENCE_TERMS.length; mask++) {
        const terms = REFERENCE_TERMS.filter((_, i) => mask & (1 << i));
        const input = withGroupActivities(referenceInstance(terms), {}, true);
        assert.ok(input.rooms.every(room => terms.includes(Math.floor(room.id / 100))));
        const schedule = published.schedule.filter(entry => terms.includes(Math.floor(entry.room_id / 100)));
        assert.equal(auditSchedule(prepareTimetable(input), schedule).hardTotal, 0);
    }
    const terms = [1, 7];
    const input = withGroupActivities(referenceInstance(terms), {}, true);
    const seed = published.schedule.filter(entry => terms.includes(Math.floor(entry.room_id / 100)));
    const result = solveTimetable({ ...input, options: { generations: 2, population: 4 } }, undefined, seed);
    assert.equal(result.status, 'solved');
    assert.equal(result.history[0].hard, 0);
});

test('Datos propios añade una tutoría por grupo aunque los docentes no tengan franjas disponibles', () => {
    const teachers = [{ id: 7, name: 'Docente', available_slots: [] }];
    const personal = withGroupActivities(personalInstance({}, teachers, [], [], [1], { 1: 2 }),
        { 101: { tutorId: 7 }, 102: { tutorId: null } });
    const result = solveTimetable(personal);
    assert.equal(result.status, 'solved');
    assert.deepEqual(result.schedule.map(({ start_slot, room_id }) => [start_slot, room_id]), [[0, 101], [0, 102]]);
    assert.deepEqual(result.pendingTutorials, []);
    assert.equal(result.audit.hardTotal, 0);
});

test('ITI 2-2 conserva sus cinco reservas de Inglés y permite tutoría después del turno', () => {
    const original = analyzeWorkload('reference', REFERENCE_TERMS, REFERENCE_GROUP_COUNTS);
    assert.deepEqual(original.diagnostics, []);
    assert.equal(original.totalSessions, 299);
    assert.equal(original.tutorials, 11);
    assert.equal(original.input.fixed.length, 64);
    const edited = analyzeWorkload('reference', REFERENCE_TERMS, REFERENCE_GROUP_COUNTS, { 202: { tutorId: 3 } });
    assert.deepEqual(edited.diagnostics, []);
    assert.deepEqual(edited.teachers, original.teachers);
    const options = { generations: 2, population: 4 };
    const baseline = solveTimetable({ ...original.input, options }, undefined, published.schedule);
    const available = solveTimetable({ ...edited.input, options }, undefined, published.schedule);
    assert.equal(available.status, 'solved');
    assert.equal(available.audit.hardTotal, 0);
    assert.deepEqual(available.schedule, baseline.schedule);
    assert.deepEqual(available.pendingTutorials, []);
    const tutoring = available.schedule.find(entry => entry.course_id === 20299);
    assert.equal(tutoring.start_slot % HOURS, 9);
    const view = scheduleView(edited.input, available);
    assert.ok(getExportRows(view, view.rooms.get(202)).some(row => row.includes('Tutoría')));
    const graph = buildBipartiteGraph(view);
    assert.ok(graph.nodes.filter(node => node.kind === 'course' && node.name === 'Tutoría')
        .every(node => node.degree === 0 && node.teacherId === null));
});

test('la tutoría aprovecha un hueco antes de extender el día con salida más temprana', () => {
    const rooms = [{ id: 101, name: '1-1', group_id: 101, capacity: 35 }];
    const teachers = [{ id: 1, name: 'Titular' }, { id: 2, name: 'Tutor', available_slots: [1, 3, 18] }];
    const fixed = [{ room_id: 101, start_slot: 2, name: 'Inglés' }];
    const courses = [
        { id: 1, name: 'Materia', teacher_id: 1, group_id: 101, weekly_sessions: 2, max_per_day: 1, available_slots: [0, 17] },
        { id: 2, name: 'Tutoría', group_id: 101, tutoring: true, available_slots: [1, 3, 18] },
    ];
    const options = { generations: 2, population: 4 };
    const result = solveTimetable({ rooms, teachers, fixed, courses, options });
    assert.equal(result.schedule.find(entry => entry.course_id === 2).start_slot, 1);
    const dayEnd = solveTimetable({ rooms, teachers, fixed, courses: [courses[0], { ...courses[1], available_slots: [3, 18] }], options });
    assert.equal(dayEnd.schedule.find(entry => entry.course_id === 2).start_slot, 18);
    assert.equal(dayEnd.audit.hardTotal, 0);
});

test('Datos propios usa las materias de 2024 y recalcula la carga docente tras una edición', t => {
    const courses = withDefaultTeachers(INITIAL_COURSES, INITIAL_TEACHERS);
    t.mock.method(storage, 'getTeachers', () => INITIAL_TEACHERS);
    t.mock.method(storage, 'getConstraints', () => []);
    t.mock.method(storage, 'getCourses', () => courses);
    const current = () => analyzeWorkload('personal', REFERENCE_TERMS, REFERENCE_GROUP_COUNTS);
    const first = current();
    const eduardo = first.teachers.find(t => t.id === 17);
    assert.deepEqual([eduardo.required, eduardo.available, eduardo.deficit], [21, 20, 1]);
    assert.equal(first.totalSessions, 385);
    assert.throws(() => prepareTimetable(first.input), error => {
        assert.deepEqual(error.diagnostics, first.diagnostics);
        return true;
    });
    const probability = courses.find(course => course.id === 12);
    probability.teacher_ids = [17, 6];
    probability.group_teachers = { 202: 6 };
    assert.equal(current().teachers.find(t => t.id === 17).deficit, 0);
});

test('Datos propios actualiza las fichas predefinidas antiguas y conserva las disponibilidades editadas', t => {
    const former = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const records = new Map();
    Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: { getItem: key => records.get(key) ?? null },
    });
    t.after(() => {
        if (former) Object.defineProperty(globalThis, 'localStorage', former);
        else delete globalThis.localStorage;
    });

    const defaults = storage.getTeachers();
    const updated = () => analyzeWorkload('personal', REFERENCE_TERMS, REFERENCE_GROUP_COUNTS);
    assert.deepEqual(updated().diagnostics, []);
    const result = solveTimetable(updated().input);
    assert.equal(result.status, 'solved');
    assert.equal(result.audit.hardTotal, 0);
    assert.equal(result.schedule.length, 396);
    assert.deepEqual(result.pendingTutorials, []);

    records.set('utp_teachers', JSON.stringify(INITIAL_TEACHERS));
    assert.deepEqual(storage.getTeachers(), defaults);
    const customized = INITIAL_TEACHERS.map(teacher => teacher.id === 17 ? { ...teacher, assignedCourses: undefined } : teacher);
    customized.push({ id: 32, name: 'Docente agregado', availability: {} });
    records.set('utp_teachers', JSON.stringify(customized));
    const migrated = storage.getTeachers();
    assert.deepEqual(migrated.find(teacher => teacher.id === 17),
        JSON.parse(JSON.stringify(customized.find(teacher => teacher.id === 17))));
    assert.deepEqual(migrated.at(-1), customized.at(-1));
    assert.ok(updated().diagnostics.some(item => item.title === 'Eduardo P. Gonzalez' && item.deficit === 1));

    records.set('utp_teachers', JSON.stringify({ version: 2, teachers: INITIAL_TEACHERS }));
    assert.deepEqual(storage.getTeachers(), INITIAL_TEACHERS);
});

test('Inglés histórico puede moverse o quitarse sin modificar las reservas de otros grupos', () => {
    const source = referenceInstance();
    const previous = source.fixed.filter(block => block.room_id === 202 && isEnglish(block.name));
    const slots = [0, ...previous.slice(1).map(block => block.start_slot)];
    const input = withGroupActivities(source, { 202: { englishSlots: slots }, 203: { englishEnabled: false } }, true);
    assert.deepEqual(input.fixed.filter(block => block.room_id === 202 && isEnglish(block.name)).map(b => b.start_slot), slots);
    assert.ok(input.teachers.find(t => t.id === previous[0].teacher_id).available_slots.includes(0));
    assert.ok(!input.fixed.some(block => block.room_id === 203 && isEnglish(block.name)));
    assert.deepEqual(input.fixed.filter(block => block.room_id === 201), source.fixed.filter(block => block.room_id === 201));
    const result = solveTimetable(input, undefined, published.schedule);
    assert.equal(result.status, 'solved');
    assert.equal(result.audit.hardTotal, 0);
});

test('Inglés en Datos propios respeta las franjas del grupo y del docente', () => {
    const teachers = [{ id: 1, name: 'Docente', available_slots: [1, 2, 3] }];
    const course = { id: 8, name: 'INGLÉS II', teacher_id: 1, cuatrimestre: 2, weekly_sessions: 2 };
    const raw = personalInstance({}, teachers, [course], [], [2], { 2: 2 });
    const input = withGroupActivities(raw, { 201: { englishSlots: [0, 1, 2] }, 202: { englishEnabled: false } });
    const [english] = input.courses.filter(item => !item.tutoring);
    assert.equal(english.group_id, 201);
    assert.equal(input.courses.filter(item => item.tutoring).length, 2);
    const result = solveTimetable(input);
    assert.equal(result.status, 'solved');
    assert.deepEqual(result.schedule.filter(assignment => assignment.course_id === english.id)
        .map(assignment => assignment.start_slot), [1, 2]);
    assert.equal(result.schedule.length, 4);
    assert.equal(result.audit.hardTotal, 0);
});

test('seleccionar los diez cuatrimestres mantiene únicamente los grupos documentados del Excel', () => {
    assert.deepEqual(referenceInstance(ACADEMIC_TERMS), referenceInstance());
    assert.equal(referenceInstance([3, 6, 9, 10]).rooms.length, 0);
    assert.deepEqual(referenceInstance([3, 8]).rooms.map(room => room.id), [801, 802]);
});

test('el catálogo completo tiene docentes y recupera las asignaciones faltantes del formato anterior', () => {
    const preset = withDefaultTeachers(INITIAL_COURSES, INITIAL_TEACHERS);
    assert.equal(preset.length, 58);
    assert.ok(preset.every(course => courseTeachers(course).length > 0));
    assert.equal(new Set(preset.flatMap(courseTeachers)).size, 31);
    for (const [courseId, teacherId] of [[36, 30], [58, 31], [53, 9], [54, 20]]) {
        assert.deepEqual(courseTeachers(preset.find(course => course.id === courseId)), [teacherId]);
    }
    const course = INITIAL_COURSES.find(course => course.id === 36);
    const custom = [
        course,
        { ...course, teacher_ids: [] },
        { ...course, teacher_id: 2 },
        { ...course, name: 'Materia propia' },
    ];
    const restored = withDefaultTeachers(custom, INITIAL_TEACHERS, { onlyLegacyGaps: true });
    assert.deepEqual(restored.map(courseTeachers), [[30], [], [2], []]);
    assert.deepEqual(withDefaultTeachers([course], [{ id: 30, name: 'Otra persona' }]).map(courseTeachers), [[]]);
});

test('las cargas del mapa curricular de 2024 corresponden a quince semanas en los diez cuatrimestres', () => {
    const expectedHours = [
        [75, 60, 105, 60, 90, 60, 75],
        [75, 60, 90, 75, 75, 75, 75],
        [75, 60, 60, 90, 75, 105, 60],
        [75, 60, 75, 75, 75, 90, 75],
        [75, 60, 75, 90, 75, 90, 60],
        [600],
        [75, 60, 60, 90, 60, 90, 90],
        [75, 75, 60, 75, 75, 90, 75],
        [75, 75, 60, 90, 75, 90, 60],
        [600],
    ];
    assert.equal(TERM_WEEKS, 15);
    assert.deepEqual(ACADEMIC_TERMS.map(term => INITIAL_COURSES.filter(course => course.cuatrimestre === term)
        .map(course => course.curriculum_hours)), expectedHours);
    assert.ok(INITIAL_COURSES.every(course => course.weekly_sessions * TERM_WEEKS === course.curriculum_hours));
});

test('el catálogo guardado corrige cargas anteriores y conserva las ediciones personales', () => {
    const calculus = { id: 17, cuatrimestre: 3, name: 'Cálculo Integral', weekly_sessions: 6, teacher_ids: [4, 5], max_per_day: 6 };
    const elective = { id: 49, cuatrimestre: 8, name: 'Optativa II', weekly_sessions: 6 };
    const custom = { ...calculus, cuatrimestre: 2 };
    const [corrected, renamed, rescheduled, untouched] = updateStoredCurriculum([
        calculus, elective, { ...calculus, weekly_sessions: 7 }, custom,
    ]);
    assert.deepEqual(corrected, { ...calculus, weekly_sessions: 4, curriculum_hours: 60, max_per_day: 4 });
    assert.equal(renamed.name, 'Optativa II: Programación Móvil Avanzada');
    assert.equal(rescheduled.weekly_sessions, 7);
    assert.equal(untouched, custom);
    assert.deepEqual(updateStoredCurriculum([corrected, renamed]), [corrected, renamed]);
});

test('la matrícula inactiva no genera grupos y se conserva para otro periodo', () => {
    const students = { 1: 36, 5: 25 };
    const courses = [1, 5].map(id => ({ id, teacher_id: 1, name: 'Materia ' + id, cuatrimestre: id }));
    assert.deepEqual(personalInstance(students, [], courses, [], [1]).rooms.map(r => r.id), [101, 102]);
    assert.deepEqual(personalInstance(students, [], courses, [], [5]).rooms.map(r => r.id), [501]);
    assert.deepEqual(students, { 1: 36, 5: 25 });
});

test('la cantidad de grupos filtra la referencia y distribuye la matrícula en Datos propios', () => {
    const historical = referenceInstance([2, 8], { 2: 1, 8: 1 });
    assert.deepEqual(historical.rooms.map(room => room.id), [201, 801]);
    const selected = new Set(historical.rooms.map(room => room.id));
    assert.ok(historical.fixed.every(block => selected.has(block.room_id)));
    assert.ok(historical.courses.every(course => selected.has(course.group_id)));
    const course = { id: 1, name: 'Materia', teacher_id: 1, cuatrimestre: 10 };
    const personal = personalInstance({ 10: 67 }, [], [course], [], [10], { 10: 3 });
    assert.deepEqual(personal.rooms.map(room => [room.id, room.students]), [[1001, 23], [1002, 22], [1003, 22]]);
    assert.equal(personalInstance({}, [], [course], [], [10], { 10: 2 }).rooms.length, 2);
    assert.throws(() => personalInstance({ 10: 67 }, [], [course], [], [10], { 10: 1 }), /al menos 2 grupos/);
});

test('dos profesores comparten materia sin duplicar la carga por grupo ni empalmar sesiones repetidas', () => {
    const teachers = [
        { id: 1, name: 'Ana', available_slots: [0, 1, 2, 3] },
        { id: 2, name: 'Luis', available_slots: [0, 1] },
    ];
    const legacy = [{ id: 8, name: 'Redes', cuatrimestre: 1, weekly_sessions: 2, teacher_id: 1 }];
    const [course] = setTeacherCourses(legacy, 2, [8]);
    assert.deepEqual(courseTeachers(course), [1, 2]);
    const assigned = { ...course, group_teachers: { 102: 1, 103: 2 } };
    assert.equal(teacherForGroup(course, 102), 2);
    const input = personalInstance({ 1: 71 }, teachers, [assigned], [], [1]);
    assert.deepEqual(input.courses.map(c => c.teacher_id), [1, 1, 2]);
    const result = solveTimetable(input);
    assert.equal(result.status, 'solved');
    assert.equal(result.audit.hardTotal, 0);
    assert.equal(result.schedule.length, 6);
    for (const c of input.courses) {
        const sessions = result.schedule.filter(s => s.course_id === c.id);
        assert.equal(sessions.length, 2);
        assert.ok(sessions.every(s => teachers[c.teacher_id - 1].available_slots.includes(s.start_slot)));
    }
    const [remaining] = setTeacherCourses([assigned], 1, []);
    assert.deepEqual(courseTeachers(remaining), [2]);
    assert.deepEqual(remaining.group_teachers, { 103: 2 });
    assert.equal(teacherForGroup(remaining, 102), 2);
    assert.equal(teacherForGroup(legacy[0], 102), 1);
    const restricted = personalInstance({ 1: 20 }, teachers, [{ ...assigned, max_per_day: 1 }], [], [1]);
    assert.throws(() => solveTimetable(restricted), { status: 'infeasible' });
});

test('la auditoría detecta un grupo simultáneo en dos aulas y un docente simultáneo en dos grupos', () => {
    const input = {
        rooms: [
            { id: 1, name: 'Aula A', capacity: 35, group_id: 1 },
            { id: 2, name: 'Aula B', capacity: 35, group_id: 1 },
            { id: 3, name: 'Aula C', capacity: 35, group_id: 2 },
        ],
        teachers: [{ id: 1, name: 'Docente A' }, { id: 2, name: 'Docente B' }],
        courses: [
            { id: 1, name: 'Materia A', teacher_id: 1, group_id: 1 },
            { id: 2, name: 'Materia B', teacher_id: 2, group_id: 1 },
            { id: 3, name: 'Materia C', teacher_id: 1, group_id: 2 },
        ],
        constraints: [{ teacher_id: 2, slot_id: 0 }],
    };
    const assignments = [1, 2, 3].map(id => ({ course_id: id, room_id: id, start_slot: 0 }));
    const audit = auditSchedule(prepareTimetable(input), assignments);
    assert.equal(audit.hard.groups, 1);
    assert.equal(audit.hard.teachers, 1);
    assert.equal(audit.hard.availability, 1);
    assert.equal(audit.hard.rooms, 0);
    const result = solveTimetable({ ...input, options: { generations: 3, population: 6 } });
    assert.equal(result.status, 'solved');
    assert.equal(result.audit.hardTotal, 0);
});

test('una búsqueda sin solución omite el horario de salida y entrega diagnóstico claro', () => {
    const rooms = [
        { id: 1, name: 'Grupo 1-1', capacity: 35, group_id: 1 },
        { id: 2, name: 'Grupo 1-2', capacity: 35, group_id: 2 },
    ];
    const teachers = [{ id: 1, name: 'Docente 1', available_slots: [0, 1, 17] }];
    const courses = [
        { id: 1, teacher_id: 1, name: 'Materia A', group_id: 1, weekly_sessions: 2, max_per_day: 1 },
        { id: 2, teacher_id: 1, name: 'Materia B', group_id: 2, weekly_sessions: 1, max_per_day: 1, available_slots: [17] },
    ];
    const result = solveTimetable({ rooms, teachers, courses, options: { generations: 3, population: 6 } });
    assert.equal(result.status, 'search_exhausted');
    assert.equal(result.history.length, 4);
    assert.equal(result.schedule, undefined);
    assert.ok(Array.isArray(result.diagnostics) && result.diagnostics.length > 0);
    assert.equal(result.diagnostics[0].category, 'search_exhausted');
    assert.equal(result.diagnostics[0].deficit, undefined);
});

test('resuelve el caso ITI completo sin horario semilla usando la semilla predeterminada', () => {
    const input = withGroupActivities(referenceInstance(), {}, true);
    const result = solveTimetable(input);
    assert.equal(result.status, 'solved');
    assert.equal(result.schedule.length, 310);
    assert.deepEqual(result.pendingTutorials, []);
    assert.equal(result.fixed.length, 64);
    assert.equal(result.audit.hardTotal, 0);
});

test('detecta cuellos de botella de Hall por empalme horario entre materias de un grupo', () => {
    const courses = withDefaultTeachers(INITIAL_COURSES, INITIAL_TEACHERS);
    const term8 = withGroupActivities(personalInstance({}, INITIAL_TEACHERS, courses, [], [8], { 8: 1 }), {});
    assert.throws(() => prepareTimetable(term8), error => {
        assert.equal(error.status, 'infeasible');
        assert.ok(error.diagnostics.some(item => item.category === 'group_bottleneck' && item.required === 26 && item.available === 23));
        return true;
    });
});

test('genera diagnósticos detallados de sobrecarga docente con desglose de materias y déficit', () => {
    const teachers = [{ id: 1, name: 'Prof. Prueba', available_slots: [0, 1, 2] }];
    const courses = [
        { id: 1, name: 'Cálculo', cuatrimestre: 1, weekly_sessions: 3, teacher_id: 1 },
        { id: 2, name: 'Álgebra', cuatrimestre: 2, weekly_sessions: 2, teacher_id: 1 },
    ];
    const input = personalInstance({}, teachers, courses, [], [1, 2], { 1: 1, 2: 1 });
    assert.throws(() => prepareTimetable(input), error => {
        assert.equal(error.status, 'infeasible');
        const diag = error.diagnostics.find(item => item.category === 'teacher_overload');
        assert.ok(diag);
        assert.equal(diag.required, 5);
        assert.equal(diag.available, 3);
        assert.equal(diag.deficit, 2);
        assert.ok(diag.items.some(text => text.includes('Cálculo')));
        assert.ok(diag.items.some(text => text.includes('Álgebra')));
        assert.ok(diag.suggestion.length > 0);
        return true;
    });
});

test('calcula métricas del grafo completo, modelo bipartito y horarios por docente', () => {
    const view = originalScheduleView([2]);
    const groupGraph = allCourseRelations(view, 201);
    assert.ok(groupGraph.metrics.vertices > 0);
    assert.ok(groupGraph.metrics.edges > 0);
    assert.equal(groupGraph.metrics.conflicts, 0);

    const fullGraph = allCourseRelations(view, null);
    assert.ok(fullGraph.metrics.vertices >= groupGraph.metrics.vertices);
    assert.equal(fullGraph.metrics.conflicts, 0);

    const bipartite = buildBipartiteGraph(view, 201);
    assert.ok(bipartite.metrics.courses > 0);
    assert.ok(bipartite.metrics.teachers > 0);
    assert.equal(bipartite.metrics.edges, bipartite.nodes.filter(node => node.kind === 'course' && node.degree === 1).length);
    assert.ok(!bipartite.nodes.some(node => node.kind === 'teacher' && node.name === 'Docente por confirmar'));

    const teachers = teachersInView(view);
    assert.ok(teachers.length > 0);
    assert.ok(teachers.every(t => t.totalSessions > 0 && t.cells.size > 0));
    const historicalTeachers = teachersInView(originalScheduleView(REFERENCE_TERMS));
    assert.ok(historicalTeachers.every(t => t.name !== 'Docente por confirmar' && t.cells.size === t.totalSessions));
});

test('la referencia del DOCX conserva las franjas de Omar y Juan M., y Nueva disponibilidad limita la entrada de 07:00 a 16:45', () => {
    const omar = INITIAL_TEACHERS.find(t => t.id === 20);
    assert.equal(omar.availability.Lunes[TIME_SLOTS[0]], undefined);
    assert.equal(omar.availability.Lunes[TIME_SLOTS[1]], true);
    const juanM = INITIAL_TEACHERS.find(t => t.id === 9);
    assert.equal(juanM.availability.Lunes[TIME_SLOTS[9]], undefined);
    assert.equal(juanM.availability.Martes[TIME_SLOTS[9]], undefined);
    assert.equal(juanM.availability.Miércoles[TIME_SLOTS[9]], true);
    assert.equal(juanM.availability.Lunes[TIME_SLOTS[10]], undefined);

    const newTeachers = newAvailabilityTeachers();
    assert.equal(newTeachers.length, INITIAL_TEACHERS.length);
    for (const teacher of newTeachers) {
        const originalTeacher = INITIAL_TEACHERS.find(t => t.id === teacher.id);
        assert.deepEqual(teacher.assignedCourses, originalTeacher.assignedCourses);
        for (const day of Object.values(teacher.availability)) {
            for (const [slotText, enabled] of Object.entries(day)) {
                if (enabled) {
                    const idx = TIME_SLOTS.indexOf(slotText);
                    assert.ok(idx >= 0 && idx <= NEW_AVAILABILITY_MAX_HOUR);
                }
            }
        }
    }

    const input = withGroupActivities(newAvailabilityInstance([7, 8], { 7: 2, 8: 2 }));
    const result = solveTimetable(input);
    assert.equal(result.status, 'solved');
    assert.equal(result.audit.hardTotal, 0);
    assert.ok(result.schedule.every(entry => (entry.start_slot % HOURS) <= NEW_AVAILABILITY_MAX_HOUR));
    assert.equal(result.schedule.filter(entry => input.courses.find(course => course.id === entry.course_id).tutoring).length, 4);
});

test('Nueva disponibilidad favorece entradas, salidas y jornadas compactas con el mismo conjunto de datos', () => {
    const input = newAvailabilityInstance([1]);
    const unspecialized = solveTimetable({ ...input, preferEarlyHours: false });
    const early = solveTimetable(input);
    assert.equal(early.audit.hardTotal, 0);
    assert.equal(early.schedule.length, 35);
    function boundaries(schedule) {
        const hours = Array.from({ length: 5 }, () => []);
        for (const { start_slot } of schedule) hours[slotDay(start_slot)].push(start_slot % HOURS);
        return hours.map(day => [Math.min(...day), Math.max(...day)]);
    }
    assert.ok(boundaries(early.schedule).every(([first, last]) => first === 0 && last === 7));
    assert.ok(boundaries(unspecialized.schedule).some(([, last]) => last > 7));
    const view = scheduleView(input, early);
    assert.equal(getExportRows(view, view.rooms.get(101)).length, 8);
});
