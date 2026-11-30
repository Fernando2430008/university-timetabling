import { useRef } from 'react';
import { ChevronDown, Layers3, Minus, Plus, X } from 'lucide-react';
import { ACADEMIC_TERMS, REFERENCE_GROUP_COUNTS, REFERENCE_TERMS } from '../utils/instances';
import { MAX_GROUPS, personalGroupCount } from '../utils/teachingAssignments';
import { storage } from '../utils/storage';

export default function TermPicker({ run }) {
    const dialog = useRef(null);
    function toggle(term) {
        run.selectTerms(ACADEMIC_TERMS.filter(item => item === term ? !run.terms.includes(item) : run.terms.includes(item)));
    }
    const selection = run.terms.length > 3 ? run.terms.length + ' activos' : run.terms.map(term => term + '°').join(', ');
    const reference = run.mode === 'reference';
    const students = reference ? {} : storage.getStudents();
    return <>
        <button className="term-trigger action secondary" disabled={run.pending} onClick={() => dialog.current.showModal()} aria-haspopup="dialog">
            <Layers3 size={17} /><span>Cuatrimestres {selection && <b>{selection}</b>}</span><ChevronDown size={15} />
        </button>
        <dialog className="term-dialog" ref={dialog} aria-labelledby="term-title">
            <div className="dialog-heading"><h2 id="term-title">Cuatrimestres activos</h2>
                <button type="button" className="icon-button" aria-label="Cerrar" onClick={() => dialog.current.close()}><X size={20} /></button>
            </div>
            <div className="term-grid" role="group" aria-label="Elige los cuatrimestres">
                {ACADEMIC_TERMS.map(term => {
                    const active = run.terms.includes(term);
                    const max = reference ? REFERENCE_GROUP_COUNTS[term] ?? 0 : MAX_GROUPS;
                    const defaultCount = reference ? max : Math.min(max, personalGroupCount(students[term]));
                    const count = active ? run.groupCounts[term] ?? defaultCount : 0;
                    return <div className="term-tile" data-active={active} key={term}>
                        <button type="button" className="term-toggle" aria-label={`Cuatrimestre ${term}`} aria-pressed={active}
                            onClick={() => toggle(term)}>{term}°</button>
                        <div className="term-stepper" role="group" aria-label={`Grupos de ${term}°`}>
                            <button type="button" aria-label={`Quitar un grupo de ${term}°`} disabled={count === 0}
                                onClick={() => run.setGroupCount(term, count - 1)}><Minus size={16} aria-hidden="true" /></button>
                            <output aria-label={max ? `Cantidad de grupos de ${term}°` : `Sin grupos de ${term}° en el Excel`}>
                                {max ? count : '—'}
                            </output>
                            <button type="button" aria-label={`Agregar un grupo a ${term}°`} disabled={count >= max}
                                onClick={() => run.setGroupCount(term, count + 1)}><Plus size={16} aria-hidden="true" /></button>
                        </div>
                    </div>;
                })}
            </div>
            {reference && <p className="term-coverage">
                El Excel contiene grupos de {REFERENCE_TERMS.map(term => term + '°').join(', ')}.
                Puedes programar los demás en Datos propios.
            </p>}
        </dialog>
    </>;
}
