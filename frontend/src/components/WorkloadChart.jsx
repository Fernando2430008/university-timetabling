import { memo } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
const WorkloadChart = memo(function WorkloadChart({ analysis }) {
    if (analysis.error) return <p className="notice" role="status">{analysis.error}</p>;
    if (!analysis.teachers.length && !analysis.diagnostics.length) return null;

    const topTeachers = analysis.teachers.slice(0, 18);
    const chartHeight = Math.max(250, topTeachers.length * 32 + 56);

    return (
        <section className="panel text-panel workload-panel" aria-labelledby="workload-heading">
            <div className="workload-header">
                <div>
                    <h2 id="workload-heading">Carga semanal vs. disponibilidad docente</h2>
                    <p>
                        Compara las sesiones por programar con las franjas compatibles que quedan después de las reservas.
                    </p>
                </div>
                <div className="workload-pills">
                    <span className="workload-pill">
                        <Clock size={14} aria-hidden="true" />
                        {analysis.totalSessions} sesiones por programar
                    </span>
                    {analysis.tutorials > 0 && <span className="workload-pill">
                        {analysis.tutorials} {analysis.tutorials === 1 ? 'tutoría adicional' : 'tutorías adicionales'}
                    </span>}
                    {analysis.overloadedCount > 0 ? (
                        <span className="workload-pill danger">
                            <AlertTriangle size={14} aria-hidden="true" />
                            {analysis.overloadedCount} {analysis.overloadedCount === 1 ? 'docente sobrecargado' : 'docentes sobrecargados'}
                        </span>
                    ) : !analysis.diagnostics.length && (
                        <span className="workload-pill ok">
                            <CheckCircle2 size={14} aria-hidden="true" />
                            Sin déficit de franjas detectado
                        </span>
                    )}
                </div>
            </div>

            {analysis.diagnostics.length > 0 && <details>
                <summary>Problemas de disponibilidad ({analysis.diagnostics.length})</summary>
                <ul>{analysis.diagnostics.map((item, index) => <li key={index}>
                    <strong>{item.title}</strong> · {item.summary}
                </li>)}</ul>
            </details>}
            {topTeachers.length > 0 && <div className="workload-chart-wrap">
                <ResponsiveContainer width="100%" height={chartHeight} minWidth={0}>
                    <BarChart
                        data={topTeachers}
                        layout="vertical"
                        margin={{ top: 8, right: 24, left: 10, bottom: 8 }}
                        barGap={2}
                    >
                        <CartesianGrid horizontal={false} stroke="#e3ece8" />
                        <XAxis type="number" allowDecimals={false} tickLine={false} stroke="#536662" fontSize={12} />
                        <YAxis
                            type="category"
                            dataKey="shortName"
                            width={158}
                            tickLine={false}
                            axisLine={false}
                            stroke="#192f35"
                            fontSize={12}
                        />
                        <Tooltip
                            labelFormatter={(_, payload) => payload?.[0]?.payload?.name ?? ''}
                            contentStyle={{ borderRadius: '10px', border: '1px solid #d5e2dd', boxShadow: '0 6px 18px rgba(19,42,46,0.08)' }}
                        />
                        <Legend verticalAlign="top" height={32} />
                        <Bar dataKey="required" name="Sesiones asignadas" fill="#146759" radius={[0, 4, 4, 0]} barSize={11} isAnimationActive={false}>
                            {topTeachers.map(entry => (
                                <Cell key={entry.id} fill={entry.deficit > 0 ? '#c53030' : '#146759'} />
                            ))}
                        </Bar>
                        <Bar dataKey="available" name="Franjas compatibles" fill="#90b8ad" radius={[0, 4, 4, 0]} barSize={11} isAnimationActive={false} />
                    </BarChart>
                </ResponsiveContainer>
            </div>}
            {analysis.teachers.length > 18 && (
                <p className="workload-note">
                    Mostrando los {topTeachers.length} docentes con mayor saturación o déficit de un total de {analysis.teachers.length} activos.
                </p>
            )}
        </section>
    );
});

export default WorkloadChart;
