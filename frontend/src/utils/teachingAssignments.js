import { INITIAL_COURSES, INITIAL_TEACHERS } from './initialData.js';

export const GROUP_CAPACITY = 35;
export const MAX_GROUPS = 99;

export function personalGroupCount(students, configured) {
    return configured ?? Math.max(1, Math.ceil((Number(students) || 0) / GROUP_CAPACITY));
}

// Los catálogos anteriores guardaban un único teacher_id por materia.
export function courseTeachers(course) {
    const ids = course.teacher_ids ?? [course.teacher_id];
    return [...new Set(ids.map(Number).filter(id => Number.isSafeInteger(id) && id > 0))];
}

export function withCourseTeachers(course, selected) {
    const teacher_ids = courseTeachers({ teacher_ids: selected });
    const group_teachers = Object.fromEntries(Object.entries(course.group_teachers ?? {})
        .filter(([, teacher]) => teacher_ids.includes(Number(teacher))));
    return { ...course, teacher_ids, teacher_id: teacher_ids[0] ?? null, group_teachers };
}

export function teacherForGroup(course, groupId) {
    const teachers = courseTeachers(course);
    const selected = Number(course.group_teachers?.[groupId]);
    if (teachers.includes(selected)) return selected;
    if (!teachers.length) return null;
    return teachers[(groupId % 100 - 1) % teachers.length];
}

export function setTeacherCourses(courses, teacherId, selectedCourses) {
    return courses.map(course => {
        const ids = courseTeachers(course);
        const selected = selectedCourses.includes(course.id);
        if (selected === ids.includes(teacherId)) return course;
        return withCourseTeachers(course, selected ? [...ids, teacherId] : ids.filter(id => id !== teacherId));
    });
}

export function withDefaultTeachers(courses, teachers, { onlyLegacyGaps = false } = {}) {
    const presetCourses = new Map(INITIAL_COURSES.map(course => [course.id, course]));
    const availableTeachers = new Map(teachers.map(teacher => [teacher.id, teacher.name]));
    const presetTeachers = INITIAL_TEACHERS.filter(teacher => availableTeachers.get(teacher.id) === teacher.name);
    return courses.map(course => {
        if (onlyLegacyGaps && (course.teacher_ids != null || course.teacher_id != null)) return course;
        const preset = presetCourses.get(course.id);
        const matchesPreset = preset && preset.name === course.name && preset.cuatrimestre === Number(course.cuatrimestre);
        const candidates = matchesPreset ? presetTeachers.filter(teacher => teacher.assignedCourses.includes(preset.id)) : [];
        if (onlyLegacyGaps && !candidates.length) return course;
        return withCourseTeachers(course, candidates.map(teacher => teacher.id));
    });
}

