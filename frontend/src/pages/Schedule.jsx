import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    CalendarDays, ChevronDown, CircleCheck, Download, Network, Table2,
    FileSpreadsheet, Dna, Sun, Moon, Pin, Users, UserCheck, ShieldCheck, Activity
} from 'lucide-react';
import { DAYS, HOURS, TIME_SLOTS } from '../../../backend/calendar.mjs';
import { originalScheduleView, scheduleView, teachersInView, visibleHours } from '../utils/scheduleView';
import { exportSchedule } from '../utils/scheduleExport';
import ScheduleRelations from '../components/ScheduleRelations';

const tabs = [
    { id: 'calendar', name: 'Horario semanal', icon: CalendarDays },
    { id: 'graph', name: 'Grafo de relaciones', icon: Network },
    { id: 'matrix', name: 'Matriz de adyacencia', icon: Table2 },
];
const courseColors = ['indigo', 'cyan', 'violet', 'peach', 'green', 'rose', 'blue'];

function Stats({ result, rooms }) {
    const coverage = result.audit.scheduled + result.fixed.length;
    const items = [
        { label: 'Grupos activos', count: rooms, icon: Users, tone: 'neutral' },
        {
            label: 'Bloques programados',
            count: coverage,
            icon: CalendarDays,
            tone: 'accent',
            detail: result.fixed.length ? `Incluye ${result.fixed.length} reservas fijas` : `${result.elapsedMs} ms de búsqueda`,
        },
        {
            label: 'Infracciones duras',
            count: result.audit.hardTotal,
            icon: ShieldCheck,
            tone: 'good',
            detail: 'Auditoría verificada (0 choques)',
        },
        {
            label: 'Rachas de 3 clases',
            count: result.audit.soft.triples,
            icon: Activity,
            tone: result.audit.soft.triples ? 'warn' : 'good',
            detail: 'Preferencia docente',
        },
    ];
    return (
        <dl className="metrics">
            {items.map(item => {
                const Icon = item.icon;
                return (
                    <div key={item.label} className="metric">
                        <dt><span>{item.label}</span><Icon size={15} className="metric-icon" aria-hidden="true" /></dt>
                        <dd className={item.tone}>{item.count}</dd>
                        {item.detail && <small>{item.detail}</small>}
                    </div>
                );
            })}
        </dl>
    );
}

