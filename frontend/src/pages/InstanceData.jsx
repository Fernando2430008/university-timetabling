import { FileSpreadsheet } from 'lucide-react';
import { DAYS, HOURS, TIME_SLOTS } from '../../../backend/calendar.mjs';
import AvailabilityGrid from '../components/AvailabilityGrid';
import GroupActivities from '../components/GroupActivities';
import { referenceInstance, SOURCE_NOTES } from '../utils/instances';
import Data from './Data';

function getAvailability(teacher) {
    if (teacher.availability) return teacher.availability;
    return Object.fromEntries(DAYS.map((day, index) => [
        day, Object.fromEntries(teacher.available_slots.filter(slot => Math.floor(slot / HOURS) === index)
            .map(slot => [TIME_SLOTS[slot % HOURS], true])),
    ]));
}

export default function InstanceData({ run }) {
    const { mode, terms, groupCounts } = run;
    if (mode === 'personal') return <>
        <GroupActivities run={run} />
        <div className="personal-data"><Data terms={terms} groupCounts={groupCounts} /></div>
    </>;
    const reference = referenceInstance(terms, groupCounts);
    const { teachers } = reference;
    const rooms = new Map(reference.rooms.map(room => [room.id, room.name]));
    return <>
        <div className="page-heading"><div><h1>Datos del caso ITI</h1><p>Cargas semanales, turnos y disponibilidad docente</p></div></div>
        <GroupActivities run={run} />
        <section className="panel text-panel"><h2>Grupos activos</h2>
            {reference.rooms.length ? <div className="table-scroll"><table className="audit-table">
                <thead><tr><th>Grupo</th><th>Turno</th><th>Sesiones de materias</th><th>Reservas del Excel</th></tr></thead>
                <tbody>{reference.rooms.map(room => <tr key={room.id}><th>{room.name}</th><td>{room.shift}</td>
                    <td>{reference.courses.filter(c => c.group_id === room.id).reduce((sum, c) => sum + c.weekly_sessions, 0)}</td>
                    <td>{reference.fixed.filter(c => c.room_id === room.id).length}</td></tr>)}</tbody>
            </table></div> : <p>Los cuatrimestres activos no tienen grupos registrados en el Excel.</p>}
        </section>
        <section className="panel text-panel">
            <h2><FileSpreadsheet size={20} /> Fuentes y criterios</h2>
            <ul className="text-list">{SOURCE_NOTES.map(note => <li key={note}>{note}</li>)}</ul>
        </section>
        {teachers.length > 0 && <section className="panel text-panel">
            <h2>Disponibilidad docente</h2>
            <p>Consulta las materias por grupo y las franjas de cada profesor.</p>
            <div className="teacher-list">{teachers.map(teacher => {
                const assignments = [...reference.courses, ...reference.fixed]
                    .filter(course => course.teacher_id === teacher.id);
                const labels = new Set(assignments.map(course => `${course.name} · ${rooms.get(course.group_id ?? course.room_id)}`));
                return <details key={teacher.id}>
                    <summary>{teacher.name}<span>{teacher.source}</span></summary>
                    <ul className="text-list">{[...labels].map(label => <li key={label}>{label}</li>)}</ul>
                    <AvailabilityGrid availability={getAvailability(teacher)} readOnly />
                </details>;
            })}</div>
        </section>}
    </>;
}
