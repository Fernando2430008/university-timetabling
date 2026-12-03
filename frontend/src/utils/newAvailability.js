import { DAYS, HOURS, isClassSlot } from '../../../backend/calendar.mjs';
import { createAvailability, INITIAL_COURSES, INITIAL_TEACHERS } from './initialData.js';
import { GROUP_CAPACITY, MAX_GROUPS, teacherForGroup, withDefaultTeachers } from './teachingAssignments.js';

export const NEW_AVAILABILITY_MAX_HOUR = 12; // 16:45 - 17:40 (entrada máxima a las 16:45)
export const NEW_AVAILABILITY_VISIBLE_HOURS = Array.from({ length: NEW_AVAILABILITY_MAX_HOUR + 1 }, (_, i) => i);
export const NEW_AVAILABILITY_SLOTS = Array.from({ length: DAYS.length * HOURS }, (_, slot) => slot)
    .filter(slot => isClassSlot(slot) && slot % HOURS <= NEW_AVAILABILITY_MAX_HOUR);

export const NEW_AVAILABILITY_NOTES = [
    'Las clases pueden empezar desde las 07:00 y deben terminar a más tardar a las 17:40. La búsqueda favorece entradas y salidas tempranas y reduce los huecos entre clases.',
    'Todos los docentes conservan exactamente sus materias reales asignadas en el plan de estudios ITI.',
    'Las disponibilidades de los 31 profesores se distribuyen entre los bloques matutino, mediodía y vespertino temprano para evitar empalmes y cuellos de botella en cualquier cuatrimestre.',
];

const uniform = slots => ({
    'Lunes': slots,
    'Martes': slots,
    'Miércoles': slots,
    'Jueves': slots,
    'Viernes': slots,
});

// Franjas válidas: 0-3 (07:00-10:40), 5-7 (11:10-13:55), 9-12 (14:00-17:40)
const NEW_DAY_SLOTS = {
    1: uniform([0, 1, 2, 3, 5, 6, 7]),                // Myriam Ornelas (Inglés I, II · 10h/gpo) -> 35h
    2: uniform([0, 1, 2, 9, 10, 11, 12]),             // Arturo Mascorro (Redes · 9h/gpo) -> 35h
    3: uniform([0, 1, 2, 3, 5]),                      // Carlos Orozco (Fund. Matemáticos · 7h/gpo) -> 25h
    4: uniform([1, 2, 3, 5, 6, 7]),                   // Erendia Gutierrez (DHV, Hab. Socioemocionales · 8h/gpo) -> 30h
    5: {                                              // Luis Felipe (Des. Pensamiento · 4h/gpo) -> 24h
        'Lunes': [3, 5, 6, 7, 9, 10],
        'Martes': [3, 5, 6, 7, 9, 10],
        'Miércoles': [3, 5, 6, 7, 9, 10],
        'Jueves': [3, 5, 6, 7, 9, 10],
        'Viernes': [],
    },
    6: uniform([2, 3, 5, 6, 7, 9, 10, 11]),           // Fernando Requena (Programación · 9h/gpo) -> 40h
    7: uniform([0, 1, 2, 3, 5, 6, 7, 9]),             // Adriana L. Trujillo (Inglés VI, VII · 10h/gpo) -> 40h
    8: uniform([3, 5, 6, 7, 9, 10, 11]),              // Alma Leticia (Ética, Liderazgo · 8h/gpo) -> 35h
    9: uniform([2, 3, 5, 6, 7, 9, 10, 11, 12]),       // Juan M. Ornelas (Proyectos · 12h/gpo) -> 45h
    10: uniform([3, 5, 6, 7, 9, 10, 11, 12]),         // Manuel Ruiz M. (Seguridad, Forense · 11h/gpo) -> 40h
    11: uniform([1, 2, 3, 5, 6, 7, 9, 10, 11, 12]),   // Hugo E. Treviño (IA · 11h/gpo) -> 50h
    12: uniform([0, 1, 2, 9, 10, 11, 12]),            // Marina C. Flores (Inglés V, VIII · 10h/gpo) -> 35h
    13: uniform([7, 9, 10, 11, 12]),                  // Carlos Castillo (Ética y Legislación · 4h/gpo) -> 25h
    14: uniform([1, 2, 3, 5, 6, 7, 9]),               // Maribel A. Marin (Cálculo Dif/Int · 10h/gpo) -> 35h
    15: uniform([5, 6, 7, 9, 10, 11, 12]),            // Luis R. Flores (Servidores, Disruptivas · 10h/gpo) -> 35h
    16: uniform([0, 1, 2, 3, 5, 6, 7, 9, 10, 11, 12]),// Israel Pulido P. (SO, Electrónica, IoT · 15h/gpo) -> 55h
    17: uniform([0, 1, 2, 3, 5, 6]),                  // Eduardo P. Gonzalez (Física, Probabilidad · 11h/gpo) -> 30h
    18: uniform([0, 1, 2, 3, 5, 6, 7, 9, 10, 11, 12]),// M.I. Hugo O. Camargo (Optativas I-III · 18h/gpo) -> 55h
    19: uniform([5, 6, 7, 9, 10, 11]),                // PA (Habilidades Gerenciales · 4h/gpo) -> 30h
    20: uniform([0, 1, 2, 3, 5, 6, 7, 9, 10, 11]),    // Omar Jasso Luna (BD, Ciencia de Datos · 16h/gpo) -> 50h
    21: uniform([1, 2, 3, 5, 6, 7, 9, 10]),           // Karla E. Vázquez (Com., Calidad · 11h/gpo) -> 40h
    22: uniform([2, 3, 5, 6, 7, 9, 10, 11, 12]),      // Alberto García (Web · 11h/gpo) -> 45h
    23: uniform([0, 1, 2, 3, 5, 6, 7]),               // Alma Delia Amaya (Inglés III, IV · 10h/gpo) -> 35h
    24: uniform([2, 3, 5, 6, 7, 9, 10, 11]),          // Jorge A. Hernández (Móviles, Estándares · 12h/gpo) -> 40h
    25: uniform([1, 2, 3, 5, 6, 7, 9]),               // José Fidencio (Proy. Int. I, II · 8h/gpo) -> 35h
    26: uniform([2, 3, 5, 6, 7, 9]),                  // Jean-Michael Richer (Análisis y Diseño · 5h/gpo) -> 30h
    27: uniform([2, 3, 5, 6, 7, 9, 10, 11]),          // Hiram Herrera R. (POO, Est. Datos · 12h/gpo) -> 40h
    28: uniform([1, 2, 3, 5, 6, 7, 9, 10]),           // Marco A. Nuño (Cálculo VV, Ec. Dif · 10h/gpo) -> 40h
    29: uniform([2, 3, 5, 6, 7, 9]),                  // Mario H. Rodríguez (Proy. Int. III · 4h/gpo) -> 30h
    30: uniform([0, 1, 2, 3, 5, 6, 7, 9, 10, 11]),    // Raquel (Estadía TSU · 40h/gpo) -> 50h
    31: uniform([0, 1, 2, 3, 5, 6, 7, 9, 10, 11, 12]),// Said P. Martagón (Estadía Ing · 40h/gpo) -> 55h
};

