const STORAGE_KEYS = {
    TEACHERS: 'utp_teachers',
    ROOMS: 'utp_rooms',
    COURSES: 'utp_courses',
    CONSTRAINTS: 'utp_constraints',
    SCHEDULE: 'utp_schedule',
    STUDENTS: 'utp_students'
};

// Inicializar estudiantes por cuatrimestre con valores por defecto
const getDefaultStudents = () => {
    const students = {};
    for (let i = 1; i <= 10; i++) {
        students[i] = 0;
    }
    return students;
};

export const storage = {
    getTeachers: () => JSON.parse(localStorage.getItem(STORAGE_KEYS.TEACHERS) || '[]'),
    setTeachers: (data) => localStorage.setItem(STORAGE_KEYS.TEACHERS, JSON.stringify(data)),

    getRooms: () => JSON.parse(localStorage.getItem(STORAGE_KEYS.ROOMS) || '[]'),
    setRooms: (data) => localStorage.setItem(STORAGE_KEYS.ROOMS, JSON.stringify(data)),

    getCourses: () => JSON.parse(localStorage.getItem(STORAGE_KEYS.COURSES) || '[]'),
    setCourses: (data) => localStorage.setItem(STORAGE_KEYS.COURSES, JSON.stringify(data)),

    getConstraints: () => JSON.parse(localStorage.getItem(STORAGE_KEYS.CONSTRAINTS) || '[]'),
    setConstraints: (data) => localStorage.setItem(STORAGE_KEYS.CONSTRAINTS, JSON.stringify(data)),

    getSchedule: () => JSON.parse(localStorage.getItem(STORAGE_KEYS.SCHEDULE) || 'null'),
    setSchedule: (data) => localStorage.setItem(STORAGE_KEYS.SCHEDULE, JSON.stringify(data)),

    getStudents: () => JSON.parse(localStorage.getItem(STORAGE_KEYS.STUDENTS) || JSON.stringify(getDefaultStudents())),
    setStudents: (data) => localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(data)),
};
