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
    constructor(status, message, details = [], diagnostics = []) {
        super(message);
        this.status = status;
        this.details = details;
        this.diagnostics = diagnostics;
    }
}

const invalid = message => { throw new TimetableError('invalid_input', message); };
const idOf = item => Number(item?.id);
const allSlots = Array.from({ length: SLOT_COUNT }, (_, slot) => slot).filter(isClassSlot);

function groupCoursesSummary(entries) {
    const byCourse = new Map();
    for (const { course, groupName } of entries) {
        if (!byCourse.has(course.name)) byCourse.set(course.name, { name: course.name, sessions: 0, groups: [] });
        const item = byCourse.get(course.name);
        item.sessions += course.weekly_sessions;
        if (groupName) item.groups.push(groupName);
    }
    return [...byCourse.values()].map(item => {
        const groupText = item.groups.length === 1
            ? `grupo ${item.groups[0]}`
            : `${item.groups.length} grupos (${item.groups.slice(0, 4).join(', ')}${item.groups.length > 4 ? '…' : ''})`;
        return `${item.name} · ${groupText} → ${item.sessions} ses.`;
    });
}

function findHallBottleneck(courseEntries) {
    const events = [];
    for (const entry of courseEntries) {
        const slots = [...entry.slots];
        for (let i = 0; i < entry.course.weekly_sessions; i++) events.push({ entry, slots });
    }
    if (events.length === 0) return null;
    const owner = new Map();
    const matched = new Array(events.length).fill(false);

    function dfs(u, visited) {
        for (const slot of events[u].slots) {
            if (visited.has(slot)) continue;
            visited.add(slot);
            const prev = owner.get(slot);
            if (prev === undefined || dfs(prev, visited)) {
                owner.set(slot, u);
                return true;
            }
        }
        return false;
    }

    let matchCount = 0;
    for (let u = 0; u < events.length; u++) {
        if (dfs(u, new Set())) {
            matched[u] = true;
            matchCount++;
        }
    }
    if (matchCount === events.length) return null;

    const visitedEvents = new Set();
    const visitedSlots = new Set();
    function trace(u) {
        if (visitedEvents.has(u)) return;
        visitedEvents.add(u);
        for (const slot of events[u].slots) {
            if (!visitedSlots.has(slot)) {
                visitedSlots.add(slot);
                const prev = owner.get(slot);
                if (prev !== undefined) trace(prev);
            }
        }
    }
    for (let u = 0; u < events.length; u++) {
        if (!matched[u]) trace(u);
    }
    const subsetEntries = new Map();
    for (const u of visitedEvents) {
        const entry = events[u].entry;
        subsetEntries.set(entry.course.id, entry);
    }
    return {
        required: visitedEvents.size,
        available: visitedSlots.size,
        deficit: visitedEvents.size - visitedSlots.size,
        entries: [...subsetEntries.values()],
    };
}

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

