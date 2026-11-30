import { useMemo, useState } from 'react';
import { courseRelations, describeSession } from '../utils/scheduleView';

const types = {
    group: 'Grupo o aula',
    teacher: 'Docente',
    both: 'Docente y grupo o aula',
    conflict: 'Traslape en el horario',
};

const short = (value, max = 29) => value.length > max ? value.slice(0, max - 1) + '…' : value;

function Legend() {
    return <div className="schedule-legend">
        {Object.entries(types).map(([type, label]) => <span key={type}><i className={`swatch edge-${type}`} /> {label}</span>)}
    </div>;
}

function Matrix({ view, relations }) {
    const { ids, edges } = relations;
    return <>
        <p className="visual-help">La matriz incluye las materias del grupo y las de otros grupos con un docente en común.</p>
        <div className="table-scroll matrix-scroll" tabIndex={0} role="region" aria-label="Matriz de adyacencia">
            <table className="relation-matrix">
                <thead><tr><th scope="col">Materia</th>{ids.map((id, i) =>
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

function Graph({ view, relations, room }) {
    const [selected, setSelected] = useState(relations.focus[0]?.id);
    const { ids, edges } = relations;
    if (!selected) return <p className="visual-help">El grupo no tiene materias asignadas.</p>;
    const course = view.courses.get(selected);
    const teacher = view.teachers.get(course.teacher_id);
    const neighbors = [...edges.get(selected).entries()];
    const left = neighbors.filter(([id]) => view.courses.get(id).group_id === course.group_id);
    const right = neighbors.filter(([id]) => view.courses.get(id).group_id !== course.group_id);
    const height = Math.max(238, 74 * Math.max(left.length, right.length) + 30);
    const middleY = height / 2;
    const plotted = [left, right].flatMap((items, side) => items.map(([id, type], index) => ({
        id, type, x: side === 0 ? 130 : 770, y: middleY + (index - (items.length - 1) / 2) * 74,
    })));
    const plotNode = (id, x, y, selectedNode) => {
        const node = view.courses.get(id);
        const group = view.rooms.get(node.group_id)?.name;
        return <g key={id} className={`graph-node ${selectedNode ? 'active' : ''}`} transform={`translate(${x} ${y})`}
            role="button" tabIndex={0} aria-pressed={selectedNode}
            aria-label={`${node.name}, ${group}`}
            onClick={() => setSelected(id)} onKeyDown={event => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    setSelected(id);
                }
            }}>
            <title>{node.name} · {group}</title>
            <rect x={-111} y={-27} width={222} height={54} rx={9} />
            <text y={-3} textAnchor="middle" className="graph-title">{short(node.name)}</text>
            <text y={15} textAnchor="middle" className="graph-meta">{group} · {view.byCourse.get(id).length} sesiones</text>
        </g>;
    };
    return <>
        <div className="graph-intro">
            <p>Selecciona una materia para ver sus sesiones y las materias con las que comparte recursos.</p>
            <label className="field-inline">Materia
                <select aria-label="Materia" className="course-select" value={selected} onChange={event => setSelected(Number(event.target.value))}>
                    {ids.map(id => {
                        const item = view.courses.get(id);
                        return <option key={id} value={id}>{item.name}{item.group_id !== room.id ? ` · ${view.rooms.get(item.group_id)?.name}` : ''}</option>;
                    })}
                </select>
            </label>
        </div>
        <div className="table-scroll graph-scroll" tabIndex={0} role="region" aria-label="Grafo de relaciones entre materias">
            <svg viewBox={`0 0 900 ${height}`} aria-label="Cada nodo es una materia. Las líneas indican recursos en común.">
                {plotted.map(({ id, type, x, y }) => <path key={id} className={`graph-edge edge-${type}`}
                    d={`M${x} ${y} C${(x + 450) / 2} ${y}, ${(x + 450) / 2} ${middleY}, 450 ${middleY}`} />)}
                {plotted.map(({ id, x, y }) => plotNode(id, x, y, false))}
                {plotNode(selected, 450, middleY, true)}
            </svg>
        </div>
        <Legend />
        <div className="graph-details">
            <div><h3>{course.name}</h3><p>{course.teacherLabel || teacher?.name || 'Docente sin indicar en Excel'}</p></div>
            <ul>{[...view.byCourse.get(selected)].sort((a, b) => a.slot - b.slot)
                .map(session => <li key={session.slot}>{describeSession(session)}</li>)}</ul>
        </div>
    </>;
}

export default function ScheduleRelations({ view, room, mode }) {
    const relations = useMemo(() => courseRelations(view, room.group_id), [view, room.group_id]);
    return mode === 'graph'
        ? <Graph view={view} relations={relations} room={room} />
        : <Matrix view={view} relations={relations} />;
}
