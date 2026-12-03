import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
    Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts';
import { CheckCircle2, AlertCircle } from 'lucide-react';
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
    ['Población inicial', 'Se construyen varios horarios con una semilla reproducible colocando primero las sesiones con menos opciones disponibles.'],
    ['Selección y cruce', 'En cada torneo se comparan tres candidatos. Los dos padres ganadores combinan sus asignaciones por materia.'],
    ['Reparación y búsqueda local', 'Además de la mutación aleatoria, los conflictos heredados intentan resolverse mediante reubicaciones directas o intercambios en cadena (ejection chains) y escape de mesetas.'],
    ['Evaluación, pulido y elitismo', 'Se minimizan las infracciones duras y las rachas de tres clases seguidas. En Nueva disponibilidad también se favorecen jornadas tempranas y compactas. La auditoría final incluye las tutorías que se pudieron colocar.'],
];

const tooltipStyle = {
    borderRadius: '10px',
    border: '1px solid #d5e2dd',
    boxShadow: '0 8px 20px rgba(19, 42, 46, 0.09)',
    fontSize: '0.84rem',
};

function RunOptions({ run }) {
    return (
        <form className="panel text-panel run-options" onSubmit={event => { event.preventDefault(); run.run(); }}>
            <h2>Parámetros de búsqueda</h2>
            <div className="parameter-grid">
                {params.map(param => (
                    <label key={param.key}>
                        {param.label}
                        <input
                            type="number"
                            min={param.min}
                            max={param.max}
                            step={param.step}
                            value={run.options[param.key]}
                            required
                            disabled={run.pending}
                            onChange={event => run.setOptions({ ...run.options, [param.key]: event.target.value })}
                        />
                    </label>
                ))}
            </div>
            <p>Una mutación de 0.09 vuelve a elegir aproximadamente el 9 % de los genes por descendiente.</p>
            <button className="action primary" type="submit" disabled={run.pending || !run.canGenerate}>Ejecutar búsqueda</button>
        </form>
    );
}

function HistoryChart({ data, soft }) {
    const id = soft ? 'soft-chart' : 'hard-chart';
    const title = soft ? 'Evolución de infracciones suaves' : 'Convergencia de infracciones duras';
    const dataKey = soft ? 'validSoft' : 'hard';
    const provisionalCount = soft ? data.filter(entry => entry.hard > 0).length : 0;
    const bestLabel = soft ? 'Mejor factible' : 'Mejor candidato';
    const gradId = soft ? 'gradSoft' : 'gradHard';
    const strokeColor = soft ? '#b45309' : '#146759';

    return (
        <section className={`panel chart-panel ${soft ? 'soft-chart' : ''}`} aria-labelledby={id}>
            <h2 id={id}>{title}</h2>
            <p>
                {soft
                    ? 'Rachas de tres clases seguidas por generación. El promedio considera únicamente los horarios factibles.'
                    : 'Compara los conflictos duros del mejor individuo contra el promedio de la población.'}
            </p>
            <div className="chart">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <AreaChart data={data} margin={{ top: 10, right: 14, left: -17, bottom: 5 }}>
                        <defs>
                            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor={strokeColor} stopOpacity={0.22} />
                                <stop offset="95%" stopColor={strokeColor} stopOpacity={0.01} />
                            </linearGradient>
                        </defs>
                        <CartesianGrid vertical={false} stroke="#e2ebe7" />
                        <XAxis dataKey="generation" type="number" tickCount={6} domain={[0, 'dataMax']} tickLine={false} stroke="#536662" fontSize={12} />
                        <YAxis allowDecimals={false} tickLine={false} axisLine={false} stroke="#536662" fontSize={12} domain={[0, 'auto']} />
                        <Tooltip
                            contentStyle={tooltipStyle}
                            labelFormatter={value => `Generación ${value}`}
                            formatter={(value, name) => [Number(value).toLocaleString('es-MX', { maximumFractionDigits: 2 }), name]}
                        />
                        <Area
                            type="monotone"
                            dataKey={soft ? 'averageSoft' : 'averageHard'}
                            stroke={soft ? '#d97706' : '#537ea8'}
                            fill="none"
                            name={soft ? 'Promedio factible' : 'Promedio población'}
                            strokeDasharray="4 4"
                            strokeWidth={1.6}
                            dot={false}
                            isAnimationActive={false}
                        />
                        {provisionalCount > 0 && (
                            <Area
                                type="monotone"
                                dataKey="provisionalSoft"
                                stroke="#65738b"
                                fill="none"
                                name="Mejor con conflictos"
                                strokeWidth={1.8}
                                dot={provisionalCount === 1}
                                isAnimationActive={false}
                            />
                        )}
                        <Area
                            type="monotone"
                            dataKey={dataKey}
                            stroke={strokeColor}
                            fill={`url(#${gradId})`}
                            name={bestLabel}
                            strokeWidth={2.5}
                            dot={data.length - provisionalCount === 1}
                            isAnimationActive={false}
                        />
                    </AreaChart>
                </ResponsiveContainer>
            </div>
            <div className="chart-caption">
                <span><i style={{ borderColor: strokeColor }} /> {bestLabel}</span>
                <span><i style={{ borderColor: soft ? '#d97706' : '#537ea8' }} /> {soft ? 'Promedio factible' : 'Promedio población'}</span>
                {provisionalCount > 0 && <span className="provisional"><i /> Mejor con conflictos</span>}
                <span>Generación</span>
            </div>
        </section>
    );
}