function WeeklySchedule({ view, room }) {
    const [day, setDay] = useState(0);
    const [highlightedCourse, setHighlightedCourse] = useState(null);
    const cells = view.byRoom.get(room.id);
    const colors = new Map([...view.courses.values()].filter(course => course.group_id === room.group_id)
        .map((course, index) => [course.id, courseColors[index % courseColors.length]]));

    return (
        <>
            {highlightedCourse && (
                <div className="highlight-banner">
                    <span>Resaltando sesiones de <strong>{view.courses.get(highlightedCourse)?.name}</strong></span>
                    <button type="button" onClick={() => setHighlightedCourse(null)}>Quitar resaltado</button>
                </div>
            )}
            <div className="mobile-days" role="group" aria-label="Día de la semana">
                {DAYS.map((name, index) => (
                    <button key={name} aria-pressed={index === day} aria-label={name} onClick={() => setDay(index)}>
                        {name.slice(0, 3)}
                    </button>
                ))}
            </div>
            <div className="table-scroll" tabIndex={0} role="region" aria-label={`Horario semanal de ${room.name}`}>
                <table className="week-table">
                    <thead>
                        <tr>
                            <th scope="col">Hora</th>
                            {DAYS.map((name, index) => <th data-visible={index === day} key={name} scope="col">{name}</th>)}
                        </tr>
                    </thead>
                    <tbody>
                        {visibleHours(room).map(hour => {
                            const label = TIME_SLOTS[hour];
                            const recess = label.includes('Receso');
                            return (
                                <tr key={hour} className={recess ? 'recess' : undefined}>
                                    <th scope="row">{label.replace(' (Receso)', '').replace(' - ', '–')}</th>
                                    {recess ? <td colSpan={5}>Receso</td> : DAYS.map((name, dayIndex) => {
                                        const cell = cells.get(dayIndex * HOURS + hour);
                                        const isFocused = highlightedCourse != null && cell?.course_id === highlightedCourse;
                                        const isDimmed = highlightedCourse != null && cell && cell.course_id !== highlightedCourse;
                                        return (
                                            <td key={name} data-visible={dayIndex === day}>
                                                {cell ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => setHighlightedCourse(prev => prev === cell.course_id ? null : cell.course_id)}
                                                        className={`class-block ${cell.fixed ? 'reserve-tile' : colors.get(cell.course_id) ?? 'indigo'} ${isFocused ? 'is-focused' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                                                    >
                                                        <strong>
                                                            {cell.fixed && <Pin size={11} className="reserve-pin" aria-label="Reserva fija" />}
                                                            {cell.name}
                                                        </strong>
                                                        {cell.teacher && <span>{cell.teacher}</span>}
                                                    </button>
                                                ) : <span className="empty-slot" aria-label="Franja libre">—</span>}
                                            </td>
                                        );
                                    })}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </>
    );
}

function WeeklyTeacherSchedule({ teacher, trimToClasses }) {
    const [day, setDay] = useState(0);
    const coursePalette = new Map([...teacher.courses].map((name, idx) => [name, courseColors[idx % courseColors.length]]));
    const usedHours = [...teacher.cells.keys()].map(slot => slot % HOURS);
    const minHour = usedHours.length ? Math.min(...usedHours) : 0;
    const maxHour = usedHours.length ? Math.max(...usedHours) : HOURS - 1;
    const hours = TIME_SLOTS.map((_, index) => index).filter(h => (h >= minHour && h <= maxHour) ||
        (!trimToClasses && ((minHour >= 9 && h >= 9) || (maxHour <= 7 && h <= 7))));

    return (
        <>
            <div className="mobile-days" role="group" aria-label="Día de la semana">
                {DAYS.map((name, index) => (
                    <button key={name} aria-pressed={index === day} aria-label={name} onClick={() => setDay(index)}>
                        {name.slice(0, 3)}
                    </button>
                ))}
            </div>
            <div className="table-scroll" tabIndex={0} role="region" aria-label={`Horario semanal de ${teacher.name}`}>
                <table className="week-table">
                    <thead>
                        <tr>
                            <th scope="col">Hora</th>
                            {DAYS.map((name, index) => <th data-visible={index === day} key={name} scope="col">{name}</th>)}
                        </tr>
                    </thead>
                    <tbody>
                        {hours.map(hour => {
                            const label = TIME_SLOTS[hour];
                            const recess = label.includes('Receso');
                            return (
                                <tr key={hour} className={recess ? 'recess' : undefined}>
                                    <th scope="row">{label.replace(' (Receso)', '').replace(' - ', '–')}</th>
                                    {recess ? <td colSpan={5}>Receso</td> : DAYS.map((name, dayIndex) => {
                                        const cell = teacher.cells.get(dayIndex * HOURS + hour);
                                        return (
                                            <td key={name} data-visible={dayIndex === day}>
                                                {cell ? (
                                                    <div className={`class-block ${cell.fixed ? 'reserve-tile' : coursePalette.get(cell.name) ?? 'indigo'}`}>
                                                        <strong>{cell.name}</strong>
                                                        <span>{cell.groupName}</span>
                                                    </div>
                                                ) : <span className="empty-slot" aria-label="Franja libre">—</span>}
                                            </td>
                                        );
                                    })}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </>
    );
}

function ExportMenu({ view, room }) {
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const menu = useRef(null);
    async function download(format, all) {
        setBusy(true);
        setError('');
        try {
            await exportSchedule(format, view, all ? [...view.rooms.values()] : [room]);
            const activeMenu = menu.current;
            if (activeMenu) {
                const hadFocus = activeMenu.contains(document.activeElement);
                activeMenu.open = false;
                if (hadFocus) activeMenu.querySelector('summary')?.focus();
            }
        } catch {
            setError('No se pudo descargar el archivo. Intenta de nuevo.');
        } finally {
            setBusy(false);
        }
    }
    return (
        <div className="export-control">
            <details className="export-menu" ref={menu}>
                <summary className="action secondary"><Download size={17} /> {busy ? 'Preparando…' : 'Exportar'} <ChevronDown size={14} /></summary>
                <div className="export-options">
                    <button disabled={busy} onClick={() => download('xlsx', false)}>Grupo actual · Excel</button>
                    <button disabled={busy} onClick={() => download('pdf', false)}>Grupo actual · PDF</button>
                    <button disabled={busy} onClick={() => download('xlsx', true)}>Grupos activos · Excel</button>
                    <button disabled={busy} onClick={() => download('pdf', true)}>Grupos activos · PDF</button>
                </div>
            </details>
            {error && <span className="export-error" role="status">{error}</span>}
        </div>
    );
}

export default function Schedule({ run }) {
    const { active, mode, terms, edition, groupCounts } = run;
    const [roomId, setRoom] = useState(null);
    const [teacherKey, setTeacherKey] = useState(null);
    const [tab, setTab] = useState('calendar');
    const [calendarBy, setCalendarBy] = useState('group');
    const reference = mode === 'reference';
    const historical = reference && edition === 'original';

    const view = useMemo(() => {
        if (historical) return originalScheduleView(terms, groupCounts);
        return active ? scheduleView(active.input, active.result) : null;
    }, [historical, terms, groupCounts, active]);

    const viewTeachers = useMemo(() => (view ? teachersInView(view) : []), [view]);
    const room = view?.rooms.get(roomId) ?? view?.rooms.values().next().value;
    const teacher = viewTeachers.find(item => item.key === teacherKey) ?? viewTeachers[0];
    const ShiftIcon = room?.shift === 'Vespertino' ? Moon : Sun;

    return (
        <>
            <div className="page-heading">
                <div>
                    <h1>Horarios de clases</h1>
                    <p>
                        {reference
                            ? 'Ingeniería en Tecnologías de la Información · Enero–abril 2018'
                            : mode === 'nueva'
                                ? 'Nueva disponibilidad · Jornadas tempranas con clases entre 07:00 y 17:40'
                                : 'Planificación con datos propios'}
                    </p>
                </div>
                {run.canGenerate && <Link className="action secondary" to="/data#actividades">Configurar Inglés y tutoría</Link>}
            </div>

            {reference && (
                <div className="edition-switch" role="group" aria-label="Versión del horario">
                    <button aria-pressed={historical} disabled={run.pending} onClick={() => run.selectEdition('original')}>
                        <FileSpreadsheet size={18} />Original de Excel
                    </button>
                    <button aria-pressed={!historical} disabled={run.pending} onClick={() => run.selectEdition('generated')}>
                        <Dna size={18} />Algoritmo genético
                    </button>
                </div>
            )}

            {!run.canGenerate ? (
                <section className="panel empty-panel">
                    <CalendarDays size={28} /><h2>{terms.length ? 'Sin grupos en el Excel' : 'Elige los cuatrimestres activos'}</h2>
                    <p>{terms.length ? 'Selecciona un cuatrimestre registrado o configura los grupos en Datos propios.' :
                        'Marca al menos un cuatrimestre en el selector para consultar o generar un horario.'}</p>
                </section>
            ) : !view ? (
                <section className="panel empty-panel">
                    <CalendarDays size={28} /><h2>{run.pending ? 'Generando horario' : 'Horario por generar'}</h2>
                    <p>
                        {reference
                            ? 'La búsqueda utiliza los grupos y las materias de los cuatrimestres activos.'
                            : mode === 'nueva'
                                ? 'La búsqueda prioriza entradas y salidas tempranas y reduce los huecos entre clases.'
                                : 'Configura los grupos, las materias y la disponibilidad de los cuatrimestres activos.'}
                    </p>
                    {!run.pending && <button onClick={run.run} className="action primary">Generar selección</button>}
                    {!reference && <Link to="/data" className="action secondary">Abrir datos</Link>}
                </section>
            ) : (
                <>
                    {!historical && <Stats result={active.result} rooms={view.rooms.size} />}
                    {!historical && active.result.pendingTutorials?.length > 0 && (
                        <div className="notice info" role="status">
                            <div>
                                <strong>Tutorías pendientes</strong>
                                <p>Estos grupos agotaron las franjas permitidas para tutoría.</p>
                                <ul>{active.result.pendingTutorials.map(({ groupId, groupName }) =>
                                    <li key={groupId}>{groupName}</li>
                                )}</ul>
                            </div>
                        </div>
                    )}
                    <section className="panel timetable-panel">
                        <div className="timetable-heading">
                            <div>
                                <h2>{tab === 'calendar' && calendarBy === 'teacher' && teacher ? teacher.name : room.name}</h2>
                                <p>
                                    {tab === 'calendar' && calendarBy === 'teacher' && teacher ? (
                                        <><UserCheck size={15} /> {teacher.totalSessions} sesiones semanales <span>·</span> {teacher.courses.size} materias</>
                                    ) : (
                                        <><ShiftIcon size={15} /> {room.shift} <span>·</span> {view.byRoom.get(room.id).size} bloques semanales</>
                                    )}
                                </p>
                            </div>
                            <div className="group-controls">
                                {tab === 'calendar' && viewTeachers.length > 0 && (
                                    <div className="segmented" role="group" aria-label="Agrupar horario por">
                                        <button type="button" aria-pressed={calendarBy === 'group'} onClick={() => setCalendarBy('group')}>
                                            Por grupo
                                        </button>
                                        <button type="button" aria-pressed={calendarBy === 'teacher'} onClick={() => setCalendarBy('teacher')}>
                                            Por docente
                                        </button>
                                    </div>
                                )}
                                {tab === 'calendar' && calendarBy === 'teacher' && teacher ? (
                                    <label className="field-inline">
                                        Docente
                                        <select aria-label="Docente" value={teacher.key} onChange={event => setTeacherKey(event.target.value)}>
                                            {viewTeachers.map(item => <option key={item.key} value={item.key}>{item.name}</option>)}
                                        </select>
                                    </label>
                                ) : (
                                    <label className="field-inline">
                                        Grupo
                                        <select aria-label="Grupo" value={room.id} onChange={event => setRoom(Number(event.target.value))}>
                                            {[...view.rooms.values()].map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
                                        </select>
                                    </label>
                                )}
                                <ExportMenu view={view} room={room} />
                            </div>
                        </div>

                        <div className="panel-toolbar">
                            <div className="view-tabs" role="group" aria-label="Vista del horario">
                                {tabs.map(({ id, name, icon }) => {
                                    const Icon = icon;
                                    return (
                                        <button
                                            key={id}
                                            className={tab === id ? 'view-tab selected' : 'view-tab'}
                                            aria-pressed={tab === id}
                                            onClick={() => setTab(id)}
                                        >
                                            <Icon size={17} />{name}
                                        </button>
                                    );
                                })}
                            </div>
                            <span className="view-source">
                                {historical ? <FileSpreadsheet size={15} /> : <CircleCheck size={15} />}
                                {historical ? 'Hoja ITI' : 'Horario validado'}
                            </span>
                        </div>

                        <div className="schedule-content" key={`${room.id}:${teacher?.key ?? ''}:${tab}:${calendarBy}:${historical}`}>
                            {tab === 'calendar' ? (
                                calendarBy === 'teacher' && teacher
                                    ? <WeeklyTeacherSchedule teacher={teacher} trimToClasses={mode === 'nueva'} />
                                    : <WeeklySchedule view={view} room={room} />
                            ) : (
                                <ScheduleRelations view={view} room={room} mode={tab} />
                            )}
                        </div>
                        {historical && room.sourceTitle !== room.name && <p className="sheet-note">Encabezado del archivo: {room.sourceTitle}</p>}
                    </section>
                </>
            )}
        </>
    );
}
