import { DAYS, HOURS, SLOT_COUNT, slotDay } from './calendar.mjs';

export function placeTutorials(model, regularSchedule) {
    if (!model.tutorials.size) return { schedule: regularSchedule, pendingTutorials: [] };

    const busyGroups = new Set(model.fixedGroups);
    const windows = Array.from({ length: model.groupIndexes.size * DAYS.length }, () => ({ first: HOURS, last: -1 }));
    function includeBlock(groupIndex, slot) {
        const window = windows[groupIndex * DAYS.length + slotDay(slot)];
        window.first = Math.min(window.first, slot % HOURS);
        window.last = Math.max(window.last, slot % HOURS);
    }
    for (const key of model.fixedGroups) includeBlock(Math.floor(key / SLOT_COUNT), key % SLOT_COUNT);
    for (const assignment of regularSchedule) {
        const course = model.courses.get(assignment.course_id);
        const groupIndex = model.groupIndexes.get(course.group_id);
        const slot = assignment.start_slot;
        busyGroups.add(groupIndex * SLOT_COUNT + slot);
        includeBlock(groupIndex, slot);
    }

    const schedule = [...regularSchedule];
    const pendingTutorials = [];
    for (const course of model.tutorials.values()) {
        const groupIndex = model.groupIndexes.get(course.group_id);
        const candidates = [];
        for (const option of course.options) {
            if (busyGroups.has(option.groupKey)) continue;
            const hour = option.slot % HOURS;
            const { first, last } = windows[groupIndex * DAYS.length + slotDay(option.slot)];
            // Primero un hueco, después una salida extendida, luego una entrada anticipada o un día libre.
            const priority = last < 0 ? 3 : hour < first ? 2 : hour > last ? 1 : 0;
            const order = priority === 1 ? last : priority === 2 ? first - hour : 0;
            candidates.push({ option, priority, order, hour });
        }
        candidates.sort((a, b) => a.priority - b.priority || a.order - b.order ||
            a.hour - b.hour || a.option.slot - b.option.slot);
        const choice = candidates[0]?.option;
        if (choice) schedule.push({ course_id: course.id, room_id: choice.room, start_slot: choice.slot });
        else pendingTutorials.push({
            groupId: course.group_id,
            groupName: model.groupNames.get(course.group_id),
        });
    }
    return { schedule, pendingTutorials };
}
