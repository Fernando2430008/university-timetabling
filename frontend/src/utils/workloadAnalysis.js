import { inspectTimetable } from '../../../backend/timetable.mjs';
import { buildScheduleInput } from './scheduleInput.js';

export function analyzeWorkload(mode, terms, groupCounts, activities = {}) {
    let input;
    try {
        input = buildScheduleInput(mode, terms, groupCounts, activities);
        if (!input.rooms.length) return { input, teachers: [], diagnostics: [] };
        const { teacherDemands, model, diagnostics } = inspectTimetable(input);
        const teachers = [...teacherDemands.values()].map(({ teacher, total, slots }) => ({
            id: teacher.id,
            name: teacher.name,
            shortName: teacher.name.length > 22 ? teacher.name.slice(0, 21) + '…' : teacher.name,
            required: total,
            available: slots.size,
            deficit: Math.max(0, total - slots.size),
            utilization: slots.size ? total / slots.size : Infinity,
        })).sort((a, b) => b.deficit - a.deficit || b.utilization - a.utilization || b.required - a.required);

        return {
            input, teachers, diagnostics,
            totalSessions: [...model.courses.values()].filter(course => course.tutoring !== true)
                .reduce((sum, course) => sum + course.weekly_sessions, 0),
            tutorials: model.tutorials.size,
            overloadedCount: teachers.filter(teacher => teacher.deficit > 0).length,
        };
    } catch (error) {
        return { input, error: error.message };
    }
}
