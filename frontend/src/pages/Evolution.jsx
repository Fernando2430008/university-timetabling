import { Link } from 'react-router-dom';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { DAYS, TIME_SLOTS, slotDay } from '../../../backend/calendar.mjs';
import { HARD_RULES } from '../../../backend/timetable.mjs';

const params = [
    { key: 'seed', label: 'Semilla', min: 0, max: 4294967295, step: 1 },
    { key: 'population', label: 'Población', min: 4, max: 96, step: 1 },
    { key: 'generations', label: 'Generaciones', min: 1, max: 500, step: 1 },
    { key: 'mutation', label: 'Mutación', min: 0.005, max: 0.5, step: 0.005 },
];

const process = [
    ['Cromosoma', 'Cada gen ubica una sesión semanal en una franja y un aula. La disponibilidad, el turno, la capacidad y las reservas determinan las ubicaciones posibles.'],
    ['Población inicial', 'Se construyen varios horarios con una semilla reproducible. La búsqueda coloca primero las sesiones con menos opciones por cada bloque requerido.'],
    ['Selección y cruce', 'En cada torneo se comparan tres candidatos. Los dos padres ganadores aportan sus ubicaciones por materia al nuevo horario.'],
    ['Mutación y reparación', 'Se vuelven a colocar algunos genes elegidos al azar y otros que chocan al heredarse. La reparación busca primero un sitio que respete las reglas duras.'],
    ['Evaluación y elitismo', 'Se minimizan las infracciones duras y, con el mismo valor, las rachas docentes. Los dos mejores pasan a la siguiente generación. Una auditoría vuelve a comprobar el horario antes de mostrarlo.'],
];

function RunOptions({ run }) {
    return <form className="panel text-panel run-options" onSubmit={event => { event.preventDefault(); run.run(); }}>
        <h2>Parámetros de búsqueda</h2>
        <div className="parameter-grid">
            {params.map(param => <label key={param.key}>
                {param.label}<input type="number" min={param.min} max={param.max} step={param.step}
                    value={run.options[param.key]} required disabled={run.pending}
                    onChange={event => run.setOptions({ ...run.options, [param.key]: event.target.value })} />
            </label>)}
        </div>
        <p>Una mutación de 0.09 vuelve a elegir aproximadamente el 9 % de los genes por descendiente.</p>
        <button className="action primary" type="submit" disabled={run.pending || !run.canGenerate}>Ejecutar búsqueda</button>
    </form>;
}

function HistoryChart({ data, soft }) {
    const id = soft ? 'soft-chart' : 'hard-chart';
    const title = soft ? 'Evolución de las infracciones suaves' : 'Infracciones duras';
    const dataKey = soft ? 'validSoft' : 'hard';
    const provisionalCount = soft ? data.filter(entry => entry.hard > 0).length : 0;
    const bestLabel = soft ? 'Mejor factible' : 'Mejor';
    return <section className={`panel chart-panel ${soft ? 'soft-chart' : ''}`} aria-labelledby={id}>
        <h2 id={id}>{title}</h2>
        <p>{soft ? 'Rachas de tres clases seguidas por generación. El promedio usa los horarios factibles.' : 'Compara el mejor candidato y el promedio de la población.'}</p>
        <div className="chart">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <LineChart data={data} margin={{ top: 10, right: 14, left: -17, bottom: 5 }}>
                    <CartesianGrid vertical={false} stroke="#e0e7f1" />
                    <XAxis dataKey="generation" type="number" tickCount={6} domain={[0, 'dataMax']} tickLine={false} stroke="#65738b" fontSize={12} />
                    <YAxis allowDecimals={false} tickLine={false} axisLine={false} stroke="#65738b" fontSize={12} domain={[0, 'auto']} />
                    <Tooltip labelFormatter={value => 'Generación ' + value}
                        formatter={(value, name) => [Number(value).toLocaleString('es-MX', { maximumFractionDigits: 2 }), name]} />
                    <Line type="linear" dataKey={soft ? 'averageSoft' : 'averageHard'} stroke={soft ? '#9b6a28' : '#667fa9'}
                        name={soft ? 'Promedio factible' : 'Promedio'} strokeDasharray="4 4" strokeWidth={1.5} dot={false} isAnimationActive={false} />
                    {provisionalCount > 0 && <Line type="linear" dataKey="provisionalSoft" stroke="#65738b"
                        name="Mejor con infracciones duras" strokeWidth={2} dot={provisionalCount === 1} isAnimationActive={false} />}
                    <Line type="linear" dataKey={dataKey} stroke={soft ? '#995916' : '#3157b2'} name={bestLabel}
                        strokeWidth={2.5} dot={data.length - provisionalCount === 1} isAnimationActive={false} />
                </LineChart>
            </ResponsiveContainer>
        </div>
        <div className="chart-caption">
            <span><i /> {bestLabel}</span>
            <span><i /> {soft ? 'Promedio factible' : 'Promedio'}</span>
            {provisionalCount > 0 && <span className="provisional"><i /> Mejor con infracciones duras</span>}
            <span>Generación</span>
        </div>
    </section>;
}

