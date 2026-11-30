import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ACADEMIC_TERMS, referenceInstance, REFERENCE_TERMS, personalInstance, original } from '../frontend/src/utils/instances.js';
import { INITIAL_COURSES, INITIAL_TEACHERS, TERM_WEEKS } from '../frontend/src/utils/initialData.js';
import { updateStoredCurriculum } from '../frontend/src/utils/curriculum.js';
import { solveTimetable } from './genetic.mjs';
import { auditSchedule, prepareTimetable } from './timetable.mjs';
import { courseTeachers, setTeacherCourses, teacherForGroup, withDefaultTeachers } from '../frontend/src/utils/teachingAssignments.js';
import { isCai, isEnglish, withGroupActivities } from '../frontend/src/utils/groupActivities.js';
import { courseRelations, getExportRows, originalScheduleView, relatedCourses, scheduleView } from '../frontend/src/utils/scheduleView.js';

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

test('valida 299 sesiones, ocho tutorías y 64 reservas en los once grupos', () => {
    const input = withGroupActivities(referenceInstance(), {}, true);
    assert.equal(input.courses.filter(course => course.name === 'Tutoría').length, 8);
    assert.ok(input.fixed.every(block => !isCai(block.name)));
    assert.equal(auditSchedule(prepareTimetable(input), published.schedule).hardTotal, 0);
    const result = solveTimetable(input, undefined, published.schedule);
    assert.equal(result.status, 'solved');
    assert.equal(result.schedule.length, 307);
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

test('la tutoría puede usar a un docente que no imparte otras materias en el grupo', () => {
    const reference = referenceInstance([2], { 2: 1 });
    const configured = withGroupActivities(reference, { 201: { tutorId: 22 } }, true);
    assert.equal(configured.courses.find(course => course.name === 'Tutoría').teacher_id, 22);
    assert.ok(configured.teachers.some(teacher => teacher.id === 22));
    const teachers = [{ id: 7, name: 'Docente disponible', available_slots: [0] }];
    const personal = withGroupActivities(personalInstance({}, teachers, [], [], [1]), { 101: { tutorId: 7 } });
    const result = solveTimetable(personal);
    assert.equal(result.status, 'solved');
    assert.equal(result.schedule[0].start_slot, 0);
    assert.equal(result.audit.hardTotal, 0);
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
    assert.equal(input.courses.length, 1);
    const result = solveTimetable(input);
    assert.equal(result.status, 'solved');
    assert.deepEqual(result.schedule.map(assignment => assignment.start_slot).sort(), [1, 2]);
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

test('una búsqueda sin solución omite el horario de salida', () => {
    const rooms = [{ id: 1, name: 'Aula A', capacity: 35, group_id: 1 }];
    const teachers = [[0], [0], [1, 2]].map((available_slots, index) => ({
        id: index + 1, name: 'Docente ' + (index + 1), available_slots,
    }));
    const courses = teachers.map(teacher => ({
        id: teacher.id, teacher_id: teacher.id, name: 'Materia ' + teacher.id, group_id: 1,
    }));
    const result = solveTimetable({ rooms, teachers, courses, options: { generations: 3, population: 6 } });
    assert.equal(result.status, 'search_exhausted');
    assert.equal(result.history.length, 4);
    assert.equal(result.schedule, undefined);
});
