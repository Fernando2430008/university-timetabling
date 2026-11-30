import { INITIAL_COURSES } from './initialData.js';

const coursesById = new Map(INITIAL_COURSES.map(course => [course.id, course]));
const previousTitles = new Map([
    [36, 'Estadía Técnico Superior Universitario'],
    [42, 'Optativa I'],
    [49, 'Optativa II'],
    [56, 'Optativa III'],
    [58, 'Estadía Ingeniería'],
]);
const previousWeeklySessions = new Map([[17, 6], [47, 6]]);

export function findPresetCourse(course) {
    const preset = coursesById.get(Number(course.id));
    if (preset && Number(course.cuatrimestre) === preset.cuatrimestre &&
        (course.name === preset.name || course.name === previousTitles.get(preset.id))) return preset;
    return undefined;
}

export function updateStoredCurriculum(courses) {
    return courses.map(course => {
        const preset = findPresetCourse(course);
        if (!preset || course.curriculum_hours != null) return course;
        const previous = previousWeeklySessions.get(preset.id) ?? preset.weekly_sessions;
        const fromDefault = Number(course.weekly_sessions ?? course.duration) === previous;
        const weekly_sessions = fromDefault ? preset.weekly_sessions : course.weekly_sessions;
        const updated = {
            ...course, name: preset.name, curriculum_hours: preset.curriculum_hours, weekly_sessions,
        };
        if (fromDefault && Number(course.max_per_day) > weekly_sessions) updated.max_per_day = weekly_sessions;
        return updated;
    });
}
