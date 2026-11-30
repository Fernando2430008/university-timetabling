import { referenceTeachers } from './instances.js';

// Los ocho grupos con CAI disponen de un tutor sugerido compatible con el turno.
const historicalTutors = { 101: 25, 203: 11, 401: 16, 501: 20, 502: 21, 503: 6, 701: 27, 802: 22 };

export const isCai = name => /^\s*cai\s*$/i.test(name);

export function groupTutor(groupId, activities, reference) {
    const configured = activities[groupId]?.tutorId;
    return configured === undefined && reference ? historicalTutors[groupId] ?? null : configured ?? null;
}

export function withGroupActivities(input, activities = {}, reference = false) {
    const teachers = new Map((reference ? referenceTeachers() : input.teachers).map(teacher => [teacher.id, teacher]));
    const courses = input.courses.filter(course => !isCai(course.name));
    const fixed = (input.fixed ?? []).filter(block => !isCai(block.name));
    let nextId = Math.max(0, ...courses.map(course => course.id)) + 1;
    for (const room of input.rooms) {
        const tutorId = groupTutor(room.id, activities, reference);
        if (tutorId == null) continue;
        if (!teachers.has(tutorId)) throw new Error(`El tutor de ${room.name} ya no figura en Profesores. Elige un profesor registrado.`);
        const id = reference ? room.id * 100 + 99 : nextId++;
        courses.push({ id, name: 'Tutoría', group_id: room.group_id, teacher_id: tutorId,
            weekly_sessions: 1, max_per_day: 1, students: room.students });
    }
    if (!reference) return { ...input, courses, fixed };
    const used = new Set([...courses, ...fixed].map(entry => entry.teacher_id));
    return { ...input, courses, fixed, teachers: [...teachers.values()].filter(teacher => used.has(teacher.id)) };
}
