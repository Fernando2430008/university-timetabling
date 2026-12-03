import { useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_OPTIONS } from '../../../backend/genetic.mjs';
import { auditSchedule, prepareTimetable } from '../../../backend/timetable.mjs';
import { placeTutorials } from '../../../backend/tutoring.mjs';
import { ACADEMIC_TERMS, REFERENCE_GROUP_COUNTS, REFERENCE_TERMS, referenceInstance } from './instances.js';
import { buildScheduleInput } from './scheduleInput.js';
import { withGroupActivities } from './groupActivities.js';
import { MAX_GROUPS } from './teachingAssignments.js';
import referenceResult from './iti2018-result.json';
import { onPersonalDataChange } from './storage.js';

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
        function restoreEnglish(mode) {
            return Object.fromEntries(Object.entries(saved?.activities?.[mode] ?? {}).flatMap(([id, entry]) => {
                const english = Object.entries(entry ?? {}).filter(([key]) => key === 'englishEnabled' || key === 'englishSlots');
                return english.length ? [[id, Object.fromEntries(english)]] : [];
            }));
        }
        return {
            mode: ['reference', 'nueva', 'personal'].includes(saved?.mode) ? saved.mode : 'reference',
            edition: saved?.edition === 'generated' ? 'generated' : 'original',
            reference: restore('reference', 2),
            nueva: restore('nueva', 1),
            personal: restore('personal', 1),
            groupCounts: Object.fromEntries(['reference', 'nueva', 'personal'].map(mode => [mode,
                Object.fromEntries(ACADEMIC_TERMS.flatMap(term => {
                    const count = saved?.groupCounts?.[mode]?.[term];
                    const max = mode === 'reference' ? REFERENCE_GROUP_COUNTS[term] : MAX_GROUPS;
                    return Number.isInteger(count) && count >= 1 && count <= max ? [[term, count]] : [];
                })),
            ])),
            activities: {
                reference: restoreEnglish('reference'),
                nueva: restoreEnglish('nueva'),
                personal: restoreEnglish('personal'),
            },
        };
    });
    const { mode, edition } = settings;
    const terms = settings[mode];
    const groupCounts = settings.groupCounts[mode];
    const activities = settings.activities[mode];
    const activeActivities = Object.fromEntries(Object.entries(activities).filter(([id]) => {
        const term = Math.floor(Number(id) / 100);
        const max = groupCounts[term] ?? (mode === 'reference' ? REFERENCE_GROUP_COUNTS[term] : MAX_GROUPS);
        return terms.includes(term) && Number(id) % 100 <= max;
    }));
    const activityKey = JSON.stringify(activeActivities);
    const dataScope = mode + ':' + terms.map(term => `${term}/${groupCounts[term] ?? ''}`).join(',');
    const scope = dataScope + ':' + activityKey;
    useEffect(() => {
        try { localStorage.setItem('iti-period-selection', JSON.stringify(settings)); } catch { /* Storage is optional. */ }
    }, [settings]);
    const [options, setOptions] = useState(DEFAULT_OPTIONS);
    const [pending, setPending] = useState(false);
    const [progress, setProgress] = useState([]);
    const [attempt, setAttempt] = useState(null);
    const [runs, setRuns] = useState({});
    const [dataRevision, setDataRevision] = useState(0);
    const missingTerms = mode === 'reference' ? terms.filter(term => !REFERENCE_TERMS.includes(term)) : [];
    const canGenerate = missingTerms.length < terms.length;
    const fullReference = useMemo(() => {
        if (mode !== 'reference' || activityKey !== '{}' || !REFERENCE_TERMS.every(term =>
            terms.includes(term) && (groupCounts[term] ?? REFERENCE_GROUP_COUNTS[term]) === REFERENCE_GROUP_COUNTS[term])) return null;
        const input = withGroupActivities(referenceInstance(terms, groupCounts), {}, true);
        const model = prepareTimetable(input);
        const regularSchedule = referenceResult.schedule.filter(entry => model.courses.get(entry.course_id)?.tutoring !== true);
        const { schedule, pendingTutorials } = placeTutorials(model, regularSchedule);
        return { input, result: { ...referenceResult, schedule, pendingTutorials, audit: auditSchedule(model, schedule) } };
    }, [mode, terms, groupCounts, activityKey]);
    const workerRef = useRef(null);
    useEffect(() => () => workerRef.current?.terminate(), []);
    useEffect(() => onPersonalDataChange(() => {
        setRuns(previous => Object.fromEntries(Object.entries(previous).filter(([key]) => !key.startsWith('personal:'))));
        if (mode === 'personal') {
            setDataRevision(revision => revision + 1);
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
        setSettings(previous => {
            const selected = new Set(previous[mode]);
            if (count === 0) {
                selected.delete(term);
                return { ...previous, [mode]: ACADEMIC_TERMS.filter(item => selected.has(item)) };
            }
            selected.add(term);
            return {
                ...previous,
                [mode]: ACADEMIC_TERMS.filter(item => selected.has(item)),
                groupCounts: { ...previous.groupCounts, [mode]: { ...previous.groupCounts[mode], [term]: count } },
            };
        });
        setAttempt(null);
        setProgress([]);
    }

    function setGroupActivity(group, name, value) {
        setSettings(previous => {
            const groups = previous.activities[mode];
            const current = { ...groups[group] };
            if (value === undefined) delete current[name];
            else current[name] = value;
            const changed = { ...groups };
            if (Object.keys(current).length) changed[group] = current;
            else delete changed[group];
            return { ...previous, activities: { ...previous.activities, [mode]: changed } };
        });
        setAttempt(null);
        setProgress([]);
    }

    function selectEdition(value) {
        setSettings(previous => ({ ...previous, edition: value }));
        if (value === 'original') setAttempt(null);
        if (value === 'generated' && !runs[scope] && !fullReference && canGenerate) run();
    }

    function run() {
        if (workerRef.current || !canGenerate) return;
        if (mode === 'reference') setSettings(previous => ({ ...previous, edition: 'generated' }));
        setAttempt(null);
        setProgress([]);
        try {
            const input = buildScheduleInput(mode, terms, groupCounts, activities);
            if (!input.rooms.length || !input.courses.length) {
                throw new Error('Registra las materias de los cuatrimestres activos en Datos.');
            }
            const parameters = Object.fromEntries(Object.entries(options).map(([key, value]) => [key, Number(value)]));
            const worker = new Worker(new URL('./genetic-worker.js', import.meta.url), { type: 'module' });
            workerRef.current = worker;
            setPending(true);
            const entries = [];
            let lastFlush = 0;
            worker.onmessage = ({ data }) => {
                if (workerRef.current !== worker) return;
                if (data.type === 'progress') {
                    entries.push(data.entry);
                    const now = performance.now();
                    if (now - lastFlush >= 100 || data.entry.generation === parameters.generations) {
                        lastFlush = now;
                        setProgress([...entries]);
                    }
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
            const selectedCourses = new Set(input.courses.map(course => course.id));
            const initialSchedule = mode === 'reference'
                ? referenceResult.schedule.filter(entry => selectedRooms.has(entry.room_id) && selectedCourses.has(entry.course_id))
                : [];
            worker.postMessage({ ...input, options: parameters, initialSchedule });
        } catch (error) {
            if (workerRef.current) finish(workerRef.current);
            setAttempt({ error: error.message });
        }
    }

    const active = runs[scope] ?? fullReference;
    const history = pending ? progress : attempt?.history ?? active?.result.history ?? [];
    return { active, attempt, history, mode, edition, terms, groupCounts, activities, missingTerms, canGenerate, scope, dataScope, dataRevision, options, pending,
        cancel, run, selectMode, selectTerms, setGroupCount, setGroupActivity, selectEdition, setOptions };
}
