import { useMemo, useState } from 'react';
import { allCourseRelations } from '../utils/scheduleView';
import ScheduleGraph from './ScheduleGraph';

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

function Matrix({ view, room }) {
    const [scope, setScope] = useState('group');
    const [hovered, setHovered] = useState(null);
    const [pinned, setPinned] = useState(null);

    const graph = useMemo(
        () => allCourseRelations(view, scope === 'group' ? room.group_id : null),
        [view, scope, room.group_id]
    );
    const { ids, edges, metrics } = graph;
    const activeCell = hovered ?? pinned;

    if (!ids.length) {
        return <p className="visual-help">El grupo no tiene actividades en el horario.</p>;
    }

    const activeDetail = activeCell ? (() => {
        const first = view.courses.get(activeCell.rowId);
        const second = view.courses.get(activeCell.colId);
        const type = edges.get(activeCell.rowId)?.get(activeCell.colId);
        const rel = type ? types[type] : activeCell.rowId === activeCell.colId ? 'Misma materia' : 'Sin relación directa';
        return `${first?.name} (${view.rooms.get(first?.group_id)?.name}) ↔ ${second?.name} (${view.rooms.get(second?.group_id)?.name}): ${rel}`;
    })() : 'Pasa el cursor o haz clic en una celda para inspeccionar la relación exacta entre dos materias.';

    return (
        <>
            <div className="matrix-controls-bar">
                <p className="visual-help">
                    Matriz simétrica de adyacencia <math>M[i][j]</math>: indica qué pares de materias comparten grupo, docente o presentan traslape.
                </p>
                <div className="segmented" role="group" aria-label="Alcance de la matriz">
                    <button type="button" aria-pressed={scope === 'group'} onClick={() => { setScope('group'); setPinned(null); }}>
                        Grupo {room.name}
                    </button>
                    <button type="button" aria-pressed={scope === 'all'} onClick={() => { setScope('all'); setPinned(null); }}>
                        Todos los grupos ({metrics.vertices})
                    </button>
                </div>
            </div>

            <div className="graph-metrics-bar matrix-metrics-bar">
                <div><span>Nodos |V|</span><strong>{metrics.vertices}</strong></div>
                <div><span>Aristas |E|</span><strong>{metrics.edges}</strong></div>
                <div><span>Por grupo</span><strong>{metrics.groupEdges}</strong></div>
                <div><span>Por docente</span><strong>{metrics.teacherEdges}</strong></div>
                <div><span>Densidad</span><strong>{metrics.density}%</strong></div>
                <div className={metrics.conflicts > 0 ? 'metric-bad' : 'metric-good'}>
                    <span>Traslapes</span><strong>{metrics.conflicts}</strong>
                </div>
            </div>

            <div className="matrix-inspector-banner" aria-live="polite">{activeDetail}</div>

            <div className="table-scroll matrix-scroll" tabIndex={0} role="region" aria-label="Matriz de adyacencia">
                <table className="relation-matrix">
                    <thead>
                        <tr>
                            <th scope="col">Actividad</th>
                            {ids.map((id, i) => (
                                <th
                                    scope="col"
                                    key={id}
                                    title={view.courses.get(id).name}
                                    className={activeCell?.colId === id ? 'matrix-axis-active' : undefined}
                                >
                                    <abbr title={view.courses.get(id).name}>{i + 1}</abbr>
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {ids.map((id, i) => {
                            const course = view.courses.get(id);
                            const rowActive = activeCell?.rowId === id;
                            return (
                                <tr key={id} className={rowActive ? 'matrix-row-active' : undefined}>
                                    <th scope="row" className={rowActive ? 'matrix-axis-active' : undefined}>
                                        <span className="matrix-key">{i + 1}</span> {course.name}
                                        <small>{view.rooms.get(course.group_id)?.name}</small>
                                    </th>
                                    {ids.map(other => {
                                        const type = edges.get(id).get(other);
                                        const description = type ? types[type] : other === id ? 'Misma materia' : 'Sin relación';
                                        const colActive = activeCell?.colId === other;
                                        const isCellActive = rowActive && colActive;
                                        return (
                                            <td
                                                key={other}
                                                title={description}
                                                aria-label={description}
                                                className={`${colActive ? 'matrix-col-active' : ''} ${isCellActive ? 'matrix-cell-focused' : ''}`.trim() || undefined}
                                                onMouseEnter={() => setHovered({ rowId: id, colId: other })}
                                                onMouseLeave={() => setHovered(null)}
                                                onClick={() => setPinned({ rowId: id, colId: other })}
                                            >
                                                <span className={`matrix-cell edge-${type ?? (other === id ? 'self' : 'none')}`} />
                                            </td>
                                        );
                                    })}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
            <Legend />
        </>
    );
}

export default function ScheduleRelations({ view, room, mode }) {
    return mode === 'graph' ? <ScheduleGraph view={view} room={room} /> : <Matrix view={view} room={room} />;
}
