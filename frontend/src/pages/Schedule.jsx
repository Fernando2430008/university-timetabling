import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, ChevronDown, CircleCheck, Download, Network, Table2, FileSpreadsheet, Dna, Sun, Moon } from 'lucide-react';
import { DAYS, HOURS, TIME_SLOTS } from '../../../backend/calendar.mjs';
import { originalScheduleView, scheduleView, visibleHours } from '../utils/scheduleView';
import { exportSchedule } from '../utils/scheduleExport';
import ScheduleRelations from '../components/ScheduleRelations';

const tabs = [
    { id: 'calendar', name: 'Horario semanal', icon: CalendarDays },
    { id: 'graph', name: 'Grafo', icon: Network },
    { id: 'matrix', name: 'Matriz', icon: Table2 },
];
const courseColors = ['indigo', 'cyan', 'violet', 'peach', 'green', 'rose', 'blue'];

function Stats({ result, rooms }) {
    const coverage = result.audit.scheduled + result.fixed.length;
    const items = [
        { label: 'Grupos', count: rooms },
        { label: 'Bloques en el horario', count: coverage, detail: result.fixed.length ? `Incluye ${result.fixed.length} reservas` : '' },
        { label: 'Infracciones duras', count: result.audit.hardTotal, tone: 'good', detail: 'En el horario validado' },
        { label: 'Rachas de 3 clases', count: result.audit.soft.triples, tone: result.audit.soft.triples ? 'warn' : 'good', detail: 'Preferencia docente' },
    ];
    return (
        <dl className="metrics">
            {items.map(item => <div key={item.label} className="metric">
                <dt>{item.label}</dt>
                <dd className={item.tone ?? ''}>{item.count}</dd>
                {item.detail && <small>{item.detail}</small>}
            </div>)}
        </dl>
    );
}