function FeasibilityChart({ data }) {
    return (
        <section className="panel chart-panel feasibility-chart" aria-labelledby="feasible-chart">
            <h2 id="feasible-chart">Tasa de factibilidad en la población</h2>
            <p>Porcentaje de horarios de cada generación que cumplen el 100 % de las reglas duras.</p>
            <div className="chart">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <AreaChart data={data} margin={{ top: 10, right: 14, left: -12, bottom: 5 }}>
                        <defs>
                            <linearGradient id="gradFeasible" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#1b6f50" stopOpacity={0.25} />
                                <stop offset="95%" stopColor="#1b6f50" stopOpacity={0.02} />
                            </linearGradient>
                        </defs>
                        <CartesianGrid vertical={false} stroke="#e2ebe7" />
                        <XAxis dataKey="generation" type="number" tickCount={6} domain={[0, 'dataMax']} tickLine={false} stroke="#536662" fontSize={12} />
                        <YAxis domain={[0, 100]} tickLine={false} axisLine={false} stroke="#536662" fontSize={12} unit="%" />
                        <Tooltip
                            contentStyle={tooltipStyle}
                            labelFormatter={value => `Generación ${value}`}
                            formatter={(value) => [`${value}%`, 'Población factible']}
                        />
                        <Area
                            type="monotone"
                            dataKey="feasiblePct"
                            stroke="#1b6f50"
                            fill="url(#gradFeasible)"
                            strokeWidth={2.3}
                            isAnimationActive={false}
                        />
                    </AreaChart>
                </ResponsiveContainer>
            </div>
        </section>
    );
}

function WeeklyDistributionChart({ result }) {
    const dayCounts = useMemo(() => {
        const counts = DAYS.map(day => ({ day: day.slice(0, 3), generated: 0, fixed: 0 }));
        if (!result) return counts;
        for (const item of result.schedule ?? []) {
            const d = slotDay(item.start_slot);
            if (counts[d]) counts[d].generated++;
        }
        for (const item of result.fixed ?? []) {
            const d = slotDay(item.start_slot);
            if (counts[d]) counts[d].fixed++;
        }
        return counts;
    }, [result]);

    if (!result?.schedule?.length) return null;

    return (
        <section className="panel chart-panel" aria-labelledby="dist-chart">
            <h2 id="dist-chart">Distribución semanal de sesiones</h2>
            <p>Balance diario entre las sesiones generadas por el algoritmo y las reservas fijas.</p>
            <div className="chart">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <BarChart data={dayCounts} margin={{ top: 10, right: 14, left: -14, bottom: 5 }}>
                        <CartesianGrid vertical={false} stroke="#e2ebe7" />
                        <XAxis dataKey="day" tickLine={false} stroke="#536662" fontSize={12} />
                        <YAxis allowDecimals={false} tickLine={false} axisLine={false} stroke="#536662" fontSize={12} />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Bar dataKey="generated" stackId="a" name="Sesiones generadas" fill="#146759" radius={[0, 0, 0, 0]} isAnimationActive={false} />
                        <Bar dataKey="fixed" stackId="a" name="Reservas fijas" fill="#89a89f" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </section>
    );
}

