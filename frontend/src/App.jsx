import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, NavLink, Route, Routes } from 'react-router-dom';
import { CalendarDays, ChartNoAxesCombined, Database, FlaskConical, Play, Square } from 'lucide-react';
import Schedule from './pages/Schedule';
import TermPicker from './components/TermPicker';
import { useScheduleRun } from './utils/useScheduleRun';
import './App.css';

const Evolution = lazy(() => import('./pages/Evolution'));
const InstanceData = lazy(() => import('./pages/InstanceData'));

const navigation = [
    { to: '/', label: 'Horarios', icon: CalendarDays },
    { to: '/evolution', label: 'Evolución', icon: ChartNoAxesCombined },
    { to: '/data', label: 'Datos', icon: Database },
];

function Workspace() {
    const run = useScheduleRun();
    return (
        <div className="workspace">
            <a href="#contenido" className="skip-link">Saltar al contenido</a>
            <aside className="workspace-nav">
                <NavLink className="brand" to="/">
                    <span className="brand-icon"><CalendarDays size={23} /></span>
                    <span><strong>Horario ITI</strong><small>Planificación académica</small></span>
                </NavLink>
                <nav aria-label="Navegación principal">
                    {navigation.map(({ to, label, icon }) => {
                        const Icon = icon;
                        return <NavLink key={to} to={to} end className={({ isActive }) => isActive ? 'nav-link current' : 'nav-link'}>
                            <Icon size={20} aria-hidden="true" /><span>{label}</span>
                        </NavLink>;
                    })}
                </nav>
                <div className="nav-footer"><FlaskConical size={17} aria-hidden="true" /> Optimización genética</div>
            </aside>
            <div className="workspace-main">
                <header className="workspace-toolbar">
                    <label className="instance-select">
                        <span>Conjunto de datos</span>
                        <select aria-label="Conjunto de datos" value={run.mode} disabled={run.pending} onChange={event => run.selectMode(event.target.value)}>
                            <option value="reference">ITI · Ene–Abr 2018</option>
                            <option value="personal">Datos propios</option>
                        </select>
                    </label>
                    <TermPicker run={run} />
                    <button className="action primary" disabled={!run.canGenerate} onClick={run.pending ? run.cancel : run.run}>
                        {run.pending ? <Square size={16} /> : <Play size={17} />}
                        <span>{run.pending ? 'Cancelar' : 'Generar horario'}</span>
                    </button>
                </header>
                <main id="contenido" className="workspace-content">
                    {run.missingTerms.length > 0 && <div className="notice info" role="status">
                        <span>El Excel de enero–abril de 2018 no contiene grupos de {run.missingTerms.map(term => term + '°').join(', ')}.</span>
                        <button className="action secondary" onClick={() => run.selectMode('personal', run.terms)}>Usar selección en Datos propios</button>
                    </div>}
                    {run.pending && <div className="notice info" role="status">
                        Buscando un horario · generación {run.history.at(-1)?.generation ?? 0} de {run.options.generations}
                        <progress max={run.options.generations} value={run.history.at(-1)?.generation ?? 0} aria-label="Progreso de la búsqueda" />
                    </div>}
                    {run.attempt?.error && <div className="notice error" role="status">
                        <strong>{run.attempt.error}</strong>
                        {run.attempt.details?.length > 0 && <details><summary>Ver diagnóstico</summary>
                            <ul>{run.attempt.details.map((detail, i) => <li key={i}>{detail}</li>)}</ul>
                        </details>}
                    </div>}
                    <Suspense fallback={<p role="status">Cargando vista…</p>}>
                        <Routes>
                            <Route path="/" element={<Schedule key={run.scope} run={run} />} />
                            <Route path="/schedule" element={<Navigate replace to="/" />} />
                            <Route path="/evolution" element={<Evolution run={run} />} />
                            <Route path="/data" element={<InstanceData key={run.scope} mode={run.mode} terms={run.terms} groupCounts={run.groupCounts} />} />
                        </Routes>
                    </Suspense>
                </main>
            </div>
        </div>
    );
}

export default function App() {
    return <BrowserRouter><Workspace /></BrowserRouter>;
}
