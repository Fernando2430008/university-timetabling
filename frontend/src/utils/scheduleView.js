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
        byRoom.get(block.room_id).set(block.start_slot, {
            name: block.name, teacher: teachers.get(block.teacher_id)?.name ?? 'Docente por confirmar', fixed: true,
        });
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

export function courseRelations(view, focusGroup) {
    const focus = [...view.courses.values()].filter(course => course.group_id === focusGroup);
    const teachers = new Set(focus.map(course => course.teacher_id).filter(Boolean));
    const ids = [...view.courses.values()]
        .filter(course => course.group_id === focusGroup || teachers.has(course.teacher_id))
        .map(course => course.id);
    const edges = new Map(ids.map(id => [id, new Map()]));
    for (const [index, id] of ids.entries()) {
        for (const otherId of ids.slice(index + 1)) {
            const first = view.courses.get(id);
            const second = view.courses.get(otherId);
            const teacher = first.teacher_id != null && first.teacher_id === second.teacher_id;
            const group = first.group_id === second.group_id;
            const firstSessions = view.byCourse.get(id);
            const secondSessions = view.byCourse.get(otherId);
            const sharedRoom = secondSessions.some(session => firstSessions.some(first => first.room_id === session.room_id));
            if (!teacher && !group && !sharedRoom) continue;
            const clash = secondSessions.some(session => firstSessions.some(first => first.slot === session.slot &&
                (teacher || group || first.room_id === session.room_id)));
            const type = clash ? 'conflict' : teacher && (group || sharedRoom) ? 'both' : teacher ? 'teacher' : 'group';
            edges.get(id).set(otherId, type);
            edges.get(otherId).set(id, type);
        }
    }
    return { ids, focus, edges };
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