function Rules({ audit }) {
    return <section className="panel text-panel">
        <h2>Reglas y auditoría</h2>
        <p>Se valida el número de sesiones, la disponibilidad, la distribución diaria y los traslapes de docentes, grupos y aulas.</p>
        <ul className="rules-list">
            {Object.entries(HARD_RULES).map(([id, label]) =>
                <li key={id}>{label}{audit && <strong>{audit.hard[id]} infracciones</strong>}</li>)}
        </ul>
        <h3>Preferencia docente</h3>
        <p>Cada ventana de tres sesiones seguidas del mismo docente suma una penalización. Los recesos y los cambios de día interrumpen una racha.</p>
        {audit?.streaks.length > 0 && <details className="streaks">
            <summary>Ver rachas detectadas</summary>
            <ul>{audit.streaks.map(streak => <li key={streak.teacher_id + ':' + streak.from}>
                <strong>{streak.teacher}</strong>
                <span>{DAYS[slotDay(streak.from)]} · {TIME_SLOTS[streak.from % TIME_SLOTS.length].split(' - ')[0]}–{TIME_SLOTS[streak.to % TIME_SLOTS.length].split(' - ')[1]}</span>
            </li>)}</ul>
        </details>}
    </section>;
}

export default function Evolution({ run }) {
    const lastAttempt = !run.pending && run.attempt?.history ? run.attempt : null;
    const result = lastAttempt ?? run.active?.result;
    const firstFeasible = run.history.find(entry => entry.hard === 0);
    const last = run.history.at(-1);
    const data = run.history.map(entry => ({
        ...entry,
        validSoft: entry.hard === 0 ? entry.soft : null,
        provisionalSoft: entry.hard > 0 ? entry.soft : null,
    }));
    return <>
        <div className="page-heading"><div><h1>Evolución genética</h1><p>Observa cómo cambian los horarios de una generación a la siguiente.</p></div></div>
        {last ? <>
            <dl className="metrics evolution-metrics">
                <div className="metric"><dt>Generación</dt><dd>{last.generation}</dd></div>
                <div className="metric"><dt>Primera generación factible</dt><dd>{firstFeasible?.generation ?? '—'}</dd></div>
                <div className="metric"><dt>Horarios factibles en población</dt><dd>{last.feasible}/{run.pending ? run.options.population : result.options.population}</dd></div>
                <div className="metric"><dt>Semilla</dt><dd>{run.pending ? run.options.seed : result.options.seed}</dd></div>
            </dl>
            <div className="chart-grid">
                <HistoryChart data={data} />
                <HistoryChart data={data} soft />
            </div>
        </> : <section className="panel text-panel"><h2>Historial de generaciones</h2><p>Genera un horario para ver las métricas de la población.</p></section>}
        <RunOptions run={run} />
        <section className="panel text-panel">
            <h2>Cómo funciona el algoritmo</h2>
            <ol className="process-list">{process.map(([label, text]) => <li key={label}><strong>{label}</strong><p>{text}</p></li>)}</ol>
        </section>
        <Rules audit={run.pending ? null : result?.audit} />
        {run.active && <Link className="action secondary" to="/" onClick={() => run.selectEdition('generated')}>Ver horario validado</Link>}
    </>;
}