export function balancedTeachers() {
    return INITIAL_TEACHERS.map(teacher => ({
        ...teacher,
        availability: createAvailability(NEW_DAY_SLOTS[teacher.id]),
    }));
}

export function newAvailabilityTeachers() {
    return balancedTeachers().map(teacher => ({ ...teacher, source: 'Nueva disponibilidad (07:00–16:45 entrada)' }));
}

export function newAvailabilityInstance(terms = [], groupCounts = {}) {
    const teachers = newAvailabilityTeachers();
    const allCourses = withDefaultTeachers(INITIAL_COURSES, teachers);
    const rooms = [];
    const courses = [];

    for (const quarter of terms) {
        const quarterCourses = allCourses.filter(course => Number(course.cuatrimestre) === quarter);
        const groupCount = groupCounts[quarter] ?? 1;
        if (!Number.isInteger(groupCount) || groupCount < 1 || groupCount > MAX_GROUPS) {
            throw new Error(`El cuatrimestre ${quarter} admite entre 1 y ${MAX_GROUPS} grupos.`);
        }
        for (let index = 1; index <= groupCount; index++) {
            const id = quarter * 100 + index;
            rooms.push({
                id,
                name: `${quarter}-${index}`,
                group_id: id,
                capacity: GROUP_CAPACITY,
                students: 0,
                shift: '07:00–16:45 (entrada máx.)',
                visible_hours: NEW_AVAILABILITY_VISIBLE_HOURS,
                available_slots: NEW_AVAILABILITY_SLOTS,
            });
            for (const course of quarterCourses) {
                const weekly = Number(course.weekly_sessions ?? 1);
                courses.push({
                    ...course,
                    id: courses.length + 1,
                    teacher_id: teacherForGroup(course, id),
                    max_per_day: course.max_per_day ?? Math.ceil(weekly / DAYS.length),
                    group_id: id,
                    students: 0,
                });
            }
        }
    }

    return { teachers, rooms, courses, constraints: [], preferEarlyHours: true };
}
