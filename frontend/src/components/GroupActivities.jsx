import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { nameGroup, referenceInstance } from '../utils/instances';
import { INITIAL_COURSES } from '../utils/initialData';
import { NEW_AVAILABILITY_SLOTS } from '../utils/newAvailability';
import { availabilityFromSlots, isTutoring, isEnglish, slotsFromAvailability } from '../utils/groupActivities';
import { MAX_GROUPS } from '../utils/teachingAssignments';
import { storage } from '../utils/storage';
import AvailabilityGrid from './AvailabilityGrid';

export default function GroupActivities({ run, initialGroup }) {
    const { hash } = useLocation();
    const { mode, terms, groupCounts, activities, setGroupActivity, pending } = run;
    const reference = mode === 'reference';
    const nueva = mode === 'nueva';
    const referenceData = reference ? referenceInstance(terms, groupCounts) : null;
    const rooms = reference ? referenceData.rooms.toSorted((a, b) => a.id - b.id) : terms.flatMap(term => {
        const count = Math.min(MAX_GROUPS, groupCounts[term] ?? 1);
        return Array.from({ length: count }, (_, index) => {
            const id = term * 100 + index + 1;
            return { id, name: nameGroup(id) };
        });
    });
    const [selected, setSelected] = useState(initialGroup);
    const room = rooms.find(room => room.id === selected) ?? rooms[0];
    if (!room) return null;
    const config = activities[room.id] ?? {};
    const sourceEnglish = reference ? referenceData.fixed.filter(block => block.room_id === room.id && isEnglish(block.name)) : [];
    const hasEnglish = reference ? sourceEnglish.length > 0 : (nueva ? INITIAL_COURSES : storage.getCourses()).some(course =>
        Number(course.cuatrimestre) === Math.floor(room.id / 100) && isEnglish(course.name));
    const includeEnglish = hasEnglish && config.englishEnabled !== false;
    const englishSlots = config.englishSlots ?? sourceEnglish.map(block => block.start_slot);
    const allowedSlots = reference
        ? room.available_slots.filter(slot => !referenceData.fixed.some(block =>
            block.room_id === room.id && block.start_slot === slot && !isEnglish(block.name) && !isTutoring(block.name)))
        : nueva ? NEW_AVAILABILITY_SLOTS : undefined;
    return <details className="panel text-panel group-activities" id="actividades" open={hash === '#actividades' || undefined}>
        <summary>Inglés y tutoría por grupo</summary>
        <div className="activity-fields">
            <label className="field-inline">Grupo para configurar
                <select value={room.id} onChange={event => setSelected(Number(event.target.value))}>
                    {rooms.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
                </select>
            </label>
        </div>
        <p>Cada grupo recibe una tutoría semanal automática sin docente asignado.</p>
        <div className="activity-english">
            {hasEnglish ? <>
                <label className="activity-checkbox">
                    <input type="checkbox" checked={includeEnglish} disabled={pending}
                        onChange={event => setGroupActivity(room.id, 'englishEnabled', event.target.checked ? undefined : false)} />
                    Incluir Inglés
                </label>
                {includeEnglish && <details className="activity-grid" key={room.id}>
                    <summary>Disponibilidad de Inglés</summary>
                    {!reference && config.englishSlots === undefined ? <>
                        <p>Se usa la disponibilidad del docente asignado a la materia.</p>
                        <button className="action secondary" disabled={pending}
                            onClick={() => setGroupActivity(room.id, 'englishSlots', [])}>Elegir franjas para este grupo</button>
                    </> : <>
                        <AvailabilityGrid availability={availabilityFromSlots(englishSlots)} allowedSlots={allowedSlots} disabled={pending}
                            title={reference ? 'Franjas reservadas de Inglés' : 'Franjas permitidas de Inglés'}
                            hint={reference ? 'Cada franja seleccionada se reserva en el horario del grupo.' :
                                'El generador elige entre las franjas seleccionadas que también estén disponibles para el docente.'}
                            onChange={availability => setGroupActivity(room.id, 'englishSlots', slotsFromAvailability(availability))} />
                        <div className="activity-availability-status">
                            <span aria-live="polite">{englishSlots.length} franjas seleccionadas</span>
                            {config.englishSlots !== undefined && <button className="action secondary" disabled={pending}
                                onClick={() => setGroupActivity(room.id, 'englishSlots', undefined)}>
                                {reference ? 'Restaurar franjas del Excel' : 'Usar disponibilidad del docente'}
                            </button>}
                        </div>
                    </>}
                </details>}
            </> : <p>{reference ? 'El Excel no registra Inglés para este grupo.' : 'Para incluir Inglés, registra la asignatura en Materias.'}</p>}
        </div>
    </details>;
}