export function getTeacherSlots(teacher) {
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

export function inspectTimetable(input) {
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
        if (room.tutoring_slots != null && (!Array.isArray(room.tutoring_slots) || !room.tutoring_slots.every(isClassSlot))) {
            invalid(`Las franjas de tutoría de ${room.name} son inválidas.`);
        }
        room.tutoringSlots = room.tutoring_slots == null ? room.slots : new Set(room.tutoring_slots);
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
    const tutorials = new Map();
    const problems = [];
    const diagnostics = [];
    const teacherDemands = new Map();
    const groupDemands = new Map();
    const blockedCourseIds = new Set();

    function pushDiagnostic(item, text) {
        diagnostics.push(item);
        problems.push(text);
    }

    for (const course of courses.values()) {
        course.weekly_sessions = Number(course.weekly_sessions ?? course.duration ?? 1);
        const tutoring = course.tutoring === true;
        course.teacher_id = tutoring ? null : Number(course.teacher_id);
        course.group_id = Number(course.group_id ?? course.cuatrimestre ?? 0);
        course.students = Number(course.students ?? 0);
        const groupName = groupNames.get(course.group_id) ?? String(course.group_id);
        const teacher = teachers.get(course.teacher_id);
        if (!teacher && !tutoring) {
            pushDiagnostic({
                category: 'missing_teacher',
                title: `${course.name} · ${groupName}`,
                summary: `La materia no tiene un docente asignado para el grupo ${groupName}.`,
                items: [`${course.name} (${course.weekly_sessions} sesiones/semana)`],
                suggestion: 'Asigna al menos un profesor a esta materia en Datos → Materias.',
                actionRoute: '/data',
            }, `${course.name} (${groupName}) no tiene docente asignado.`);
            continue;
        }
        if (!Number.isInteger(course.weekly_sessions) || course.weekly_sessions < 1 || course.weekly_sessions > allSlots.length ||
            !Number.isSafeInteger(course.students) || course.students < 0) {
            invalid(`Revisa las sesiones semanales y la matrícula de ${course.name}.`);
        }
        const group = groupIndexes.get(course.group_id);
        if (group === undefined) {
            pushDiagnostic({
                category: 'missing_room',
                title: course.name,
                summary: `No existe un aula o grupo compatible registrado para el grupo ${groupName}.`,
                items: [`${course.name} · Matrícula: ${course.students}`],
                suggestion: 'Revisa los grupos activos y la matrícula por cuatrimestre.',
                actionRoute: '/data',
            }, `${course.name} no tiene un aula compatible con el grupo ${groupName}.`);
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
        if (tutoring && (course.weekly_sessions !== 1 || tutorials.has(course.group_id))) {
            invalid(`Se admite una tutoría semanal por grupo. Revisa ${groupName}.`);
        }
        const options = [];
        const slots = new Set();
        for (const room of rooms.values()) {
            if (room.group_id !== course.group_id || room.capacity < course.students) continue;
            const roomSlots = tutoring ? room.tutoringSlots : room.slots;
            for (const slot of tutoring ? roomSlots : teacher.slots) {
                const roomKey = room.index * SLOT_COUNT + slot;
                const teacherKey = tutoring ? null : teacher.index * SLOT_COUNT + slot;
                const groupKey = group * SLOT_COUNT + slot;
                if (!course.slots.has(slot) || !roomSlots.has(slot) || fixedRooms.has(roomKey) || fixedGroups.has(groupKey) || fixedTeachers.has(teacherKey)) continue;
                options.push({
                    slot, room: room.id, key: room.id + ':' + slot, roomKey, teacherKey, groupKey,
                    dayKey: course.index * DAYS.length + slotDay(slot),
                });
                slots.add(slot);
            }
        }
        course.options = options;
        course.optionKeys = new Set(options.map(option => option.key));
        if (tutoring) {
            tutorials.set(course.group_id, course);
            continue;
        }
        const dailySlots = new Uint8Array(DAYS.length);
        for (const slot of slots) dailySlots[slotDay(slot)]++;
        const available = dailySlots.reduce((sum, count) => sum + Math.min(course.dailyMax, count), 0);

        if (!teacherDemands.has(teacher.id)) {
            teacherDemands.set(teacher.id, { teacher, total: 0, slots: new Set(), entries: [] });
        }
        const tDemand = teacherDemands.get(teacher.id);
        tDemand.total += course.weekly_sessions;
        for (const slot of slots) tDemand.slots.add(slot);
        tDemand.entries.push({ course, groupName, teacherName: teacher.name, slots });

        if (!groupDemands.has(course.group_id)) {
            groupDemands.set(course.group_id, { groupId: course.group_id, name: groupName, total: 0, slots: new Set(), entries: [] });
        }
        const gDemand = groupDemands.get(course.group_id);
        gDemand.total += course.weekly_sessions;
        for (const slot of slots) gDemand.slots.add(slot);
        gDemand.entries.push({ course, groupName, teacherName: teacher.name, slots });

        if (available < course.weekly_sessions) {
            blockedCourseIds.add(course.id);
            if (teacher.slots.size >= course.weekly_sessions) {
                const deficit = course.weekly_sessions - available;
                const isDailyLimit = slots.size >= course.weekly_sessions;
                const summary = isDailyLimit
                    ? `Hay ${slots.size} franjas compatibles con ${teacher.name}. El límite de ${course.dailyMax} por día permite programar ${available} de las ${course.weekly_sessions} sesiones.`
                    : `De las ${teacher.slots.size} franjas de ${teacher.name}, ${slots.size} coinciden con la materia, el turno y las reservas. Con el máximo diario vigente caben ${available} de las ${course.weekly_sessions} sesiones.`;
                pushDiagnostic({
                    category: isDailyLimit ? 'daily_limit' : 'course_slots',
                    title: `${course.name} · ${groupName}`,
                    required: course.weekly_sessions,
                    available,
                    deficit,
                    summary,
                    items: [`Docente: ${teacher.name} (${teacher.slots.size} franjas disponibles)`],
                    suggestion: isDailyLimit
                        ? `Aumenta «Máximo por día» de la materia en Datos → Materias o habilita más días para ${teacher.name}.`
                        : `Amplía la disponibilidad de ${teacher.name} dentro del horario del grupo o ajusta las reservas fijas.`,
                    actionRoute: '/data',
                }, `${course.name} (${groupName}): ${summary}`);
            }
        }
        for (let session = 0; session < course.weekly_sessions; session++) events.push(course);
    }

    const overloadedTeachers = new Set();
    for (const { teacher, total, slots, entries } of teacherDemands.values()) {
        if (total <= slots.size) continue;
        overloadedTeachers.add(teacher.id);
        const deficit = total - slots.size;
        const items = groupCoursesSummary(entries);
        const summary = teacher.slots.size === 0
            ? `Tiene ${total} sesiones asignadas y ninguna franja disponible esta semana.`
            : slots.size < teacher.slots.size
                ? `Tiene ${total} sesiones asignadas. De sus ${teacher.slots.size} franjas disponibles, ${slots.size} coinciden con sus materias, los turnos de sus grupos y las reservas.`
                : `Tiene ${total} sesiones semanales asignadas entre sus grupos activos y ${slots.size} franjas disponibles para impartirlas.`;
        pushDiagnostic({
            category: teacher.slots.size === 0 ? 'teacher_empty' : 'teacher_overload',
            title: teacher.name,
            required: total,
            available: slots.size,
            teacherTotalSlots: teacher.slots.size,
            deficit,
            summary,
            items,
            suggestion: teacher.slots.size === 0
                ? `Edita a ${teacher.name} en Datos → Profesores y marca sus horas disponibles.`
                : 'Amplía su disponibilidad horaria, reparte materias con otros docentes en Datos → Materias o reduce los grupos activos.',
            actionRoute: '/data',
        }, `${teacher.name}: necesita ${total} horas/semana y solo dispone de ${slots.size} h útiles (faltan ${deficit} h).`);
    }

    const overloadedGroups = new Set();
    for (const { groupId, name, total, slots, entries } of groupDemands.values()) {
        if (total <= slots.size) continue;
        overloadedGroups.add(groupId);
        const deficit = total - slots.size;
        const shiftSlots = new Set([...rooms.values()].filter(room => room.group_id === groupId)
            .flatMap(room => [...room.slots]));
        const reservations = reserves.filter(block => rooms.get(block.room_id).group_id === groupId);
        const free = shiftSlots.size - reservations.length;
        const physicalShortage = total > free;
        const counts = new Map();
        for (const block of reservations) counts.set(block.name, (counts.get(block.name) ?? 0) + 1);
        const reserved = [...counts].map(([label, count]) => `${count} de ${label}`).join(', ');
        pushDiagnostic({
            category: 'group_overload',
            groupId,
            title: `Grupo ${name}`,
            required: total,
            available: slots.size,
            deficit,
            summary: physicalShortage
                ? `El turno tiene ${shiftSlots.size} franjas semanales. ${reserved ? `Las reservas (${reserved}) dejan ${free} libres.` : 'Todas están libres de reservas.'} Las materias y actividades del grupo requieren ${total}.${slots.size < free ? ` De las libres, solo ${slots.size} coinciden con la disponibilidad de las materias y sus docentes.` : ''}`
                : `El grupo requiere ${total} sesiones. De las ${free} franjas libres de su turno, solo ${slots.size} coinciden con la disponibilidad de sus materias y docentes.`,
            items: entries.map(({ course, teacherName }) => `${course.name} (${teacherName}) → ${course.weekly_sessions} ses.`),
            suggestion: physicalShortage
                ? 'Revisa las franjas reservadas y la carga semanal de las materias del grupo.'
                : 'Revisa las franjas permitidas de las materias y la disponibilidad de sus docentes dentro del turno.',
            actionRoute: '/data',
        }, `Grupo ${name}: suma ${total} sesiones semanales y solo tiene ${slots.size} horas compatibles (faltan ${deficit} h).`);
    }

    for (const { groupId, name, entries } of groupDemands.values()) {
        if (overloadedGroups.has(groupId) || entries.some(({ course }) => blockedCourseIds.has(course.id))) continue;
        const bottleneck = findHallBottleneck(entries);
        if (!bottleneck) continue;
        const items = bottleneck.entries.map(({ course, teacherName }) =>
            `${course.name} (${teacherName}) → ${course.weekly_sessions} ses.`);
        pushDiagnostic({
            category: 'group_bottleneck',
            title: `Empalme horario en grupo ${name}`,
            required: bottleneck.required,
            available: bottleneck.available,
            deficit: bottleneck.deficit,
            summary: `Estas ${bottleneck.entries.length} materias del grupo ${name} suman ${bottleneck.required} sesiones, pero los horarios de sus docentes solo cubren ${bottleneck.available} horas distintas de la semana (faltan ${bottleneck.deficit} h sin traslape).`,
            items,
            suggestion: 'Amplía la disponibilidad de alguno de estos docentes hacia otras horas o asigna una de estas materias a un profesor con otro horario.',
            actionRoute: '/data',
        }, `Empalme en grupo ${name}: ${bottleneck.entries.length} materias requieren ${bottleneck.required} sesiones pero solo coinciden en ${bottleneck.available} horas distintas.`);
    }

    for (const { teacher, entries } of teacherDemands.values()) {
        if (overloadedTeachers.has(teacher.id) || entries.some(({ course }) => blockedCourseIds.has(course.id))) continue;
        const bottleneck = findHallBottleneck(entries);
        if (!bottleneck) continue;
        const items = groupCoursesSummary(bottleneck.entries);
        pushDiagnostic({
            category: 'teacher_bottleneck',
            title: `Empalme horario · ${teacher.name}`,
            required: bottleneck.required,
            available: bottleneck.available,
            deficit: bottleneck.deficit,
            summary: `Un subconjunto de sus grupos suma ${bottleneck.required} sesiones, pero por los turnos y reservas de esos grupos solo coinciden ${bottleneck.available} horas disponibles (faltan ${bottleneck.deficit} h).`,
            items,
            suggestion: 'Amplía la disponibilidad del docente en los turnos afectados o reasigna uno de esos grupos en Datos → Materias.',
            actionRoute: '/data',
        }, `${teacher.name}: ${bottleneck.required} sesiones compiten por solo ${bottleneck.available} horas útiles en sus grupos.`);
    }

    if (!problems.length && events.length > 1600) invalid('La carga supera el límite de 1,600 sesiones por ejecución.');
    const model = {
        teachers, rooms, courses, events, tutorials, groupIndexes, groupNames,
        fixed: reserves, fixedTeachers, fixedGroups, fixedRooms, preferEarlyHours: input.preferEarlyHours === true,
    };
    return { model, teacherDemands, groupDemands, diagnostics, problems };
}

export function prepareTimetable(input) {
    const { model, problems, diagnostics } = inspectTimetable(input);
    if (problems.length) {
        const categories = new Set(diagnostics.map(item => item.category));
        let headline = 'No es posible generar el horario con los datos actuales.';
        if (categories.size === 1 && (categories.has('teacher_overload') || categories.has('teacher_empty'))) {
            const count = diagnostics.length;
            headline = count === 1
                ? 'La disponibilidad de un docente no alcanza para cubrir sus materias asignadas.'
                : `${count} docentes tienen más horas de clase asignadas que horas disponibles en su horario.`;
        } else if (categories.has('group_bottleneck') && categories.size === 1) {
            headline = 'Varias materias de un mismo grupo coinciden en muy pocas horas y no caben sin empalmarse.';
        } else if (categories.has('group_overload') && categories.size === 1) {
            headline = 'La carga semanal supera las franjas disponibles del grupo.';
        }
        throw new TimetableError('infeasible', headline, problems, diagnostics);
    }
    return model;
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
        const roomSlots = course.tutoring === true ? room?.tutoringSlots : room?.slots;
        if (!isClassSlot(slot) || !room || room.group_id !== course.group_id ||
            room.capacity < course.students || !roomSlots.has(slot) || !course.slots.has(slot)) {
            hard.eligibility++;
            continue;
        }
        if (course.tutoring !== true) {
            const teacher = model.teachers.get(course.teacher_id);
            if (!teacher.slots.has(slot)) hard.availability++;
            occupy(teachers, teacher.index * SLOT_COUNT + slot, 'teachers');
        }
        occupy(rooms, room.index * SLOT_COUNT + slot, 'rooms');
        occupy(groups, model.groupIndexes.get(course.group_id) * SLOT_COUNT + slot, 'groups');
        const key = course.index * DAYS.length + slotDay(slot);
        const dayCount = (daily.get(key) ?? 0) + 1;
        daily.set(key, dayCount);
        if (dayCount > course.dailyMax) hard.distribution++;
    }
    let scheduledTutorials = 0;
    for (const course of model.courses.values()) {
        const count = counts.get(course.id) ?? 0;
        if (course.tutoring === true) {
            scheduledTutorials += Math.min(count, 1);
            hard.sessions += Math.max(0, count - 1);
        } else {
            hard.sessions += Math.abs(course.weekly_sessions - count);
        }
    }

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
        required: model.events.length + scheduledTutorials,
    };
}
