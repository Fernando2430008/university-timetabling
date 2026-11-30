import { DAYS, HOURS, SLOT_COUNT, TIME_SLOTS, isClassSlot } from '../../../backend/calendar.mjs';
import { referenceTeachers } from './instances.js';

// Los ocho grupos con CAI disponen de un tutor sugerido compatible con el turno.
const historicalTutors = { 101: 25, 203: 11, 401: 16, 501: 20, 502: 21, 503: 6, 701: 27, 802: 22 };

export const isCai = name => /^\s*cai\s*$/i.test(name);
export const isEnglish = name => /\bingles\b/i.test(name.normalize('NFD').replace(/\p{M}/gu, ''));

const classSlots = Array.from({ length: SLOT_COUNT }, (_, slot) => slot).filter(isClassSlot);

export function availabilityFromSlots(slots) {
    const availability = {};
    for (const slot of slots) {
        const day = DAYS[Math.floor(slot / HOURS)];
        (availability[day] ??= {})[TIME_SLOTS[slot % HOURS]] = true;
    }
    return availability;
}

export function slotsFromAvailability(availability) {
    return classSlots.filter(slot => availability?.[DAYS[Math.floor(slot / HOURS)]]?.[TIME_SLOTS[slot % HOURS]]);
}

function customizeEnglishReservations(fixed, rooms, activities, teachers) {
    const reservations = fixed.filter(block => !isEnglish(block.name));
    for (const room of rooms) {
        const original = fixed.filter(block => block.room_id === room.id && isEnglish(block.name));
        const config = activities[room.id];
        if (config?.englishEnabled === false) continue;
        if (config?.englishSlots === undefined) {
            reservations.push(...original);
            continue;
        }
        const slots = config.englishSlots;
        if (!slots.length) {
            throw new Error(`Elige al menos una franja de Inglés para ${room.name} o desactiva la materia en ese grupo.`);
        }
        const { name = 'Inglés', teacher_id = null } = original[0] ?? {};
        reservations.push(...slots.map(start_slot => ({ room_id: room.id, start_slot, name, teacher_id })));
        if (teacher_id != null) {
            const teacher = teachers.get(teacher_id);
            const current = teacher.available_slots ?? slotsFromAvailability(teacher.availability);
            teachers.set(teacher_id, { ...teacher, available_slots: [...new Set([...current, ...slots])] });
        }
    }
    return reservations;
}

export function groupTutor(groupId, activities, reference) {
    const configured = activities[groupId]?.tutorId;
    return configured === undefined && reference ? historicalTutors[groupId] ?? null : configured ?? null;
}

export function withGroupActivities(input, activities = {}, reference = false) {
    const teachers = new Map((reference ? referenceTeachers() : input.teachers).map(teacher => [teacher.id, teacher]));
    const courses = input.courses.flatMap(course => {
        if (isCai(course.name)) return [];
        const config = activities[course.group_id];
        if (!isEnglish(course.name) || !config) return [course];
        if (config.englishEnabled === false) return [];
        if (config.englishSlots === undefined) return [course];
        const available_slots = course.available_slots
            ? config.englishSlots.filter(slot => course.available_slots.includes(slot)) : config.englishSlots;
        return [{ ...course, available_slots }];
    });
    const originalFixed = (input.fixed ?? []).filter(block => !isCai(block.name));
    const fixed = reference && input.rooms.some(room => {
        const config = activities[room.id];
        return config?.englishEnabled === false || config?.englishSlots !== undefined;
    }) ? customizeEnglishReservations(originalFixed, input.rooms, activities, teachers) : originalFixed;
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
