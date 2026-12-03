import { DAYS, HOURS } from '../../../backend/calendar.mjs';
import { INITIAL_COURSES, INITIAL_TEACHERS } from './initialData.js';
import { balancedTeachers } from './newAvailability.js';
import { withDefaultTeachers } from './teachingAssignments.js';
import { isTutoring, slotsFromAvailability } from './groupActivities.js';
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
const legacyTeachers = new Map(INITIAL_TEACHERS.map(teacher => [teacher.id, teacher]));
// Las versiones anteriores también precargaban estas franjas del caso histórico.
const legacyExtraSlots = new Map([
    [9, [[9, HOURS + 9], [9, 10, 11, HOURS + 9, HOURS + 10, HOURS + 11]]],
    [20, [DAYS.map((_, day) => day * HOURS)]],
]);

function upgradeLegacyTeachers(records) {
    const defaults = new Map(balancedTeachers().map(teacher => [teacher.id, teacher]));
    return records.map(teacher => {
        const legacy = legacyTeachers.get(teacher.id);
        // Las fichas editadas guardaban sus asignaciones en el catálogo de materias.
        if (!legacy || legacy.name !== teacher.name || !Array.isArray(teacher.assignedCourses) ||
            teacher.available_slots !== undefined || !teacher.availability) return teacher;
        const previous = slotsFromAvailability(legacy.availability);
        const stored = new Set(slotsFromAvailability(teacher.availability));
        if (!previous.every(slot => stored.has(slot))) return teacher;
        const differences = stored.size - previous.length;
        const matches = differences === 0 || legacyExtraSlots.get(teacher.id)?.some(extra =>
            extra.length === differences && extra.every(slot => stored.has(slot)));
        return matches ? { ...teacher, availability: defaults.get(teacher.id).availability } : teacher;
    });
}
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
            const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.TEACHERS));
            if (Array.isArray(stored)) return upgradeLegacyTeachers(stored);
            if (stored?.version === 2 && Array.isArray(stored.teachers)) return stored.teachers;
        } catch (e) {
            console.error("Error parsing teachers from storage", e);
        }
        return balancedTeachers();
    },
    setTeachers: (teachers) => saveInput(STORAGE_KEYS.TEACHERS, { version: 2, teachers }),

    getRooms: () => JSON.parse(localStorage.getItem(STORAGE_KEYS.ROOMS) || '[]'),
    setRooms: (data) => localStorage.setItem(STORAGE_KEYS.ROOMS, JSON.stringify(data)),

    getCourses: () => {
        try {
            const stored = localStorage.getItem(STORAGE_KEYS.COURSES);
            return stored ? withDefaultTeachers(updateStoredCurriculum(JSON.parse(stored).filter(course => !isTutoring(course.name))),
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
