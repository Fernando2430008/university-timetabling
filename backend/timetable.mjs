import { DAYS, HOURS, SLOT_COUNT, TIME_SLOTS, isClassSlot, slotDay, slotLabel } from './calendar.mjs';

export const HARD_RULES = {
    sessions: 'Carga semanal completa',
    teachers: 'Docente sin traslapes',
    groups: 'Grupo sin traslapes',
    rooms: 'Aula sin traslapes',
    availability: 'Disponibilidad docente',
    eligibility: 'Turno, capacidad y recesos',
    distribution: 'Máximo diario por materia',
};

export class TimetableError extends Error {
    constructor(status, message, details = []) {
        super(message);
        this.status = status;
        this.details = details;
    }
}

const invalid = message => { throw new TimetableError('invalid_input', message); };
const idOf = item => Number(item?.id);
const allSlots = Array.from({ length: SLOT_COUNT }, (_, slot) => slot).filter(isClassSlot);

function readEntities(values, label) {
    if (!Array.isArray(values) || values.length === 0 || values.length > 1200) {
        invalid(`Se requiere una lista válida de ${label}.`);
    }
    const map = new Map();
    for (const item of values) {
        const id = idOf(item);
        if (!Number.isSafeInteger(id) || id <= 0 || map.has(id) || typeof item.name !== 'string' || !item.name.trim()) {
            invalid(`Hay identificadores o nombres inválidos en ${label}.`);
        }
        map.set(id, { ...item, id, index: map.size });
    }
    return map;
}

function getTeacherSlots(teacher) {
    if (teacher.available_slots !== undefined) {
        if (!Array.isArray(teacher.available_slots) || !teacher.available_slots.every(isClassSlot)) {
            invalid(`La disponibilidad de ${teacher.name} contiene franjas inválidas.`);
        }
        return new Set(teacher.available_slots);
    }
    if (teacher.availability === undefined) return new Set(allSlots);
    return new Set(allSlots.filter(slot => {
        const day = DAYS[slotDay(slot)];
        const time = TIME_SLOTS[slot % HOURS];
        return teacher.availability?.[day]?.[time] === true;
    }));
}

