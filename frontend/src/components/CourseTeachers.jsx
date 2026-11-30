import { courseTeachers, MAX_GROUPS, personalGroupCount, teacherForGroup, withCourseTeachers } from '../utils/teachingAssignments';

export default function CourseTeachers({ course, teachers, students, groupCounts, onChange }) {
    const selected = courseTeachers(course);
    const term = course.cuatrimestre;
    const count = term ? Math.min(MAX_GROUPS, personalGroupCount(students[term], groupCounts[term])) : 0;
    const names = new Map(teachers.map(teacher => [teacher.id, teacher.name]));
    return <div className="course-teachers">
        <details>
            <summary>Docentes de la materia <span>{selected.length || 'Por asignar'}</span></summary>
            <fieldset>
                <legend>Selecciona quiénes pueden impartirla</legend>
                {teachers.map(teacher => <label key={teacher.id}>
                    <input type="checkbox" checked={selected.includes(teacher.id)} onChange={event => onChange(
                        withCourseTeachers(course, event.target.checked ? [...selected, teacher.id] : selected.filter(id => id !== teacher.id))
                    )} />{teacher.name}
                </label>)}
                {!teachers.length && <p>Registra un docente en Profesores.</p>}
            </fieldset>
        </details>
        {selected.length > 1 && count > 0 && <div className="group-teachers">
            <p>Los docentes se alternan por grupo. Puedes elegir quién impartirá todas sus sesiones.</p>
            {Array.from({ length: count }, (_, index) => {
                const group = Number(course.cuatrimestre) * 100 + index + 1;
                const defaultId = teacherForGroup({ ...course, group_teachers: {} }, group);
                return <label key={group}>Grupo {course.cuatrimestre}-{index + 1}
                    <select value={course.group_teachers?.[group] ?? ''} onChange={event => {
                        const group_teachers = { ...course.group_teachers };
                        if (event.target.value) group_teachers[group] = Number(event.target.value);
                        else delete group_teachers[group];
                        onChange({ ...course, group_teachers });
                    }}>
                        <option value="">Automático · {names.get(defaultId)}</option>
                        {selected.map(id => <option key={id} value={id}>{names.get(id)}</option>)}
                    </select>
                </label>;
            })}
        </div>}
    </div>;
}
