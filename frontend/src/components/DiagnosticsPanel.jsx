import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
    AlertTriangle, Building2, CalendarOff, CalendarX2, ChevronDown, ChevronUp,
    ClockAlert, Lightbulb, RefreshCw, SlidersHorizontal, UserPlus, UserX, Users, ArrowRight
} from 'lucide-react';

const CATEGORY_META = {
    teacher_overload: { label: 'Sobrecarga de docente', icon: ClockAlert, tone: 'danger' },
    teacher_empty: { label: 'Sin horas disponibles', icon: CalendarOff, tone: 'danger' },
    group_bottleneck: { label: 'Empalme horario en grupo', icon: AlertTriangle, tone: 'warning' },
    teacher_bottleneck: { label: 'Empalme entre grupos', icon: AlertTriangle, tone: 'warning' },
    group_overload: { label: 'Capacidad del grupo', icon: Users, tone: 'danger' },
    course_slots: { label: 'Franjas incompatibles', icon: CalendarX2, tone: 'warning' },
    daily_limit: { label: 'Límite diario restrictivo', icon: SlidersHorizontal, tone: 'warning' },
    missing_teacher: { label: 'Docente sin asignar', icon: UserPlus, tone: 'danger' },
    missing_room: { label: 'Aula incompatible', icon: Building2, tone: 'danger' },
    search_exhausted: { label: 'Búsqueda incompleta', icon: RefreshCw, tone: 'warning' },
    default: { label: 'Diagnóstico', icon: UserX, tone: 'danger' },
};

