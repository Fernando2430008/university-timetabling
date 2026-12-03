import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ForceGraph2D from 'react-force-graph-2d';
import { Maximize2, Search, Tag, ZoomIn, ZoomOut } from 'lucide-react';
import { allCourseRelations, buildBipartiteGraph, coursesForGroup, describeSession } from '../utils/scheduleView';

const EDGE_META = {
    group: { label: 'Mismo grupo', color: '#7c5cdb' },
    teacher: { label: 'Mismo docente', color: '#117a65' },
    both: { label: 'Docente y grupo', color: '#2b6cb0' },
    conflict: { label: 'Traslape', color: '#c53030' },
    teaches: { label: 'Imparte', color: '#117a65' },
};

const GROUP_PALETTE = [
    '#0f6b5c', '#2b59c3', '#8b46b8', '#c26d1f',
    '#157a8c', '#b8326a', '#3d7a37', '#5a52b5',
    '#0e7490', '#9f580a', '#be185d',
];

function groupColor(groupId) {
    if (groupId == null) return '#132a2e';
    const num = Math.abs(Number(groupId) || 0);
    return GROUP_PALETTE[(Math.floor(num / 100) * 3 + (num % 100)) % GROUP_PALETTE.length];
}

function endpointId(endpoint) {
    return typeof endpoint === 'object' && endpoint !== null ? endpoint.id : endpoint;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
}

