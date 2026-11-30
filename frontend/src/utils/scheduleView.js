import { DAYS, HOURS, TIME_SLOTS, slotDay } from '../../../backend/calendar.mjs';
import { original, referenceInstance } from './instances.js';
import { isCai } from './groupActivities.js';

export function originalScheduleView(terms, groupCounts) {
    const input = referenceInstance(terms, groupCounts);
    const view = scheduleView(input, { schedule: [], fixed: [] });
    view.original = true;
    view.courses.clear();
    view.byCourse.clear();
    for (const group of original.filter(item => view.rooms.has(item.id))) {
        const room = view.rooms.get(group.id);
        room.sourceTitle = group.title;
        const first = group.hours[0];
        room.visible_hours = Array.from({ length: group.hours.at(-1) - first + 1 }, (_, i) => first + i);
        group.lessons.forEach(([row, text, slots], index) => {
            const lines = text.trim().split('\n').map(line => line.trim()).filter(Boolean);
            const reversed = row === 37 && group.id === 401;
            const sourceName = lines[reversed ? 1 : 0];
            const tutoring = isCai(sourceName);
            const name = tutoring ? 'Tutoría' : sourceName;
            const raw = tutoring ? text.replace(/\bCAI\b/i, name) : text;
            const teacher = lines[reversed ? 0 : 1] ?? '';
            const assignment = row === null
                ? input.fixed.find(block => block.room_id === group.id && block.start_slot === slots[0])
                : input.courses.find(course => course.sourceRow === row && course.group_id === group.id);
            const id = group.id * 1000 + index;
            const course = { id, group_id: group.id, name, teacher_id: assignment?.teacher_id ?? null, teacherLabel: teacher };
            view.courses.set(id, course);
            const sessions = slots.map(slot => ({ name, teacher, raw, course_id: id, room_id: group.id, slot }));
            view.byCourse.set(id, sessions);
            for (const cell of sessions) view.byRoom.get(group.id).set(cell.slot, cell);
        });
    }
    return view;
}

export function scheduleView(input, result) {
    const rooms = new Map(input.rooms.toSorted((first, second) => first.group_id - second.group_id || first.id - second.id)
        .map(room => [room.id, room]));
    const courses = new Map(input.courses.map(course => [course.id, course]));
    const teachers = new Map(input.teachers.map(teacher => [teacher.id, teacher]));
    const byRoom = new Map(input.rooms.map(room => [room.id, new Map()]));
    const byCourse = new Map(input.courses.map(course => [course.id, []]));
    for (const assignment of result.schedule) {
        const course = courses.get(assignment.course_id);
        const teacher = teachers.get(course.teacher_id);
        const cell = {
            name: course.name, teacher: teacher.name, course_id: course.id,
            room_id: assignment.room_id, slot: assignment.start_slot,
        };
        byRoom.get(assignment.room_id).set(assignment.start_slot, cell);
        byCourse.get(course.id).push(cell);
    }
    for (const block of result.fixed) {
        const room = rooms.get(block.room_id);
        const teacherId = block.teacher_id ?? null;
        const id = JSON.stringify([room.group_id, teacherId, block.name]);
        if (!courses.has(id)) {
            courses.set(id, { id, group_id: room.group_id, name: block.name, teacher_id: teacherId });
            byCourse.set(id, []);
        }
        const cell = {
            name: block.name, teacher: teachers.get(teacherId)?.name ?? 'Docente por confirmar', fixed: true,
            course_id: id, room_id: room.id, slot: block.start_slot,
        };
        byRoom.get(room.id).set(cell.slot, cell);
        byCourse.get(id).push(cell);
    }
    return { rooms, courses, teachers, byRoom, byCourse };
}

export function visibleHours(room) {
    if (room.visible_hours) return room.visible_hours;
    const indexes = TIME_SLOTS.map((_, index) => index);
    if (room.shift === 'Matutino') return indexes.slice(0, 8);
    if (room.shift === 'Vespertino') return indexes.slice(9);
    return indexes;
}

function relationBetween(view, first, second) {
    const teacher = first.teacher_id != null && first.teacher_id === second.teacher_id;
    const group = first.group_id === second.group_id;
    const firstSessions = view.byCourse.get(first.id);
    const secondSessions = view.byCourse.get(second.id);
    const firstRooms = new Set(firstSessions.map(session => session.room_id));
    const sharedRoom = secondSessions.some(session => firstRooms.has(session.room_id));
    if (!teacher && !group && !sharedRoom) return null;
    const clash = secondSessions.some(session => firstSessions.some(other => other.slot === session.slot &&
        (teacher || group || other.room_id === session.room_id)));
    if (clash) return 'conflict';
    return teacher && (group || sharedRoom) ? 'both' : teacher ? 'teacher' : 'group';
}

export function coursesForGroup(view, groupId) {
    return [...view.courses.values()].filter(course => course.group_id === groupId)
        .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

export function relatedCourses(view, course) {
    const relations = [];
    for (const other of view.courses.values()) {
        if (other.id === course.id) continue;
        const type = relationBetween(view, course, other);
        if (type) relations.push({ course: other, type });
    }
    return relations.sort((a, b) => a.course.group_id - b.course.group_id || a.course.name.localeCompare(b.course.name, 'es'));
}

export function courseRelations(view, focusGroup) {
    const focus = coursesForGroup(view, focusGroup);
    const ids = [...new Set([
        ...focus.map(course => course.id),
        ...focus.flatMap(course => relatedCourses(view, course).map(item => item.course.id)),
    ])];
    const edges = new Map(ids.map(id => [id, new Map()]));
    for (const [index, id] of ids.entries()) {
        for (const otherId of ids.slice(index + 1)) {
            const first = view.courses.get(id);
            const second = view.courses.get(otherId);
            const type = relationBetween(view, first, second);
            if (!type) continue;
            edges.get(id).set(otherId, type);
            edges.get(otherId).set(id, type);
        }
    }
    return { ids, edges };
}

export function getExportRows(view, room) {
    return visibleHours(room).map(hour => {
        const label = TIME_SLOTS[hour];
        return [label.replace(' (Receso)', ''), ...DAYS.map((_, day) => {
            if (label.includes('Receso')) return 'Receso';
            const cell = view.byRoom.get(room.id).get(day * HOURS + hour);
            if (view.original) return cell?.raw ?? '';
            return cell ? `${cell.name}\n${cell.teacher}` : '—';
        })];
    });
}

export function describeSession({ slot }) {
    return `${DAYS[slotDay(slot)]} · ${TIME_SLOTS[slot % HOURS]}`;
}
