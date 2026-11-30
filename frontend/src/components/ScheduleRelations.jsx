import { useMemo, useRef, useState } from 'react';
import { courseRelations, coursesForGroup, describeSession, relatedCourses } from '../utils/scheduleView';

const types = {
    group: 'Grupo o aula',
    teacher: 'Docente',
    both: 'Docente y grupo o aula',
    conflict: 'Traslape en el horario',
};

function Legend() {
    return <div className="schedule-legend">
        {Object.entries(types).map(([type, label]) => <span key={type}><i className={`swatch edge-${type}`} /> {label}</span>)}
    </div>;
}

function Matrix({ view, relations }) {
    const { ids, edges } = relations;
    return <>
        <p className="visual-help">La matriz incluye las actividades del grupo y las que comparten docente o aula.</p>
        <div className="table-scroll matrix-scroll" tabIndex={0} role="region" aria-label="Matriz de adyacencia">
            <table className="relation-matrix">
                <thead><tr><th scope="col">Actividad</th>{ids.map((id, i) =>
                    <th scope="col" key={id} title={view.courses.get(id).name}>
                        <abbr title={view.courses.get(id).name}>{i + 1}</abbr>
                    </th>
                )}</tr></thead>
                <tbody>{ids.map((id, i) => {
                    const course = view.courses.get(id);
                    return <tr key={id}>
                        <th scope="row"><span className="matrix-key">{i + 1}</span> {course.name}<small>{view.rooms.get(course.group_id)?.name}</small></th>
                        {ids.map(other => {
                            const type = edges.get(id).get(other);
                            const description = type ? types[type] : other === id ? 'Misma materia' : 'Sin relación';
                            return <td key={other} title={description} aria-label={description}>
                                <span className={`matrix-cell edge-${type ?? (other === id ? 'self' : 'none')}`} />
                            </td>;
                        })}
                    </tr>;
                })}</tbody>
            </table>
        </div>
        <Legend />
    </>;
}

function sessionCount(sessions) {
    return sessions.length + (sessions.length === 1 ? ' sesión' : ' sesiones');
}

function GraphBranch({ view, title, neighbors, onSelect }) {
    const [expanded, setExpanded] = useState(false);
    const shown = expanded ? neighbors : neighbors.slice(0, 6);
    return <section className="graph-branch">
        <h4>{title}</h4>
        <ul className="graph-links">
            {shown.map(({ course, type }) => <li key={course.id} className={"edge-" + type}>
                <button type="button" className="graph-node" onClick={() => onSelect(course.id)}>
                    <strong>{course.name}</strong>
                    <span>{view.rooms.get(course.group_id)?.name} · {sessionCount(view.byCourse.get(course.id))}</span>
                    <small>{types[type]}</small>
                </button>
            </li>)}
        </ul>
        {neighbors.length > 6 && <button className="graph-more" type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? 'Ver menos' : 'Ver ' + (neighbors.length - 6) + ' más'}
        </button>}
    </section>;
}

function Graph({ view, room }) {
    const [selected, setSelected] = useState(null);
    const selectedHeading = useRef(null);
    const focus = useMemo(() => coursesForGroup(view, room.group_id), [view, room.group_id]);
    const course = view.courses.get(selected) ?? focus[0];
    const neighbors = useMemo(() => course ? relatedCourses(view, course) : [], [view, course]);
    if (!course) return <p className="visual-help">El grupo no tiene actividades en el horario.</p>;

    const same = neighbors.filter(item => item.course.group_id === course.group_id);
    const other = neighbors.filter(item => item.course.group_id !== course.group_id);
    const branches = [
        { title: 'Mismo grupo', neighbors: same },
        { title: 'Otros grupos', neighbors: other },
    ].filter(branch => branch.neighbors.length > 0);
    const choices = new Map([...focus, course, ...neighbors.map(item => item.course)].map(item => [String(item.id), item]));
    const teacher = course.teacherLabel || view.teachers.get(course.teacher_id)?.name || 'Docente por confirmar';
    const sessions = view.byCourse.get(course.id);

    function focusCourse(id) {
        setSelected(id);
        requestAnimationFrame(() => selectedHeading.current?.focus());
    }

    return <>
        <div className="graph-intro">
            <p>Explora las actividades que comparten grupo, aula o docente.</p>
            <label className="field-inline">Materia o actividad
                <select className="course-select" value={String(course.id)} onChange={event => setSelected(choices.get(event.target.value).id)}>
                    {[...choices.values()].map(item => <option key={item.id} value={String(item.id)}>
                        {item.name}{item.group_id !== room.group_id ? ' · ' + view.rooms.get(item.group_id)?.name : ''}
                    </option>)}
                </select>
            </label>
        </div>
        <div className="graph-canvas" role="region" aria-label="Grafo de relaciones entre actividades">
            <div className="graph-origin">
                <h3 ref={selectedHeading} tabIndex={-1}>{course.name}</h3>
                <p>{view.rooms.get(course.group_id)?.name} · {teacher}</p>
                <details className="graph-sessions" key={course.id}>
                    <summary>{sessionCount(sessions)}</summary>
                    <ul>{sessions.toSorted((a, b) => a.slot - b.slot).map(session =>
                        <li key={session.room_id + ':' + session.slot}>{describeSession(session)}</li>)}</ul>
                </details>
            </div>
            {branches.length ? <div className="graph-branches" data-split={branches.length > 1}>
                {branches.map(branch => <GraphBranch key={String(course.id) + branch.title} view={view} {...branch} onSelect={focusCourse} />)}
            </div> : <p className="graph-empty">Esta actividad no comparte recursos con otras del horario.</p>}
        </div>
    </>;
}

function GroupMatrix({ view, groupId }) {
    const relations = useMemo(() => courseRelations(view, groupId), [view, groupId]);
    return relations.ids.length ? <Matrix view={view} relations={relations} />
        : <p className="visual-help">El grupo no tiene actividades en el horario.</p>;
}

export default function ScheduleRelations({ view, room, mode }) {
    return mode === 'graph' ? <Graph view={view} room={room} /> : <GroupMatrix view={view} groupId={room.group_id} />;
}