export function prepareTimetable(input) {
    const teachers = readEntities(input?.teachers, 'docentes');
    const rooms = readEntities(input?.rooms, 'aulas o grupos');
    const courses = readEntities(input?.courses, 'materias');
    const groupIndexes = new Map();
    const groupNames = new Map();
    for (const teacher of teachers.values()) teacher.slots = getTeacherSlots(teacher);
    for (const room of rooms.values()) {
        room.group_id = Number(room.group_id ?? 0);
        room.capacity = Number(room.capacity);
        if (!Number.isSafeInteger(room.capacity) || room.capacity < 1 || !Number.isSafeInteger(room.group_id) || room.group_id < 0) {
            invalid(`Revisa la capacidad y el grupo de ${room.name}.`);
        }
        if (room.available_slots != null && (!Array.isArray(room.available_slots) || !room.available_slots.every(isClassSlot))) {
            invalid(`El turno de ${room.name} contiene franjas inválidas.`);
        }
        room.slots = new Set(room.available_slots ?? allSlots);
        if (!groupIndexes.has(room.group_id)) groupIndexes.set(room.group_id, groupIndexes.size);
        groupNames.set(room.group_id, room.name);
    }

    const constraints = input.constraints === undefined ? [] : input.constraints;
    if (!Array.isArray(constraints)) invalid('La lista de restricciones de disponibilidad es inválida.');
    for (const constraint of constraints) {
        const teacher = teachers.get(Number(constraint?.teacher_id));
        const slot = Number(constraint?.slot_id);
        if (!teacher || !Number.isInteger(slot) || slot < 0 || slot >= SLOT_COUNT) {
            invalid('Una restricción de disponibilidad contiene un docente o franja inválidos.');
        }
        teacher.slots.delete(slot);
    }

    const fixed = input.fixed ?? [];
    if (!Array.isArray(fixed) || fixed.length > 1200) invalid('La lista de reservas fijas es inválida.');
    const fixedRooms = new Set();
    const fixedGroups = new Set();
    const fixedTeachers = new Set();
    const reserves = fixed.map(block => {
        const room = rooms.get(Number(block?.room_id));
        const slot = block?.start_slot;
        const teacher = block?.teacher_id == null ? null : teachers.get(Number(block.teacher_id));
        if (!room || !isClassSlot(slot) || !room.slots.has(slot) || (block?.teacher_id != null && !teacher?.slots.has(slot))) {
            invalid(`La reserva «${block?.name ?? 'sin nombre'}» queda fuera de un turno o disponibilidad.`);
        }
        const roomKey = room.index * SLOT_COUNT + slot;
        const groupKey = groupIndexes.get(room.group_id) * SLOT_COUNT + slot;
        const teacherKey = teacher ? teacher.index * SLOT_COUNT + slot : null;
        if (fixedRooms.has(roomKey) || fixedGroups.has(groupKey) || fixedTeachers.has(teacherKey)) {
            invalid(`Dos reservas fijas coinciden en ${slotLabel(slot)}.`);
        }
        fixedRooms.add(roomKey);
        fixedGroups.add(groupKey);
        if (teacher) fixedTeachers.add(teacherKey);
        return { ...block, room_id: room.id, teacher_id: teacher?.id ?? null };
    });

    const events = [];
    const problems = [];
    const demands = new Map();
    function addDemand(key, name, course, slots) {
        if (!demands.has(key)) demands.set(key, { name, total: 0, slots: new Set() });
        const demand = demands.get(key);
        demand.total += course.weekly_sessions;
        for (const slot of slots) demand.slots.add(slot);
    }

    for (const course of courses.values()) {
        course.weekly_sessions = Number(course.weekly_sessions ?? course.duration ?? 1);
        course.teacher_id = Number(course.teacher_id);
        course.group_id = Number(course.group_id ?? course.cuatrimestre ?? 0);
        course.students = Number(course.students ?? 0);
        const teacher = teachers.get(course.teacher_id);
        if (!teacher) {
            problems.push(`${course.name} · ${groupNames.get(course.group_id) ?? course.group_id} requiere un docente registrado.`);
            continue;
        }
        if (!Number.isInteger(course.weekly_sessions) || course.weekly_sessions < 1 || course.weekly_sessions > allSlots.length ||
            !Number.isSafeInteger(course.students) || course.students < 0) {
            invalid(`Revisa las sesiones semanales y la matrícula de ${course.name}.`);
        }
        const group = groupIndexes.get(course.group_id);
        if (group === undefined) {
            problems.push(`${course.name} requiere un aula compatible con su grupo.`);
            continue;
        }
        course.dailyMax = Number(course.max_per_day ?? Math.ceil(course.weekly_sessions / DAYS.length));
        if (!Number.isInteger(course.dailyMax) || course.dailyMax < 1 || course.dailyMax > course.weekly_sessions) {
            invalid(`El máximo diario de ${course.name} es inválido.`);
        }
        if (course.available_slots != null && (!Array.isArray(course.available_slots) || !course.available_slots.every(isClassSlot))) {
            invalid(`Las franjas de ${course.name} son inválidas.`);
        }
        course.slots = new Set(course.available_slots ?? allSlots);
        const options = [];
        const slots = new Set();
        for (const room of rooms.values()) {
            if (room.group_id !== course.group_id || room.capacity < course.students) continue;
            for (const slot of teacher.slots) {
                const roomKey = room.index * SLOT_COUNT + slot;
                const teacherKey = teacher.index * SLOT_COUNT + slot;
                const groupKey = group * SLOT_COUNT + slot;
                if (!course.slots.has(slot) || !room.slots.has(slot) || fixedRooms.has(roomKey) || fixedGroups.has(groupKey) || fixedTeachers.has(teacherKey)) continue;
                options.push({
                    slot, room: room.id, key: room.id + ':' + slot, roomKey, teacherKey, groupKey,
                    dayKey: course.index * DAYS.length + slotDay(slot),
                });
                slots.add(slot);
            }
        }
        const dailySlots = new Uint8Array(DAYS.length);
        for (const slot of slots) dailySlots[slotDay(slot)]++;
        const available = dailySlots.reduce((sum, count) => sum + Math.min(course.dailyMax, count), 0);
        if (available < course.weekly_sessions) {
            problems.push(`${course.name} · ${groupNames.get(course.group_id)} requiere ${course.weekly_sessions} sesiones y admite hasta ${available} con el turno, las reservas, la disponibilidad y el máximo diario actuales.`);
        }
        addDemand('t' + teacher.id, teacher.name, course, slots);
        addDemand('g' + course.group_id, groupNames.get(course.group_id), course, slots);
        course.options = options;
        course.optionKeys = new Set(options.map(option => option.key));
        for (let session = 0; session < course.weekly_sessions; session++) events.push(course);
    }
    for (const { name, total, slots } of demands.values()) {
        if (total > slots.size) problems.push(`${name} requiere ${total} sesiones y tiene ${slots.size} franjas utilizables entre sus materias.`);
    }
    if (problems.length) throw new TimetableError('infeasible', 'Hay datos que impiden cubrir la carga semanal.', problems);
    if (events.length > 1600) invalid('La carga supera el límite de 1,600 sesiones por ejecución.');

    return { teachers, rooms, courses, events, groupIndexes, fixed: reserves, fixedTeachers, fixedGroups, fixedRooms };
}

