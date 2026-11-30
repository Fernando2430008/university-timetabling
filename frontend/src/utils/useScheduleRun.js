import { useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_OPTIONS } from '../../../backend/genetic.mjs';
import { ACADEMIC_TERMS, REFERENCE_TERMS, personalInstance, referenceInstance } from './instances.js';
import referenceResult from './iti2018-result.json';
import { onPersonalDataChange, storage } from './storage.js';

export function useScheduleRun() {
    const [settings, setSettings] = useState(() => {
        let saved;
        try { saved = JSON.parse(localStorage.getItem('iti-period-selection')); } catch { saved = null; }
        function restore(mode, fallback) {
            const stored = saved?.[mode];
            if (Array.isArray(stored) && stored.length === 0) return [];
            const selected = Array.isArray(stored) ? ACADEMIC_TERMS.filter(term => stored.includes(term)) : [];
            return selected.length ? selected : [fallback];
        }
        return {
            mode: saved?.mode === 'personal' ? 'personal' : 'reference',
            edition: saved?.edition === 'generated' ? 'generated' : 'original',
            reference: restore('reference', 2),
            personal: restore('personal', 1),
        };
    });
    const { mode, edition } = settings;
    const terms = settings[mode];
    const scope = mode + ':' + terms.join(',');
    useEffect(() => {
        try { localStorage.setItem('iti-period-selection', JSON.stringify(settings)); } catch { /* Storage is optional. */ }
    }, [settings]);
    const [options, setOptions] = useState(DEFAULT_OPTIONS);
    const [pending, setPending] = useState(false);
    const [progress, setProgress] = useState([]);
    const [attempt, setAttempt] = useState(null);
    const [runs, setRuns] = useState({});
    const missingTerms = mode === 'reference' ? terms.filter(term => !REFERENCE_TERMS.includes(term)) : [];
    const canGenerate = missingTerms.length < terms.length;
    const fullReference = useMemo(() => mode === 'reference' && REFERENCE_TERMS.every(term => terms.includes(term))
        ? { input: referenceInstance(terms), result: referenceResult } : null, [mode, terms]);
    const workerRef = useRef(null);
    useEffect(() => () => workerRef.current?.terminate(), []);
    useEffect(() => onPersonalDataChange(() => {
        setRuns(previous => Object.fromEntries(Object.entries(previous).filter(([key]) => !key.startsWith('personal:'))));
        if (mode === 'personal') {
            if (workerRef.current) finish(workerRef.current);
            setAttempt(null);
            setProgress([]);
        }
    }), [mode]);

    function finish(worker) {
        worker.terminate();
        workerRef.current = null;
        setPending(false);
    }

    function cancel() {
        if (!workerRef.current) return;
        finish(workerRef.current);
        setProgress([]);
        setAttempt({ error: 'Se canceló la búsqueda.' });
    }

    function selectMode(value, selectedTerms) {
        setSettings(previous => ({ ...previous, mode: value, [value]: selectedTerms ?? previous[value] }));
        setAttempt(null);
        setProgress([]);
    }

    function selectTerms(selected) {
        setSettings(previous => ({ ...previous, [mode]: selected }));
        setAttempt(null);
        setProgress([]);
    }

    function selectEdition(value) {
        setSettings(previous => ({ ...previous, edition: value }));
        if (value === 'generated' && !runs[scope] && !fullReference && canGenerate) run();
    }

    function run() {
        if (workerRef.current || !canGenerate) return;
        if (mode === 'reference') setSettings(previous => ({ ...previous, edition: 'generated' }));
        setAttempt(null);
        setProgress([]);
        try {
            const input = mode === 'reference' ? referenceInstance(terms) : personalInstance(
                storage.getStudents(), storage.getTeachers(), storage.getCourses(), storage.getConstraints(), terms,
            );
            if (!input.rooms.length || !input.courses.length) {
                throw new Error('Registra estudiantes y materias de su cuatrimestre en Datos.');
            }
            const parameters = Object.fromEntries(Object.entries(options).map(([key, value]) => [key, Number(value)]));
            const worker = new Worker(new URL('./genetic-worker.js', import.meta.url), { type: 'module' });
            workerRef.current = worker;
            setPending(true);
            const entries = [];
            worker.onmessage = ({ data }) => {
                if (workerRef.current !== worker) return;
                if (data.type === 'progress') {
                    entries.push(data.entry);
                    if (data.entry.generation % 4 === 0) setProgress([...entries]);
                    return;
                }
                finish(worker);
                const result = data.result;
                if (result.status === 'solved') setRuns(previous => ({ ...previous, [scope]: { input, result } }));
                else setAttempt(result);
            };
            worker.onerror = () => {
                if (workerRef.current !== worker) return;
                finish(worker);
                setAttempt({ error: 'El navegador interrumpió la búsqueda. Vuelve a ejecutarla.' });
            };
            const initialSchedule = mode === 'reference' && !fullReference
                ? referenceResult.schedule.filter(entry => terms.includes(Math.floor(entry.room_id / 100)))
                : [];
            worker.postMessage({ ...input, options: parameters, initialSchedule });
        } catch (error) {
            if (workerRef.current) finish(workerRef.current);
            setAttempt({ error: error.message });
        }
    }

    const active = runs[scope] ?? fullReference;
    const history = pending ? progress : attempt?.history ?? active?.result.history ?? [];
    return { active, attempt, history, mode, edition, terms, missingTerms, canGenerate, scope, options, pending, cancel, run, selectMode, selectTerms, selectEdition, setOptions };
}
