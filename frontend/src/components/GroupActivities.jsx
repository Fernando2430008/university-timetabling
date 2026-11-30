import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { nameGroup, referenceInstance, referenceTeachers } from '../utils/instances';
import { groupTutor } from '../utils/groupActivities';
import { MAX_GROUPS, personalGroupCount } from '../utils/teachingAssignments';
import { storage } from '../utils/storage';

export default function GroupActivities({ run }) {
    const { hash } = useLocation();
    const { mode, terms, groupCounts, activities, setGroupActivity, pending } = run;
    const reference = mode === 'reference';
    const referenceData = reference ? referenceInstance(terms, groupCounts) : null;
    const students = reference ? {} : storage.getStudents();
    const rooms = reference ? referenceData.rooms.toSorted((a, b) => a.id - b.id) : terms.flatMap(term => {
        const count = Math.min(MAX_GROUPS, personalGroupCount(students[term], groupCounts[term]));
        return Array.from({ length: count }, (_, index) => {
            const id = term * 100 + index + 1;
            return { id, name: nameGroup(id) };
        });
    });
    const [selected, setSelected] = useState(null);
    const room = rooms.find(room => room.id === selected) ?? rooms[0];
    if (!room) return null;
    const teachers = reference ? referenceTeachers() : storage.getTeachers();
    const tutor = groupTutor(room.id, activities, reference);
    const disabled = pending || !teachers.length;
    return <details className="panel text-panel group-activities" id="actividades" open={hash === '#actividades' || undefined}>
        <summary>Tutoría por grupo</summary>
        <div className="activity-fields">
            <label className="field-inline">Grupo para configurar
                <select value={room.id} onChange={event => setSelected(Number(event.target.value))}>
                    {rooms.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
                </select>
            </label>
            <label className="field-inline">Tutor del grupo
                <select value={tutor ?? ''} disabled={disabled} onChange={event =>
                    setGroupActivity(room.id, 'tutorId', event.target.value ? Number(event.target.value) : null)}>
                    <option value="">Sin tutoría</option>
                    {tutor != null && !teachers.some(teacher => teacher.id === tutor) &&
                        <option value={tutor} disabled>Profesor por actualizar</option>}
                    {teachers.map(teacher => <option key={teacher.id} value={teacher.id}>{teacher.name}</option>)}
                </select>
            </label>
        </div>
        <p>Al asignar un profesor, el generador programa una sesión semanal de Tutoría según su disponibilidad.</p>
    </details>;
}
