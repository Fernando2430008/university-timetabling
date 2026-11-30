import { INITIAL_COURSES, INITIAL_TEACHERS } from './initialData';
import { withDefaultTeachers } from './teachingAssignments.js';
import { isCai } from './groupActivities.js';
import { updateStoredCurriculum } from './curriculum.js';

const STORAGE_KEYS = {
    TEACHERS: 'utp_teachers',
    ROOMS: 'utp_rooms',
    COURSES: 'utp_courses',
    CONSTRAINTS: 'utp_constraints',
    SCHEDULE: 'utp_schedule',
    STUDENTS: 'utp_students',
    SCHEDULE_ROOMS: 'utp_schedule_rooms'
};

const inputKeys = new Set([STORAGE_KEYS.TEACHERS, STORAGE_KEYS.COURSES, STORAGE_KEYS.STUDENTS, STORAGE_KEYS.CONSTRAINTS]);
function saveInput(key, data) {
    localStorage.setItem(key, JSON.stringify(data));
    window.dispatchEvent(new Event('iti-personal-data'));
}

export function onPersonalDataChange(callback) {
    const fromOtherTab = event => {
        if (event.storageArea === localStorage && (event.key === null || inputKeys.has(event.key))) callback();
    };
    window.addEventListener('iti-personal-data', callback);
    window.addEventListener('storage', fromOtherTab);
    return () => {
        window.removeEventListener('iti-personal-data', callback);
        window.removeEventListener('storage', fromOtherTab);
    };
}

// Inicializar estudiantes por cuatrimestre con valores por defecto
const getDefaultStudents = () => {
    const students = {};
    for (let i = 1; i <= 10; i++) {
        students[i] = 0;
    }
    return students;
};

export const storage = {
    getTeachers: () => {
        try {
            const stored = localStorage.getItem(STORAGE_KEYS.TEACHERS);
            return stored ? JSON.parse(stored) : INITIAL_TEACHERS;
        } catch (e) {
            console.error("Error parsing teachers from storage", e);
            return INITIAL_TEACHERS;
        }
    },
    setTeachers: (data) => saveInput(STORAGE_KEYS.TEACHERS, data),

    getRooms: () => JSON.parse(localStorage.getItem(STORAGE_KEYS.ROOMS) || '[]'),
    setRooms: (data) => localStorage.setItem(STORAGE_KEYS.ROOMS, JSON.stringify(data)),

    getCourses: () => {
        try {
            const stored = localStorage.getItem(STORAGE_KEYS.COURSES);
            return stored ? withDefaultTeachers(updateStoredCurriculum(JSON.parse(stored).filter(course => !isCai(course.name))),
                storage.getTeachers(), { onlyLegacyGaps: true })
                : withDefaultTeachers(INITIAL_COURSES, storage.getTeachers());
        } catch (e) {
            console.error("Error parsing courses from storage", e);
            return withDefaultTeachers(INITIAL_COURSES, storage.getTeachers());
        }
    },
    setCourses: (data) => saveInput(STORAGE_KEYS.COURSES, data),

    getConstraints: () => JSON.parse(localStorage.getItem(STORAGE_KEYS.CONSTRAINTS) || '[]'),
    setConstraints: (data) => saveInput(STORAGE_KEYS.CONSTRAINTS, data),

    getSchedule: () => JSON.parse(localStorage.getItem(STORAGE_KEYS.SCHEDULE) || 'null'),
    setSchedule: (data) => localStorage.setItem(STORAGE_KEYS.SCHEDULE, JSON.stringify(data)),

    getStudents: () => JSON.parse(localStorage.getItem(STORAGE_KEYS.STUDENTS) || JSON.stringify(getDefaultStudents())),
    setStudents: (data) => saveInput(STORAGE_KEYS.STUDENTS, data),

    getScheduleRooms: () => JSON.parse(localStorage.getItem(STORAGE_KEYS.SCHEDULE_ROOMS) || '[]'),
    setScheduleRooms: (data) => localStorage.setItem(STORAGE_KEYS.SCHEDULE_ROOMS, JSON.stringify(data)),
};
