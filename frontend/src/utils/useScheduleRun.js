import { useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_OPTIONS } from '../../../backend/genetic.mjs';
import { ACADEMIC_TERMS, REFERENCE_GROUP_COUNTS, REFERENCE_TERMS, personalInstance, referenceInstance } from './instances.js';
import { MAX_GROUPS } from './teachingAssignments.js';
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
            groupCounts: Object.fromEntries(['reference', 'personal'].map(mode => [mode,
                Object.fromEntries(ACADEMIC_TERMS.flatMap(term => {
                    const count = saved?.groupCounts?.[mode]?.[term];
                    const max = mode === 'reference' ? REFERENCE_GROUP_COUNTS[term] : MAX_GROUPS;
                    return Number.isInteger(count) && count >= 1 && count <= max ? [[term, count]] : [];
                })),
            ])),
        };
    });
    const { mode, edition } = settings;
    const terms = settings[mode];
    const groupCounts = settings.groupCounts[mode];
    const scope = mode + ':' + terms.map(term => `${term}/${groupCounts[term] ?? ''}`).join(',');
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
    const fullReference = useMemo(() => mode === 'reference' && REFERENCE_TERMS.every(term =>
        terms.includes(term) && (groupCounts[term] ?? REFERENCE_GROUP_COUNTS[term]) === REFERENCE_GROUP_COUNTS[term])
        ? { input: referenceInstance(terms, groupCounts), result: referenceResult } : null, [mode, terms, groupCounts]);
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

    function setGroupCount(term, count) {
        setSettings(previous => ({
            ...previous,
            groupCounts: { ...previous.groupCounts, [mode]: { ...previous.groupCounts[mode], [term]: count } },
        }));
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
            const input = mode === 'reference' ? referenceInstance(terms, groupCounts) : personalInstance(
                storage.getStudents(), storage.getTeachers(), storage.getCourses(), storage.getConstraints(), terms, groupCounts,
            );
            if (!input.rooms.length || !input.courses.length) {
                throw new Error('Registra las materias de los cuatrimestres activos en Datos.');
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
            const selectedRooms = new Set(input.rooms.map(room => room.id));
            const initialSchedule = mode === 'reference' && !fullReference
                ? referenceResult.schedule.filter(entry => selectedRooms.has(entry.room_id))
                : [];
            worker.postMessage({ ...input, options: parameters, initialSchedule });
        } catch (error) {
            if (workerRef.current) finish(workerRef.current);
            setAttempt({ error: error.message });
        }
    }

    const active = runs[scope] ?? fullReference;
    const history = pending ? progress : attempt?.history ?? active?.result.history ?? [];
    return { active, attempt, history, mode, edition, terms, groupCounts, missingTerms, canGenerate, scope, options, pending,
        cancel, run, selectMode, selectTerms, setGroupCount, selectEdition, setOptions };
}