export default function ScheduleGraph({ view, room }) {
    const [scope, setScope] = useState('group');
    const [graphKind, setGraphKind] = useState('conflicts');
    const [selectedId, setSelectedId] = useState(null);
    const [hoveredId, setHoveredId] = useState(null);
    const [showLabels, setShowLabels] = useState(true);
    const [search, setSearch] = useState('');
    const [activeTypes, setActiveTypes] = useState({ group: true, teacher: true, both: true, conflict: true });

    const containerRef = useRef(null);
    const fgRef = useRef(null);
    const [canvasSize, setCanvasSize] = useState({ width: 720, height: 500 });

    useEffect(() => {
        const el = containerRef.current;
        if (!el) return undefined;
        const update = () => {
            const rect = el.getBoundingClientRect();
            const width = Math.max(280, Math.floor(rect.width));
            const height = width < 560 ? 390 : 510;
            setCanvasSize(prev => (prev.width === width && prev.height === height ? prev : { width, height }));
        };
        update();
        if (typeof ResizeObserver !== 'undefined') {
            const observer = new ResizeObserver(update);
            observer.observe(el);
            return () => observer.disconnect();
        }
        window.addEventListener('resize', update);
        return () => window.removeEventListener('resize', update);
    }, []);

    const rawGraph = useMemo(() => {
        const focus = scope === 'group' ? room.group_id : null;
        return graphKind === 'bipartite'
            ? buildBipartiteGraph(view, focus)
            : allCourseRelations(view, focus);
    }, [view, room.group_id, scope, graphKind]);

    const graphData = useMemo(() => {
        const needle = search.trim().toLowerCase();
        const links = graphKind === 'bipartite'
            ? rawGraph.links.map(l => ({ ...l }))
            : rawGraph.links.filter(l => activeTypes[l.type]).map(l => ({ ...l }));

        const nodes = rawGraph.nodes.map(node => ({
            ...node,
            matchesSearch: !needle || node.name.toLowerCase().includes(needle)
                || (node.teacherName && node.teacherName.toLowerCase().includes(needle))
                || (node.groupName && node.groupName.toLowerCase().includes(needle)),
        }));
        return { nodes, links };
    }, [rawGraph, graphKind, activeTypes, search]);

    const nodeMap = useMemo(() => new Map(graphData.nodes.map(n => [n.id, n])), [graphData.nodes]);

    const effectiveSelectedId = useMemo(() => {
        if (selectedId && nodeMap.has(selectedId)) return selectedId;
        const firstGroupCourse = coursesForGroup(view, room.group_id)[0];
        if (firstGroupCourse && nodeMap.has(String(firstGroupCourse.id))) return String(firstGroupCourse.id);
        return graphData.nodes[0]?.id ?? null;
    }, [selectedId, nodeMap, view, room.group_id, graphData.nodes]);

    const activeFocusId = hoveredId ?? effectiveSelectedId;

    const neighborMap = useMemo(() => {
        const adj = new Map();
        for (const n of graphData.nodes) adj.set(n.id, []);
        for (const l of graphData.links) {
            const s = endpointId(l.source);
            const t = endpointId(l.target);
            if (adj.has(s) && adj.has(t)) {
                adj.get(s).push({ id: t, type: l.type });
                adj.get(t).push({ id: s, type: l.type });
            }
        }
        return adj;
    }, [graphData]);

    const focusNeighbors = useMemo(() => {
        if (!activeFocusId) return new Set();
        return new Set((neighborMap.get(activeFocusId) ?? []).map(item => item.id));
    }, [activeFocusId, neighborMap]);

    useEffect(() => {
        const fg = fgRef.current;
        if (!fg) return;
        fg.d3Force('charge')?.strength(scope === 'all' ? -210 : -340);
        fg.d3Force('link')?.distance(link => (link.type === 'group' ? 76 : 112));
        fg.d3ReheatSimulation?.();
        const timer = setTimeout(() => fgRef.current?.zoomToFit(350, 48), 260);
        return () => clearTimeout(timer);
    }, [graphData, scope, graphKind]);

    const selectedNode = nodeMap.get(effectiveSelectedId) ?? null;
    const selectedNeighbors = useMemo(() => {
        if (!selectedNode) return [];
        return (neighborMap.get(selectedNode.id) ?? [])
            .map(item => ({ node: nodeMap.get(item.id), type: item.type }))
            .filter(item => item.node)
            .sort((a, b) => (a.node.groupId ?? 0) - (b.node.groupId ?? 0) || a.node.name.localeCompare(b.node.name, 'es'));
    }, [selectedNode, neighborMap, nodeMap]);

    const focusNode = useCallback((id) => {
        setSelectedId(id);
        const node = nodeMap.get(id);
        if (node && Number.isFinite(node.x) && Number.isFinite(node.y) && fgRef.current) {
            fgRef.current.centerAt(node.x, node.y, 400);
        }
    }, [nodeMap]);

    const toggleType = (type) => {
        setActiveTypes(prev => ({ ...prev, [type]: !prev[type] }));
    };

    const drawNode = useCallback((node, ctx, globalScale) => {
        const isSelected = node.id === effectiveSelectedId;
        const isHovered = node.id === hoveredId;
        const isNeighbor = focusNeighbors.has(node.id);
        const hasSearch = search.trim().length > 0;
        const dimmed = (hasSearch && !node.matchesSearch) || (activeFocusId && !isSelected && !isHovered && !isNeighbor && !hasSearch && graphData.nodes.length > 6);

        const baseRadius = node.kind === 'teacher'
            ? Math.min(13, 6.5 + Math.sqrt(node.degree || 1) * 1.4)
            : Math.min(11, 5.2 + (node.sessionCount || 1) * 0.7);
        const radius = isSelected || isHovered ? baseRadius * 1.25 : baseRadius;

        const color = node.kind === 'teacher'
            ? '#132a2e'
            : scope === 'group'
                ? (node.inFocusGroup ? '#146759' : '#c26d1f')
                : groupColor(node.groupId);

        ctx.save();
        ctx.globalAlpha = dimmed ? 0.22 : 1;

        if (isSelected || isHovered) {
            ctx.beginPath();
            ctx.arc(node.x, node.y, radius + 4.5 / Math.sqrt(globalScale), 0, 2 * Math.PI);
            ctx.fillStyle = isSelected ? 'rgba(20, 103, 89, 0.22)' : 'rgba(43, 89, 195, 0.18)';
            ctx.fill();
        }

        if (node.kind === 'teacher') {
            const side = radius * 1.9;
            drawRoundedRect(ctx, node.x - side / 2, node.y - side / 2, side, side, 3.5);
            ctx.fillStyle = color;
            ctx.fill();
            ctx.lineWidth = (isSelected ? 2.4 : 1.4) / globalScale;
            ctx.strokeStyle = isSelected ? '#a8e3cb' : '#ffffff';
            ctx.stroke();
        } else {
            ctx.beginPath();
            ctx.arc(node.x, node.y, radius, 0, 2 * Math.PI);
            ctx.fillStyle = color;
            ctx.fill();
            ctx.lineWidth = (isSelected ? 2.6 : 1.5) / globalScale;
            ctx.strokeStyle = isSelected ? '#0d3e35' : '#ffffff';
            ctx.stroke();
        }

        const shouldDrawLabel = isSelected || isHovered || isNeighbor || (hasSearch && node.matchesSearch) || (showLabels && (globalScale >= 0.85 || graphData.nodes.length <= 28));
        if (shouldDrawLabel && node.name) {
            const label = node.name.length > 26 && !isSelected && !isHovered ? node.name.slice(0, 25) + '…' : node.name;
            const fontSize = Math.max(9.5, Math.min(13.5, 11.5 / Math.pow(globalScale, 0.45)));
            ctx.font = `${isSelected || isHovered ? '650' : '500'} ${fontSize}px "Segoe UI", system-ui, sans-serif`;
            const textWidth = ctx.measureText(label).width;
            const padX = 5 / Math.sqrt(globalScale);
            const padY = 2.5 / Math.sqrt(globalScale);
            const bx = node.x - textWidth / 2 - padX;
            const by = node.y + radius + 3.5;
            const bw = textWidth + padX * 2;
            const bh = fontSize + padY * 2;

            drawRoundedRect(ctx, bx, by, bw, bh, 4);
            ctx.fillStyle = isSelected ? '#132a2e' : 'rgba(255, 255, 255, 0.92)';
            ctx.fill();
            ctx.lineWidth = 0.8 / globalScale;
            ctx.strokeStyle = isSelected ? '#132a2e' : 'rgba(19, 42, 46, 0.14)';
            ctx.stroke();

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = isSelected ? '#ffffff' : '#192f35';
            ctx.fillText(label, node.x, by + bh / 2);
        }
        ctx.restore();
    }, [effectiveSelectedId, hoveredId, focusNeighbors, activeFocusId, search, showLabels, scope, graphData.nodes.length]);

    const pointerAreaPaint = useCallback((node, color, ctx) => {
        ctx.beginPath();
        ctx.arc(node.x, node.y, 14, 0, 2 * Math.PI);
        ctx.fillStyle = color;
        ctx.fill();
    }, []);

    const linkColor = useCallback((link) => {
        const s = endpointId(link.source);
        const t = endpointId(link.target);
        const connectedToFocus = activeFocusId && (s === activeFocusId || t === activeFocusId);
        const base = EDGE_META[link.type]?.color ?? '#9bb7ae';
        if (!activeFocusId) return base;
        return connectedToFocus ? base : 'rgba(155, 183, 174, 0.22)';
    }, [activeFocusId]);

    const linkWidth = useCallback((link) => {
        const s = endpointId(link.source);
        const t = endpointId(link.target);
        if (link.type === 'conflict') return 2.8;
        if (activeFocusId && (s === activeFocusId || t === activeFocusId)) return 2.2;
        return 1.1;
    }, [activeFocusId]);

    const zoomBy = (factor) => {
        const fg = fgRef.current;
        if (!fg) return;
        const current = fg.zoom();
        fg.zoom(current * factor, 240);
    };

    if (!rawGraph.nodes.length) {
        return <p className="visual-help">El grupo no tiene actividades en el horario.</p>;
    }

    return (
        <div className="graph-workspace">
            <div className="graph-controls-bar">
                <div className="graph-mode-switches">
                    <div className="segmented" role="group" aria-label="Alcance del grafo">
                        <button type="button" aria-pressed={scope === 'group'} onClick={() => setScope('group')}>
                            Grupo {room.name}
                        </button>
                        <button type="button" aria-pressed={scope === 'all'} onClick={() => setScope('all')}>
                            Todos los grupos
                        </button>
                    </div>
                    <div className="segmented" role="group" aria-label="Modelo del grafo">
                        <button type="button" aria-pressed={graphKind === 'conflicts'} onClick={() => setGraphKind('conflicts')}>
                            Red de conflictos
                        </button>
                        <button type="button" aria-pressed={graphKind === 'bipartite'} onClick={() => setGraphKind('bipartite')}>
                            Bipartito Materias ↔ Docentes
                        </button>
                    </div>
                </div>

                <div className="graph-search-tools">
                    <label className="graph-search-field">
                        <Search size={15} aria-hidden="true" />
                        <input
                            type="search"
                            placeholder="Buscar materia o docente…"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            aria-label="Buscar nodo en el grafo"
                        />
                    </label>
                    <button
                        type="button"
                        className={`icon-pill ${showLabels ? 'active' : ''}`}
                        onClick={() => setShowLabels(prev => !prev)}
                        title="Mostrar u ocultar etiquetas"
                    >
                        <Tag size={14} aria-hidden="true" />
                        <span>Etiquetas</span>
                    </button>
                </div>
            </div>

            <div className="graph-metrics-bar">
                <div><span>Vértices |V|</span><strong>{rawGraph.metrics.vertices}</strong></div>
                <div><span>Aristas |E|</span><strong>{graphData.links.length}</strong></div>
                <div><span>Grado máx. Δ(G)</span><strong>{rawGraph.metrics.maxDegree}</strong></div>
                {graphKind === 'conflicts' ? <>
                    <div><span>Densidad</span><strong>{rawGraph.metrics.density}%</strong></div>
                    <div><span>Componentes</span><strong>{rawGraph.metrics.components}</strong></div>
                    <div className={rawGraph.metrics.conflicts > 0 ? 'metric-bad' : 'metric-good'}>
                        <span>Traslapes</span><strong>{rawGraph.metrics.conflicts}</strong>
                    </div>
                </> : <>
                    <div><span>Materias</span><strong>{rawGraph.metrics.courses}</strong></div>
                    <div><span>Docentes</span><strong>{rawGraph.metrics.teachers}</strong></div>
                </>}
            </div>

            {graphKind === 'conflicts' && (
                <div className="graph-edge-filters" role="group" aria-label="Filtrar tipos de relación">
                    {['group', 'teacher', 'both', 'conflict'].map(type => (
                        <button
                            key={type}
                            type="button"
                            className={`edge-filter-pill ${activeTypes[type] ? 'active' : ''}`}
                            aria-pressed={activeTypes[type]}
                            onClick={() => toggleType(type)}
                        >
                            <i className={`swatch edge-${type}`} />
                            <span>{EDGE_META[type].label}</span>
                        </button>
                    ))}
                </div>
            )}

            <div className="graph-split-layout">
                <div className="graph-stage" ref={containerRef}>
                    <div className="graph-zoom-controls">
                        <button type="button" onClick={() => zoomBy(1.3)} aria-label="Acercar grafo" title="Acercar">
                            <ZoomIn size={16} />
                        </button>
                        <button type="button" onClick={() => zoomBy(0.77)} aria-label="Alejar grafo" title="Alejar">
                            <ZoomOut size={16} />
                        </button>
                        <button type="button" onClick={() => fgRef.current?.zoomToFit(350, 48)} aria-label="Ajustar vista" title="Centrar y ajustar">
                            <Maximize2 size={15} />
                        </button>
                    </div>
                    <ForceGraph2D
                        ref={fgRef}
                        width={canvasSize.width}
                        height={canvasSize.height}
                        graphData={graphData}
                        nodeCanvasObject={drawNode}
                        nodePointerAreaPaint={pointerAreaPaint}
                        linkColor={linkColor}
                        linkWidth={linkWidth}
                        linkLineDash={link => link.type === 'conflict' ? [5, 4] : null}
                        linkCurvature={link => link.type === 'both' ? 0.14 : 0}
                        linkDirectionalParticles={link => link.type === 'conflict' ? 3 : 0}
                        linkDirectionalParticleWidth={3}
                        backgroundColor="#f7faf9"
                        cooldownTicks={110}
                        warmupTicks={50}
                        onNodeClick={node => focusNode(node.id)}
                        onNodeHover={node => setHoveredId(node ? node.id : null)}
                    />
                    <div className="graph-stage-hint">
                        {graphKind === 'conflicts'
                            ? (scope === 'group'
                                ? 'Verde: materias del grupo · Naranja: materias en otros grupos con el mismo docente'
                                : 'Cada color representa un grupo · Arrastra los nodos o haz clic para inspeccionar conexiones')
                            : 'Cuadros oscuros: Docentes · Círculos de color: Materias por grupo'}
                    </div>
                </div>

                {selectedNode && (
                    <aside className="graph-inspector" aria-label="Detalle del nodo seleccionado">
                        <div className="inspector-header">
                            <span className="inspector-badge">
                                {selectedNode.kind === 'teacher' ? 'Docente' : selectedNode.groupName}
                            </span>
                            {selectedNode.fixed && <span className="inspector-badge reserve">Reserva fija</span>}
                        </div>
                        <h3>{selectedNode.name}</h3>
                        <p className="inspector-meta">
                            {selectedNode.kind === 'teacher'
                                ? `${selectedNode.courses?.length ?? 0} materias · ${selectedNode.sessionCount} sesiones/semana`
                                : `${selectedNode.teacherName} · ${selectedNode.sessionCount} sesiones · Grado ${selectedNode.degree}`}
                        </p>

                        <label className="inspector-select">
                            <span>Cambiar selección</span>
                            <select
                                value={selectedNode.id}
                                onChange={e => focusNode(e.target.value)}
                                aria-label="Seleccionar nodo en el grafo"
                            >
                                {graphData.nodes.map(item => (
                                    <option key={item.id} value={item.id}>
                                        {item.name} ({item.groupName})
                                    </option>
                                ))}
                            </select>
                        </label>

                        {selectedNode.kind === 'course' && selectedNode.sessions?.length > 0 && (
                            <div className="inspector-section">
                                <h4>Franjas asignadas</h4>
                                <ul className="inspector-sessions">
                                    {selectedNode.sessions.toSorted((a, b) => a.slot - b.slot).map(session => (
                                        <li key={`${session.room_id}:${session.slot}`}>{describeSession(session)}</li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        <div className="inspector-section">
                            <h4>Conexiones ({selectedNeighbors.length})</h4>
                            {selectedNeighbors.length > 0 ? (
                                <ul className="inspector-neighbors">
                                    {selectedNeighbors.map(({ node, type }) => (
                                        <li key={node.id}>
                                            <button type="button" onClick={() => focusNode(node.id)}>
                                                <i className={`swatch edge-${type === 'teaches' ? 'teacher' : type}`} />
                                                <div>
                                                    <strong>{node.name}</strong>
                                                    <small>
                                                        {node.groupName} · {EDGE_META[type]?.label ?? type}
                                                    </small>
                                                </div>
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <p className="inspector-empty">Sin conexiones visibles con los filtros actuales.</p>
                            )}
                        </div>
                    </aside>
                )}
            </div>
        </div>
    );
}
