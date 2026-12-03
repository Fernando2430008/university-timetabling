import { useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { FileSpreadsheet, Clock } from 'lucide-react';
import { DAYS, HOURS, TIME_SLOTS } from '../../../backend/calendar.mjs';
import AvailabilityGrid from '../components/AvailabilityGrid';
import GroupActivities from '../components/GroupActivities';
import WorkloadChart from '../components/WorkloadChart';
import { SOURCE_NOTES } from '../utils/instances';
import { NEW_AVAILABILITY_NOTES, NEW_AVAILABILITY_SLOTS } from '../utils/newAvailability';
import { analyzeWorkload } from '../utils/workloadAnalysis';
import { INITIAL_COURSES } from '../utils/initialData';
import Data from './Data';

function getAvailability(teacher) {
    if (!teacher.available_slots) return teacher.availability;
    return Object.fromEntries(DAYS.map((day, index) => [
        day, Object.fromEntries(teacher.available_slots.filter(slot => Math.floor(slot / HOURS) === index)
            .map(slot => [TIME_SLOTS[slot % HOURS], true])),
    ]));
}

export default function InstanceData({ run }) {
    const { mode, terms, groupCounts, activities, dataRevision } = run;
    const { search } = useLocation();
    const requestedGroup = Number(new URLSearchParams(search).get('grupo'));
    const activityEditor = <GroupActivities key={requestedGroup} run={run} initialGroup={requestedGroup} />;
    // Las ediciones del catálogo se guardan fuera de React.
    const analysis = useMemo(() => analyzeWorkload(mode, terms, groupCounts, activities),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [mode, terms, groupCounts, activities, dataRevision]);
    if (mode === 'personal') {
        return (
            <>
                <div className="page-heading">
                    <div>
                        <h1>Datos propios</h1>
                        <p>El catálogo inicial usa el plan ITI de 2024 y disponibilidades docentes ajustadas a su carga. Puedes editar las franjas en Profesores.</p>
                    </div>
                </div>
                <WorkloadChart analysis={analysis} />
                {activityEditor}
                <div className="personal-data"><Data groupCounts={groupCounts} /></div>
            </>
        );
    }

    if (mode === 'nueva') {
        const scenario = analysis.input ?? { rooms: [], teachers: [] };
        const courseMap = new Map(INITIAL_COURSES.map(c => [c.id, c]));
        return (
            <>
                <div className="page-heading">
                    <div>
                        <h1>Nueva disponibilidad</h1>
                        <p>Clases entre 07:00 y 17:40, con prioridad para entradas y salidas tempranas.</p>
                    </div>
                </div>
                <WorkloadChart analysis={analysis} />
                {activityEditor}
                <section className="panel text-panel">
                    <h2>Grupos activos</h2>
                    {scenario.rooms.length ? (
                        <div className="table-scroll">
                            <table className="audit-table">
                                <thead><tr><th>Grupo</th><th>Ventana horaria</th><th>Materias</th><th>Sesiones semanales</th></tr></thead>
                                <tbody>
                                    {scenario.rooms.map(room => {
                                        const roomCourses = scenario.courses.filter(c => c.group_id === room.id && !c.tutoring);
                                        return (
                                            <tr key={room.id}>
                                                <th>{room.name}</th>
                                                <td>{room.shift}</td>
                                                <td>{roomCourses.length}</td>
                                                <td>{roomCourses.reduce((sum, c) => sum + c.weekly_sessions, 0)}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    ) : !analysis.error && <p>Activa al menos un cuatrimestre en el selector superior.</p>}
                </section>
                <section className="panel text-panel">
                    <h2><Clock size={20} /> Criterios de Nueva disponibilidad</h2>
                    <ul className="text-list">{NEW_AVAILABILITY_NOTES.map(note => <li key={note}>{note}</li>)}</ul>
                </section>
                <section className="panel text-panel">
                    <h2>Disponibilidad docente (07:00–16:45 entrada)</h2>
                    <p>Consulta las materias reales asignadas y las franjas habilitadas de cada profesor.</p>
                    <div className="teacher-list">
                        {scenario.teachers.map(teacher => {
                            const labels = (teacher.assignedCourses ?? [])
                                .map(id => courseMap.get(id))
                                .filter(Boolean)
                                .map(c => `${c.name} (${c.cuatrimestre}° · ${c.weekly_sessions} ses.)`);
                            return (
                                <details key={teacher.id}>
                                    <summary>{teacher.name}<span>{teacher.source}</span></summary>
                                    <ul className="text-list">{labels.map(label => <li key={label}>{label}</li>)}</ul>
                                    <AvailabilityGrid availability={getAvailability(teacher)} allowedSlots={NEW_AVAILABILITY_SLOTS} readOnly />
                                </details>
                            );
                        })}
                    </div>
                </section>
            </>
        );
    }

    const reference = analysis.input ?? { rooms: [], teachers: [] };
    const { teachers } = reference;
    const rooms = new Map(reference.rooms.map(room => [room.id, room.name]));
    return (
        <>
            <div className="page-heading">
                <div><h1>Datos del caso ITI</h1><p>Cargas semanales, turnos, disponibilidad docente y balance de horas</p></div>
            </div>
            <WorkloadChart analysis={analysis} />
            {activityEditor}
            <section className="panel text-panel">
                <h2>Grupos activos</h2>
                {reference.rooms.length ? (
                    <div className="table-scroll">
                        <table className="audit-table">
                            <thead><tr><th>Grupo</th><th>Turno</th><th>Sesiones por programar</th><th>Reservas activas</th></tr></thead>
                            <tbody>
                                {reference.rooms.map(room => (
                                    <tr key={room.id}>
                                        <th>{room.name}</th>
                                        <td>{room.shift}</td>
                                        <td>{reference.courses.filter(c => c.group_id === room.id && !c.tutoring).reduce((sum, c) => sum + c.weekly_sessions, 0)}</td>
                                        <td>{reference.fixed.filter(c => c.room_id === room.id).length}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : !analysis.error && <p>Los cuatrimestres activos no tienen grupos registrados en el Excel.</p>}
            </section>
            <section className="panel text-panel">
                <h2><FileSpreadsheet size={20} /> Fuentes y criterios</h2>
                <ul className="text-list">{SOURCE_NOTES.map(note => <li key={note}>{note}</li>)}</ul>
            </section>
            {teachers.length > 0 && (
                <section className="panel text-panel">
                    <h2>Disponibilidad docente</h2>
                    <p>Consulta las materias por grupo y las franjas de cada profesor.</p>
                    <div className="teacher-list">
                        {teachers.map(teacher => {
                            const assignments = [...reference.courses, ...reference.fixed]
                                .filter(course => course.teacher_id === teacher.id);
                            const labels = new Set(assignments.map(course => `${course.name} · ${rooms.get(course.group_id ?? course.room_id)}`));
                            return (
                                <details key={teacher.id}>
                                    <summary>{teacher.name}<span>{teacher.source}</span></summary>
                                    <ul className="text-list">{[...labels].map(label => <li key={label}>{label}</li>)}</ul>
                                    <AvailabilityGrid availability={getAvailability(teacher)} readOnly />
                                </details>
                            );
                        })}
                    </div>
                </section>
            )}
        </>
    );
}