export default function DiagnosticsPanel({ attempt, mode }) {
    const { pathname } = useLocation();
    const panelRef = useRef(null);
    const [showAll, setShowAll] = useState(false);
    const [selectedCategory, setSelectedCategory] = useState('all');

    useEffect(() => {
        if (attempt?.error && panelRef.current) {
            panelRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    }, [attempt]);

    const sortedDiagnostics = useMemo(() => {
        const list = attempt?.diagnostics ?? [];
        return [...list].sort((a, b) => (b.deficit ?? 0) - (a.deficit ?? 0));
    }, [attempt?.diagnostics]);

    const categories = useMemo(() => {
        const counts = new Map();
        for (const item of sortedDiagnostics) {
            counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
        }
        return [...counts.entries()];
    }, [sortedDiagnostics]);

    if (!attempt?.error) return null;

    const filtered = selectedCategory === 'all'
        ? sortedDiagnostics
        : sortedDiagnostics.filter(item => item.category === selectedCategory);
    const visible = showAll ? filtered : filtered.slice(0, 4);
    const hiddenCount = Math.max(0, filtered.length - visible.length);

    const hasOverloads = categories.some(([cat]) => cat === 'teacher_overload' || cat === 'teacher_empty');
    const hasSearchExhausted = attempt.status === 'search_exhausted';

    return (
        <section ref={panelRef} className="diagnostic-panel" role="alert" aria-live="polite">
            <div className="diagnostic-header">
                <div className="diagnostic-title-row">
                    <span className="diagnostic-icon-badge" aria-hidden="true">
                        <AlertTriangle size={20} />
                    </span>
                    <div>
                        <h2>{attempt.error}</h2>
                        <p className="diagnostic-subtitle">
                            {hasOverloads
                                ? 'El desglose compara las sesiones asignadas en los grupos activos con las franjas compatibles de cada docente.'
                                : hasSearchExhausted
                                    ? 'El algoritmo no logró eliminar todos los choques dentro de las generaciones actuales. Revisa el detalle abajo.'
                                    : 'Corrige los puntos señalados para que todas las sesiones puedan acomodarse sin choques.'}
                        </p>
                    </div>
                </div>
                {sortedDiagnostics.length > 0 && (
                    <span className="diagnostic-count-pill">
                        {sortedDiagnostics.length} {sortedDiagnostics.length === 1 ? 'problema detectado' : 'problemas detectados'}
                    </span>
                )}
            </div>

            {categories.length > 1 && (
                <div className="diagnostic-filters" role="group" aria-label="Filtrar diagnósticos por tipo">
                    <button
                        type="button"
                        className={`diag-filter-chip ${selectedCategory === 'all' ? 'active' : ''}`}
                        onClick={() => setSelectedCategory('all')}
                    >
                        Todos ({sortedDiagnostics.length})
                    </button>
                    {categories.map(([cat, count]) => {
                        const meta = CATEGORY_META[cat] ?? CATEGORY_META.default;
                        return (
                            <button
                                key={cat}
                                type="button"
                                className={`diag-filter-chip ${selectedCategory === cat ? 'active' : ''}`}
                                onClick={() => setSelectedCategory(cat)}
                            >
                                {meta.label} ({count})
                            </button>
                        );
                    })}
                </div>
            )}

            {visible.length > 0 ? (
                <div className="diagnostic-grid">
                    {visible.map((item, index) => {
                        const meta = CATEGORY_META[item.category] ?? CATEGORY_META.default;
                        const Icon = meta.icon;
                        const hasNumbers = Number.isFinite(item.required) && Number.isFinite(item.available) && item.required > 0;
                        const ratio = hasNumbers ? Math.min(100, Math.round((item.available / item.required) * 100)) : 0;

                        return (
                            <article key={`${item.category}-${item.title}-${index}`} className={`diagnostic-card tone-${meta.tone}`}>
                                <div className="diagnostic-card-top">
                                    <div className="diagnostic-card-title">
                                        <Icon size={16} aria-hidden="true" />
                                        <h3>{item.title}</h3>
                                    </div>
                                    <div className="diagnostic-card-badges">
                                        <span className="diag-type-tag">{meta.label}</span>
                                        {item.deficit > 0 && (
                                            <span className="diag-deficit-tag">{item.deficit === 1 ? 'Falta 1 franja' : `Faltan ${item.deficit} franjas`}</span>
                                        )}
                                    </div>
                                </div>

                                {hasNumbers && (
                                    <div className="diagnostic-meter">
                                        <div className="diagnostic-meter-labels">
                                            <span>Franjas disponibles: <strong>{item.available}</strong></span>
                                            <span>Sesiones necesarias: <strong>{item.required}</strong></span>
                                        </div>
                                        <div className="diagnostic-meter-track" aria-hidden="true">
                                            <div className="diagnostic-meter-fill" style={{ width: `${ratio}%` }} />
                                        </div>
                                    </div>
                                )}

                                <p className="diagnostic-card-summary">{item.summary}</p>

                                {item.items?.length > 0 && (
                                    <ul className="diagnostic-chips">
                                        {item.items.map((text, idx) => (
                                            <li key={idx}>{text}</li>
                                        ))}
                                    </ul>
                                )}

                                {item.suggestion && (
                                    <p className="diagnostic-suggestion">
                                        <Lightbulb size={14} aria-hidden="true" />
                                        <span><strong>Cómo resolverlo:</strong> {mode !== 'personal' &&
                                            ['teacher_overload', 'teacher_empty', 'group_bottleneck', 'teacher_bottleneck', 'daily_limit', 'course_slots'].includes(item.category)
                                            ? 'Revisa los grupos activos y sus franjas de Inglés. En Datos propios puedes editar docentes y materias.'
                                            : item.suggestion}</span>
                                    </p>
                                )}
                                {item.groupId != null && <Link className="action secondary" to={`/data?grupo=${item.groupId}#actividades`}>
                                    Revisar Inglés de este grupo <ArrowRight size={15} />
                                </Link>}
                            </article>
                        );
                    })}
                </div>
            ) : attempt.details?.length > 0 ? (
                <ul className="diagnostic-fallback-list">
                    {attempt.details.map((detail, idx) => <li key={idx}>{detail}</li>)}
                </ul>
            ) : null}

            <div className="diagnostic-footer">
                {filtered.length > 4 && (
                    <button
                        type="button"
                        className="action secondary"
                        onClick={() => setShowAll(prev => !prev)}
                    >
                        {showAll ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                        <span>{showAll ? 'Mostrar menos' : `Ver ${hiddenCount} más (${filtered.length} en total)`}</span>
                    </button>
                )}
                <div className="diagnostic-actions">
                    {pathname !== '/data' && (
                        <Link className="action secondary" to="/data">
                            <span>{mode === 'personal' ? 'Editar docentes y materias en Datos' : 'Revisar disponibilidad en Datos'}</span>
                            <ArrowRight size={15} />
                        </Link>
                    )}
                    {hasSearchExhausted && pathname !== '/evolution' && (
                        <Link className="action secondary" to="/evolution">
                            <span>Ajustar parámetros en Evolución</span>
                            <ArrowRight size={15} />
                        </Link>
                    )}
                </div>
            </div>
        </section>
    );
}