function Rules({ audit }) {
    return (
        <section className="panel text-panel">
            <h2>Reglas y auditoría</h2>
            <p>Se valida el número de sesiones, la disponibilidad, la distribución diaria y los traslapes de docentes, grupos y aulas.</p>
            <ul className="rules-list">
                {Object.entries(HARD_RULES).map(([id, label]) => {
                    const violations = audit ? audit.hard[id] : null;
                    const ok = violations === 0;
                    return (
                        <li key={id}>
                            <span>{label}</span>
                            {audit && (
                                <strong className={ok ? 'rule-ok' : 'rule-bad'}>
                                    {ok ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                                    {violations} infracciones
                                </strong>
                            )}
                        </li>
                    );
                })}
            </ul>
            <h3>Preferencia docente</h3>
            <p>Cada ventana de tres sesiones seguidas del mismo docente suma una penalización. Los recesos y los cambios de día interrumpen una racha.</p>
            {audit?.streaks.length > 0 && (
                <details className="streaks">
                    <summary>Ver {audit.streaks.length} racha(s) detectadas</summary>
                    <ul>
                        {audit.streaks.map(streak => (
                            <li key={streak.teacher_id + ':' + streak.from}>
                                <strong>{streak.teacher}</strong>
                                <span>{DAYS[slotDay(streak.from)]} · {TIME_SLOTS[streak.from % TIME_SLOTS.length].split(' - ')[0]}–{TIME_SLOTS[streak.to % TIME_SLOTS.length].split(' - ')[1]}</span>
                            </li>
                        ))}
                    </ul>
                </details>
            )}
        </section>
    );
}

export default function Evolution({ run }) {
    const lastAttempt = !run.pending && run.attempt?.history ? run.attempt : null;
    const result = lastAttempt ?? run.active?.result;
    const popSize = run.pending ? Number(run.options.population) : Number(result?.options?.population ?? run.options.population);
    const firstFeasible = run.history.find(entry => entry.hard === 0);
    const last = run.history.at(-1);
    const data = run.history.map(entry => ({
        ...entry,
        validSoft: entry.hard === 0 ? entry.soft : null,
        provisionalSoft: entry.hard > 0 ? entry.soft : null,
        feasiblePct: popSize > 0 ? Math.round((entry.feasible / popSize) * 100) : 0,
    }));

    return (
        <>
            <div className="page-heading">
                <div>
                    <h1>Evolución genética</h1>
                    <p>Observa cómo convergen los horarios de una generación a la siguiente y analiza la auditoría final.</p>
                </div>
            </div>
            {last ? (
                <>
                    <dl className="metrics evolution-metrics">
                        <div className="metric"><dt>Generación actual</dt><dd>{last.generation}</dd></div>
                        <div className="metric"><dt>Primera factible</dt><dd className={firstFeasible ? 'good' : 'warn'}>{firstFeasible?.generation ?? '—'}</dd></div>
                        <div className="metric"><dt>Factibles en población</dt><dd>{last.feasible}/{popSize}</dd></div>
                        <div className="metric"><dt>Semilla</dt><dd>{run.pending ? run.options.seed : result.options.seed}</dd></div>
                    </dl>
                    <div className="chart-grid">
                        <HistoryChart data={data} />
                        <HistoryChart data={data} soft />
                        <FeasibilityChart data={data} />
                        {!run.pending && result?.schedule ? <WeeklyDistributionChart result={result} /> : null}
                    </div>
                </>
            ) : (
                <section className="panel text-panel">
                    <h2>Historial de generaciones</h2>
                    <p>Genera un horario para ver la curva de convergencia y las métricas de la población.</p>
                </section>
            )}
            <RunOptions run={run} />
            <section className="panel text-panel">
                <h2>Cómo funciona el algoritmo</h2>
                <ol className="process-list">{process.map(([label, text]) => <li key={label}><strong>{label}</strong><p>{text}</p></li>)}</ol>
            </section>
            <Rules audit={run.pending ? null : result?.audit} />
            {run.active && <Link className="action secondary" to="/" onClick={() => run.selectEdition('generated')}>Ver horario validado</Link>}
        </>
    );
}
