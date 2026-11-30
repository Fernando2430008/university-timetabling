import { useRef } from 'react';
import { Check, ChevronDown, Layers3, X } from 'lucide-react';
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
    const configurable = reference ? run.terms.filter(term => REFERENCE_GROUP_COUNTS[term]) : run.terms;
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
                {ACADEMIC_TERMS.map(term => <button type="button" key={term} aria-pressed={run.terms.includes(term)} onClick={() => toggle(term)}>
                    {term}° {run.terms.includes(term) && <Check size={15} aria-hidden="true" />}
                </button>)}
            </div>
            {configurable.length > 0 && <fieldset className="term-group-counts">
                <legend>Grupos por cuatrimestre</legend>
                {configurable.map(term => {
                    const max = reference ? REFERENCE_GROUP_COUNTS[term] : MAX_GROUPS;
                    const count = run.groupCounts[term] ?? (reference ? max : Math.min(max, personalGroupCount(students[term])));
                    return <label key={term}>Grupos de {term}°
                        <input key={count} type="number" min="1" max={max} step="1" defaultValue={count}
                            readOnly={max === 1}
                            onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}
                            onBlur={event => {
                                const input = event.currentTarget;
                                const value = input.valueAsNumber;
                                if (!input.validity.valid || !Number.isInteger(value)) input.value = count;
                                else if (value !== count) run.setGroupCount(term, value);
                            }} />
                    </label>;
                })}
            </fieldset>}
            {reference && <p className="term-coverage">
                El Excel contiene grupos de {REFERENCE_TERMS.map(term => term + '°').join(', ')}.
                Puedes programar los demás en Datos propios.
            </p>}
        </dialog>
    </>;
}