function WeeklySchedule({ view, room }) {
    const [day, setDay] = useState(0);
    const cells = view.byRoom.get(room.id);
    const colors = new Map([...view.courses.values()].filter(course => course.group_id === room.group_id)
        .map((course, index) => [course.id, courseColors[index % courseColors.length]]));
    return (
        <><div className="mobile-days" role="group" aria-label="Día de la semana">
            {DAYS.map((name, index) => <button key={name} aria-pressed={index === day} aria-label={name}
                onClick={() => setDay(index)}>{name.slice(0, 3)}</button>)}
        </div><div className="table-scroll" tabIndex={0} role="region" aria-label={`Horario semanal de ${room.name}`}>
            <table className="week-table">
                <thead><tr><th scope="col">Hora</th>{DAYS.map((name, index) => <th data-visible={index === day} key={name} scope="col">{name}</th>)}</tr></thead>
                <tbody>
                    {visibleHours(room).map(hour => {
                        const label = TIME_SLOTS[hour];
                        const recess = label.includes('Receso');
                        return <tr key={hour} className={recess ? 'recess' : undefined}>
                            <th scope="row">{label.replace(' (Receso)', '').replace(' - ', '–')}</th>
                            {recess ? <td colSpan={5}>Receso</td> : DAYS.map((name, dayIndex) => {
                                const cell = cells.get(dayIndex * HOURS + hour);
                                return <td key={name} data-visible={dayIndex === day}>
                                    {cell ? <div className={`class-block ${cell.fixed ? 'reserve-tile' : colors.get(cell.course_id) ?? 'indigo'}`}>
                                        <strong>{cell.name}</strong><span>{cell.teacher}</span>
                                    </div> : <span className="empty-slot" aria-label="Franja libre">—</span>}
                                </td>;
                            })}
                        </tr>;
                    })}
                </tbody>
            </table>
        </div></>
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
    return <div className="export-control">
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
    </div>;
}

export default function Schedule({ run }) {
    const { active, mode, terms, edition, groupCounts } = run;
    const [roomId, setRoom] = useState(null);
    const [tab, setTab] = useState('calendar');
    const reference = mode === 'reference';
    const historical = reference && edition === 'original';
    const view = useMemo(() => {
        if (historical) return originalScheduleView(terms, groupCounts);
        return active ? scheduleView(active.input, active.result) : null;
    }, [historical, terms, groupCounts, active]);
    const room = view?.rooms.get(roomId) ?? view?.rooms.values().next().value;
    const ShiftIcon = room?.shift === 'Vespertino' ? Moon : Sun;
    return <>
        <div className="page-heading"><div>
            <h1>Horarios de clases</h1>
            <p>{reference ? 'Ingeniería en Tecnologías de la Información · Enero–abril 2018' : 'Planificación con datos propios'}</p>
        </div>{run.canGenerate && <Link className="action secondary" to="/data#actividades">Configurar Inglés y tutoría</Link>}</div>
        {reference && <div className="edition-switch" role="group" aria-label="Versión del horario">
            <button aria-pressed={historical} disabled={run.pending} onClick={() => run.selectEdition('original')}><FileSpreadsheet size={18} />Original de Excel</button>
            <button aria-pressed={!historical} disabled={run.pending} onClick={() => run.selectEdition('generated')}><Dna size={18} />Algoritmo genético</button>
        </div>}
        {!run.canGenerate ? <section className="panel empty-panel">
            <CalendarDays size={28} /><h2>{terms.length ? 'Sin grupos en el Excel' : 'Elige los cuatrimestres activos'}</h2>
            <p>{terms.length ? 'Selecciona un cuatrimestre registrado o configura los grupos en Datos propios.' :
                'Marca al menos un cuatrimestre en el selector para consultar o generar un horario.'}</p>
        </section> : !view ? <section className="panel empty-panel">
            <CalendarDays size={28} /><h2>{run.pending ? 'Generando horario' : 'Horario por generar'}</h2>
            <p>{reference ? 'La búsqueda utiliza los grupos y las materias de los cuatrimestres activos.' : 'Configura los grupos, las materias y la disponibilidad de los cuatrimestres activos.'}</p>
            {!run.pending && <button onClick={run.run} className="action primary">Generar selección</button>}
            {!reference && <Link to="/data" className="action secondary">Abrir datos</Link>}
        </section> : <>
            {!historical && <Stats result={active.result} rooms={view.rooms.size} />}
            <section className="panel timetable-panel">
                <div className="timetable-heading">
                    <div><h2>{room.name}</h2><p><ShiftIcon size={15} />{room.shift} <span>·</span> {view.byRoom.get(room.id).size} bloques semanales</p></div>
                    <div className="group-controls"><label className="field-inline">Grupo
                        <select aria-label="Grupo" value={room.id} onChange={event => setRoom(Number(event.target.value))}>
                            {[...view.rooms.values()].map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
                        </select>
                    </label><ExportMenu view={view} room={room} /></div>
                </div>
                <div className="panel-toolbar">
                    <div className="view-tabs" role="group" aria-label="Vista del horario">
                        {tabs.map(({ id, name, icon }) => {
                            const Icon = icon;
                            return <button key={id} className={tab === id ? 'view-tab selected' : 'view-tab'}
                                aria-pressed={tab === id} onClick={() => setTab(id)}><Icon size={17} />{name}</button>;
                        })}
                    </div>
                    <span className="view-source">{historical ? <FileSpreadsheet size={15} /> : <CircleCheck size={15} />}
                        {historical ? 'Hoja ITI' : 'Horario validado'}</span>
                </div>
                <div className="schedule-content" key={room.id + ':' + tab + ':' + historical}>
                    {tab === 'calendar' ? <WeeklySchedule view={view} room={room} /> :
                        <ScheduleRelations view={view} room={room} mode={tab} />}
                </div>
                {historical && room.sourceTitle !== room.name && <p className="sheet-note">Encabezado del archivo: {room.sourceTitle}</p>}
            </section>
        </>}
    </>;
}