export function auditSchedule(model, schedule) {
    const hard = Object.fromEntries(Object.keys(HARD_RULES).map(rule => [rule, 0]));
    const counts = new Map();
    const daily = new Map();
    const teachers = new Set(model.fixedTeachers);
    const rooms = new Set(model.fixedRooms);
    const groups = new Set(model.fixedGroups);
    const occupy = (set, key, rule) => {
        if (set.has(key)) hard[rule]++;
        set.add(key);
    };
    for (const assignment of schedule) {
        const course = model.courses.get(assignment.course_id);
        const room = model.rooms.get(assignment.room_id);
        const slot = assignment.start_slot;
        if (!course) {
            hard.sessions++;
            continue;
        }
        counts.set(course.id, (counts.get(course.id) ?? 0) + 1);
        if (!isClassSlot(slot) || !room || room.group_id !== course.group_id ||
            room.capacity < course.students || !room.slots.has(slot) || !course.slots.has(slot)) {
            hard.eligibility++;
            continue;
        }
        const teacher = model.teachers.get(course.teacher_id);
        if (!teacher.slots.has(slot)) hard.availability++;
        occupy(teachers, teacher.index * SLOT_COUNT + slot, 'teachers');
        occupy(rooms, room.index * SLOT_COUNT + slot, 'rooms');
        occupy(groups, model.groupIndexes.get(course.group_id) * SLOT_COUNT + slot, 'groups');
        const key = course.index * DAYS.length + slotDay(slot);
        const dayCount = (daily.get(key) ?? 0) + 1;
        daily.set(key, dayCount);
        if (dayCount > course.dailyMax) hard.distribution++;
    }
    for (const course of model.courses.values()) hard.sessions += Math.abs(course.weekly_sessions - (counts.get(course.id) ?? 0));

    const streaks = [];
    for (const teacher of model.teachers.values()) {
        const offset = teacher.index * SLOT_COUNT;
        for (const slot of allSlots) {
            if (slot % HOURS < 2 || ![slot - 2, slot - 1, slot].every(n => teachers.has(offset + n))) continue;
            streaks.push({ teacher_id: teacher.id, teacher: teacher.name, from: slot - 2, to: slot });
        }
    }
    return {
        hard,
        hardTotal: Object.values(hard).reduce((sum, count) => sum + count, 0),
        soft: { triples: streaks.length },
        streaks,
        scheduled: schedule.length,
        required: model.events.length,
    };
}
