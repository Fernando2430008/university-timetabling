import { useEffect, useMemo, useState } from 'react';
import { storage } from '../utils/storage';
import { INITIAL_COURSES, TERM_WEEKS } from '../utils/initialData';
import { balancedTeachers } from '../utils/newAvailability';
import { ACADEMIC_TERMS } from '../utils/instances';
import { findPresetCourse } from '../utils/curriculum';
import { Plus, Trash2, Edit2, X, RefreshCw, Search, Users, BookOpen, ChevronDown, ChevronUp } from 'lucide-react';
import AvailabilityGrid from '../components/AvailabilityGrid';
import CourseTeachers from '../components/CourseTeachers';
import { availabilityFromSlots, isTutoring } from '../utils/groupActivities';
import { getTeacherSlots } from '../../../backend/timetable.mjs';
import { courseTeachers, setTeacherCourses, withCourseTeachers, withDefaultTeachers } from '../utils/teachingAssignments';
import Swal from 'sweetalert2';

const blankCourse = { name: '', cuatrimestre: '', weekly_sessions: '', max_per_day: '', teacher_ids: [] };

function courseRecord(course) {
    const record = withCourseTeachers({
        ...course,
        cuatrimestre: Number(course.cuatrimestre),
        weekly_sessions: Number(course.weekly_sessions),
        max_per_day: course.max_per_day ? Number(course.max_per_day) : null,
    }, courseTeachers(course));
    if (!findPresetCourse(record)) delete record.curriculum_hours;
    return record;
}

function countTeacherHours(teacher) {
    return getTeacherSlots(teacher).size;
}

const Data = ({ groupCounts }) => {
    const [activeTab, setActiveTab] = useState('teachers');
    const [teachers, setTeachers] = useState(storage.getTeachers);
    const [courses, setCourses] = useState(storage.getCourses);
    const [catalogTerm, setCatalogTerm] = useState('');
    const [teacherSearch, setTeacherSearch] = useState('');
    const [courseSearch, setCourseSearch] = useState('');

    const [newTeacher, setNewTeacher] = useState({ name: '', assignedCourses: [], availability: {} });
    const [newCourse, setNewCourse] = useState(blankCourse);

    const [editingTeacher, setEditingTeacher] = useState(null);
    const [editingCourse, setEditingCourse] = useState(null);

    const [showTeacherModal, setShowTeacherModal] = useState(false);
    const [showCourseModal, setShowCourseModal] = useState(false);
    const [showAvailability, setShowAvailability] = useState(false);

    const displayedTeachers = useMemo(() => {
        const needle = teacherSearch.trim().toLowerCase();
        if (!needle) return teachers;
        return teachers.filter(t => {
            if (t.name.toLowerCase().includes(needle)) return true;
            return courses.some(c => courseTeachers(c).includes(t.id) && c.name.toLowerCase().includes(needle));
        });
    }, [teachers, courses, teacherSearch]);

    const displayedCourses = useMemo(() => {
        const needle = courseSearch.trim().toLowerCase();
        return courses
            .filter(course => !catalogTerm || Number(course.cuatrimestre) === Number(catalogTerm))
            .filter(course => !needle || course.name.toLowerCase().includes(needle))
            .sort((first, second) => first.cuatrimestre - second.cuatrimestre || first.id - second.id);
    }, [courses, catalogTerm, courseSearch]);

    const getNextId = (items) => (items.length === 0 ? 1 : Math.max(...items.map(item => item.id)) + 1);

    const validateTeacher = (teacher, isEdit = false) => {
        if (!teacher.name?.trim()) {
            Swal.fire({ icon: 'error', title: 'Campos requeridos', text: 'El nombre del docente es obligatorio.', confirmButtonColor: '#146759' });
            return false;
        }
        const duplicateName = teachers.find(t =>
            t.name.toLowerCase().trim() === teacher.name.toLowerCase().trim() &&
            (!isEdit || t.id !== teacher.id)
        );
        if (duplicateName) {
            Swal.fire({ icon: 'error', title: 'Nombre duplicado', text: `Ya existe un profesor llamado "${teacher.name}".`, confirmButtonColor: '#146759' });
            return false;
        }
        return true;
    };

    const validateCourse = (course) => {
        if (isTutoring(course.name)) {
            Swal.fire({ icon: 'error', title: 'Tutoría por grupo', text: 'El generador agrega automáticamente una tutoría a cada grupo activo.', confirmButtonColor: '#146759' });
            return false;
        }
        if (!course.name?.trim() || !course.cuatrimestre || !course.weekly_sessions) {
            Swal.fire({ icon: 'error', title: 'Campos requeridos', text: 'Nombre, cuatrimestre y sesiones semanales son obligatorios.', confirmButtonColor: '#146759' });
            return false;
        }
        const cuatrimestre = parseInt(course.cuatrimestre, 10);
        if (cuatrimestre < 1 || cuatrimestre > 10 || Number.isNaN(cuatrimestre)) {
            Swal.fire({ icon: 'error', title: 'Cuatrimestre inválido', text: 'El cuatrimestre debe estar entre 1 y 10.', confirmButtonColor: '#146759' });
            return false;
        }
        const weeklySessions = Number(course.weekly_sessions);
        if (!Number.isInteger(weeklySessions) || weeklySessions < 1 || weeklySessions > 70) {
            Swal.fire({ icon: 'error', title: 'Sesiones semanales inválidas', text: 'Ingresa entre 1 y 70 sesiones semanales.', confirmButtonColor: '#146759' });
            return false;
        }
        if (course.max_per_day !== '' && course.max_per_day != null) {
            const limit = Number(course.max_per_day);
            if (!Number.isInteger(limit) || limit < 1 || limit > weeklySessions || limit > 14) {
                Swal.fire({
                    icon: 'error',
                    title: 'Revisa el máximo diario',
                    text: `Elige entre 1 y ${Math.min(14, weeklySessions)} sesiones por día o deja el campo vacío.`,
                    confirmButtonColor: '#146759',
                });
                return false;
            }
        }
        return true;
    };

    const handleAddTeacher = () => {
        if (!validateTeacher(newTeacher, false)) return;
        const newId = getNextId(teachers);
        const teacher = { name: newTeacher.name.trim(), id: newId, availability: newTeacher.availability || {} };
        const updatedCourses = setTeacherCourses(courses, newId, newTeacher.assignedCourses);
        const updatedTeachers = [...teachers, teacher];
        storage.setTeachers(updatedTeachers);
        setTeachers(updatedTeachers);
        storage.setCourses(updatedCourses);
        setCourses(updatedCourses);
        setNewTeacher({ name: '', assignedCourses: [], availability: {} });
        setShowAvailability(false);
        Swal.fire({ icon: 'success', title: 'Profesor agregado', text: `"${teacher.name}" se guardó correctamente.`, timer: 1800, showConfirmButton: false });
    };

    const handleAddCourse = () => {
        if (!validateCourse(newCourse)) return;
        const newId = getNextId(courses);
        const updated = [...courses, courseRecord({ ...newCourse, name: newCourse.name.trim(), id: newId })];
        storage.setCourses(updated);
        setCourses(updated);
        setNewCourse(blankCourse);
        Swal.fire({ icon: 'success', title: 'Materia agregada', text: `"${newCourse.name}" se guardó correctamente.`, timer: 1800, showConfirmButton: false });
    };

    const handleDelete = async (type, id) => {
        const isTeacher = type === 'teachers';
        const item = isTeacher ? teachers.find(t => t.id === id) : courses.find(c => c.id === id);
        const itemName = item?.name || (isTeacher ? 'este profesor' : 'esta materia');
        const itemType = isTeacher ? 'profesor' : 'materia';

        const result = await Swal.fire({
            title: '¿Confirmar eliminación?',
            text: `Se eliminará ${itemType}: "${itemName}"`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#b91c1c',
            cancelButtonColor: '#536662',
            confirmButtonText: 'Sí, eliminar',
            cancelButtonText: 'Cancelar',
        });
        if (!result.isConfirmed) return;

        if (isTeacher) {
            const updated = teachers.filter(t => t.id !== id);
            const updatedCourses = setTeacherCourses(courses, id, []);
            storage.setTeachers(updated);
            setTeachers(updated);
            storage.setCourses(updatedCourses);
            setCourses(updatedCourses);
        } else {
            const updated = courses.filter(c => c.id !== id);
            storage.setCourses(updated);
            setCourses(updated);
        }
        Swal.fire({ icon: 'success', title: 'Eliminado', text: `"${itemName}" ha sido eliminado.`, timer: 1600, showConfirmButton: false });
    };

    const handleEditTeacher = (teacher) => {
        const assignedCourseIds = courses.filter(c => courseTeachers(c).includes(teacher.id)).map(c => c.id);
        setEditingTeacher({ ...teacher, assignedCourses: assignedCourseIds, available_slots: undefined,
            availability: availabilityFromSlots(getTeacherSlots(teacher)) });
        setShowTeacherModal(true);
    };

    const handleSaveTeacher = () => {
        if (!validateTeacher(editingTeacher, true)) return;
        const updatedTeachers = teachers.map(t => t.id === editingTeacher.id ? {
            ...editingTeacher,
            name: editingTeacher.name.trim(),
            assignedCourses: undefined,
        } : t);
        const updatedCourses = setTeacherCourses(courses, editingTeacher.id, editingTeacher.assignedCourses);
        storage.setTeachers(updatedTeachers);
        setTeachers(updatedTeachers);
        storage.setCourses(updatedCourses);
        setCourses(updatedCourses);
        setEditingTeacher(null);
        setShowTeacherModal(false);
        Swal.fire({ icon: 'success', title: 'Profesor actualizado', text: 'Los cambios han sido guardados.', timer: 1600, showConfirmButton: false });
    };

    const handleEditCourse = (course) => {
        setEditingCourse({ ...course, weekly_sessions: course.weekly_sessions ?? course.duration ?? 1 });
        setShowCourseModal(true);
    };

    const handleSaveCourse = () => {
        if (!validateCourse(editingCourse)) return;
        const updated = courses.map(c => c.id === editingCourse.id ? courseRecord({ ...editingCourse, name: editingCourse.name.trim() }) : c);
        storage.setCourses(updated);
        setCourses(updated);
        setEditingCourse(null);
        setShowCourseModal(false);
        Swal.fire({ icon: 'success', title: 'Materia actualizada', text: 'Los cambios han sido guardados.', timer: 1600, showConfirmButton: false });
    };

    const handleCancelEdit = () => {
        setEditingTeacher(null);
        setEditingCourse(null);
        setShowTeacherModal(false);
        setShowCourseModal(false);
    };

    const handleResetCourses = async () => {
        const result = await Swal.fire({
            title: '¿Cargar materias predefinidas?',
            text: 'Se restaurará el mapa curricular ITI 2024 conservando tus asignaciones compatibles.',
            icon: 'question',
            showCancelButton: true,
            confirmButtonColor: '#146759',
            cancelButtonColor: '#536662',
            confirmButtonText: 'Sí, restaurar',
            cancelButtonText: 'Cancelar',
        });
        if (!result.isConfirmed) return;
        const current = new Map(courses.flatMap(course => {
            const preset = findPresetCourse(course);
            return preset ? [[preset.id, course]] : [];
        }));
        const updatedCourses = withDefaultTeachers(INITIAL_COURSES, teachers).map(course => {
            const existing = current.get(course.id);
            return existing ? withCourseTeachers({ ...course, group_teachers: existing.group_teachers }, courseTeachers(existing)) : course;
        });
        storage.setCourses(updatedCourses);
        setCourses(updatedCourses);
        Swal.fire({ icon: 'success', title: 'Materias restauradas', text: 'Se cargaron las materias del plan de estudios.', timer: 1600, showConfirmButton: false });
    };

    const handleResetTeachers = async () => {
        const result = await Swal.fire({
            title: '¿Cargar profesores predefinidos?',
            text: 'Esto reemplazará la lista de profesores y las asignaciones con las del catálogo inicial.',
            icon: 'question',
            showCancelButton: true,
            confirmButtonColor: '#146759',
            cancelButtonColor: '#536662',
            confirmButtonText: 'Sí, restaurar',
            cancelButtonText: 'Cancelar',
        });
        if (!result.isConfirmed) return;
        const defaults = balancedTeachers();
        storage.setTeachers(defaults);
        setTeachers(defaults);
        const updatedCourses = withDefaultTeachers(courses, defaults);
        storage.setCourses(updatedCourses);
        setCourses(updatedCourses);
        Swal.fire({ icon: 'success', title: 'Profesores restaurados', text: 'Se cargaron los profesores predefinidos.', timer: 1600, showConfirmButton: false });
    };

    return (
        <section className="panel data-manager">
            <div className="panel-toolbar data-toolbar">
                <div className="view-tabs" role="tablist" aria-label="Catálogos de datos propios">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'teachers'}
                        onClick={() => setActiveTab('teachers')}
                        className={`view-tab ${activeTab === 'teachers' ? 'selected' : ''}`}
                    >
                        <Users size={16} /> Profesores ({teachers.length})
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'courses'}
                        onClick={() => setActiveTab('courses')}
                        className={`view-tab ${activeTab === 'courses' ? 'selected' : ''}`}
                    >
                        <BookOpen size={16} /> Materias ({courses.length})
                    </button>
                </div>
            </div>

            <div className="data-tab-body">
                {activeTab === 'teachers' && (
                    <div className="data-section">
                        <div className="data-form-card">
                            <div className="data-form-header">
                                <h3>Agregar profesor</h3>
                                <button type="button" onClick={handleResetTeachers} className="action secondary">
                                    <RefreshCw size={15} /> Predefinidos
                                </button>
                            </div>
                            <div className="data-form-row">
                                <input
                                    type="text"
                                    placeholder="Nombre completo del docente"
                                    className="data-input flex-grow"
                                    value={newTeacher.name}
                                    onChange={e => setNewTeacher({ ...newTeacher, name: e.target.value })}
                                />
                                <button type="button" onClick={handleAddTeacher} className="action primary">
                                    <Plus size={16} /> Agregar profesor
                                </button>
                            </div>

                            <details className="data-subfold">
                                <summary>Materias que imparte ({newTeacher.assignedCourses.length} seleccionadas)</summary>
                                <p className="teaching-hint">Varios profesores pueden compartir una materia; en Materias puedes elegir el docente por grupo.</p>
                                <div className="checkbox-scroll-grid">
                                    {courses.length === 0 ? (
                                        <p className="empty-hint">No hay materias disponibles.</p>
                                    ) : courses.map(course => (
                                        <label key={course.id} className="checkbox-pill">
                                            <input
                                                type="checkbox"
                                                checked={newTeacher.assignedCourses?.includes(course.id)}
                                                onChange={(e) => {
                                                    const current = newTeacher.assignedCourses || [];
                                                    setNewTeacher({
                                                        ...newTeacher,
                                                        assignedCourses: e.target.checked
                                                            ? [...current, course.id]
                                                            : current.filter(id => id !== course.id),
                                                    });
                                                }}
                                            />
                                            <span>{course.name} <small>({course.cuatrimestre}°)</small></span>
                                        </label>
                                    ))}
                                </div>
                            </details>

                            <div className="data-availability-toggle">
                                <button type="button" className="action secondary" onClick={() => setShowAvailability(prev => !prev)}>
                                    {showAvailability ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                                    <span>{showAvailability ? 'Ocultar cuadrícula de disponibilidad' : 'Configurar disponibilidad horaria'}</span>
                                </button>
                                {showAvailability && (
                                    <div className="mt-3">
                                        <AvailabilityGrid
                                            availability={newTeacher.availability}
                                            onChange={(availability) => setNewTeacher({ ...newTeacher, availability })}
                                        />
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="catalog-toolbar">
                            <p>Mostrando {displayedTeachers.length} de {teachers.length} docentes registrados.</p>
                            <label className="graph-search-field">
                                <Search size={15} aria-hidden="true" />
                                <input
                                    type="search"
                                    placeholder="Buscar docente o materia…"
                                    value={teacherSearch}
                                    onChange={e => setTeacherSearch(e.target.value)}
                                    aria-label="Buscar profesor"
                                />
                            </label>
                        </div>

                        <div className="table-scroll">
                            <table className="audit-table data-table">
                                <thead>
                                    <tr>
                                        <th>ID</th>
                                        <th>Nombre</th>
                                        <th>Materias asignadas</th>
                                        <th>Disponibilidad</th>
                                        <th>Acciones</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {displayedTeachers.map(t => {
                                        const assigned = courses.filter(course => courseTeachers(course).includes(t.id));
                                        const hours = countTeacherHours(t);
                                        return (
                                            <tr key={t.id}>
                                                <td className="num-col">{t.id}</td>
                                                <th>{t.name}</th>
                                                <td>
                                                    <div className="tag-list">
                                                        {assigned.length ? assigned.map(course => (
                                                            <span key={course.id} className="tag-chip">
                                                                {course.name} · {course.cuatrimestre}°
                                                            </span>
                                                        )) : <span className="muted-tag">Sin materias</span>}
                                                    </div>
                                                </td>
                                                <td>
                                                    <span className={`hours-pill ${hours === 0 ? 'empty' : 'ok'}`}>
                                                        {hours === 0 ? '0 h (sin horario)' : `${hours} h/sem`}
                                                    </span>
                                                </td>
                                                <td>
                                                    <div className="row-actions">
                                                        <button type="button" aria-label={`Editar profesor ${t.name}`} onClick={() => handleEditTeacher(t)} className="icon-action edit">
                                                            <Edit2 size={16} />
                                                        </button>
                                                        <button type="button" aria-label={`Eliminar profesor ${t.name}`} onClick={() => handleDelete('teachers', t.id)} className="icon-action delete">
                                                            <Trash2 size={16} />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {activeTab === 'courses' && (
                    <div className="data-section">
                        <div className="data-form-card">
                            <div className="data-form-header">
                                <h3>Agregar materia</h3>
                                <button type="button" onClick={handleResetCourses} className="action secondary">
                                    <RefreshCw size={15} /> Plan ITI 2024
                                </button>
                            </div>
                            <div className="data-form-row">
                                <input
                                    type="text"
                                    placeholder="Nombre de la materia"
                                    className="data-input flex-grow"
                                    value={newCourse.name}
                                    onChange={e => setNewCourse({ ...newCourse, name: e.target.value })}
                                />
                                <select
                                    className="data-input"
                                    value={newCourse.cuatrimestre}
                                    onChange={e => setNewCourse({ ...newCourse, cuatrimestre: e.target.value })}
                                >
                                    <option value="">Cuatrimestre</option>
                                    {ACADEMIC_TERMS.map(c => <option key={c} value={c}>{c}° Cuatrimestre</option>)}
                                </select>
                                <input
                                    type="number"
                                    min="1"
                                    max="70"
                                    placeholder="Sesiones/sem"
                                    className="data-input narrow"
                                    value={newCourse.weekly_sessions}
                                    onChange={e => setNewCourse({ ...newCourse, weekly_sessions: e.target.value })}
                                />
                                <input
                                    type="number"
                                    min="1"
                                    max={Math.min(14, Number(newCourse.weekly_sessions) || 14)}
                                    placeholder="Máx/día"
                                    title="Máximo de sesiones por día (opcional)"
                                    className="data-input narrow"
                                    value={newCourse.max_per_day ?? ''}
                                    onChange={e => setNewCourse({ ...newCourse, max_per_day: e.target.value })}
                                />
                                <button type="button" onClick={handleAddCourse} className="action primary">
                                    <Plus size={16} /> Agregar
                                </button>
                            </div>
                            <CourseTeachers course={newCourse} teachers={teachers} groupCounts={groupCounts} onChange={setNewCourse} />
                        </div>

                        <div className="catalog-toolbar">
                            <div>
                                <h3>Catálogo de materias</h3>
                                <p>Plan ITI de septiembre de 2024 · {TERM_WEEKS} semanas por cuatrimestre.</p>
                            </div>
                            <div className="catalog-filters">
                                <label className="graph-search-field">
                                    <Search size={15} aria-hidden="true" />
                                    <input
                                        type="search"
                                        placeholder="Buscar materia…"
                                        value={courseSearch}
                                        onChange={e => setCourseSearch(e.target.value)}
                                        aria-label="Buscar materia"
                                    />
                                </label>
                                <label className="field-inline">
                                    Cuatrimestre
                                    <select value={catalogTerm} onChange={event => setCatalogTerm(event.target.value)}>
                                        <option value="">Todos</option>
                                        {ACADEMIC_TERMS.map(term => <option key={term} value={term}>{term}°</option>)}
                                    </select>
                                </label>
                            </div>
                        </div>

                        <div className="table-scroll">
                            <table className="audit-table data-table catalog-table">
                                <thead>
                                    <tr>
                                        <th>ID</th>
                                        <th>Materia</th>
                                        <th>Cuatrimestre</th>
                                        <th>Plan</th>
                                        <th>Sesiones/sem</th>
                                        <th>Docentes</th>
                                        <th>Acciones</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {displayedCourses.map(c => {
                                        const assignedNames = courseTeachers(c).map(id => teachers.find(t => t.id === id)?.name).filter(Boolean);
                                        return (
                                            <tr key={c.id}>
                                                <td className="num-col">{c.id}</td>
                                                <th>{c.name}</th>
                                                <td><span className="term-pill">{c.cuatrimestre}° Cuat.</span></td>
                                                <td>{c.curriculum_hours != null ? `${c.curriculum_hours} h` : '—'}</td>
                                                <td>{c.weekly_sessions || c.duration || 1} ses.</td>
                                                <td>
                                                    {assignedNames.length
                                                        ? assignedNames.join(', ')
                                                        : <span className="hours-pill empty">Por asignar</span>}
                                                </td>
                                                <td>
                                                    <div className="row-actions">
                                                        <button type="button" aria-label={`Editar materia ${c.name}`} onClick={() => handleEditCourse(c)} className="icon-action edit">
                                                            <Edit2 size={16} />
                                                        </button>
                                                        <button type="button" aria-label={`Eliminar materia ${c.name}`} onClick={() => handleDelete('courses', c.id)} className="icon-action delete">
                                                            <Trash2 size={16} />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                        {displayedCourses.length === 0 && <p className="empty-hint">No hay materias en esta selección.</p>}
                    </div>
                )}
            </div>

            <Modal isOpen={showTeacherModal} onClose={handleCancelEdit} title="Editar profesor">
                {editingTeacher && (
                    <div className="modal-stack">
                        <label className="modal-field">
                            <span>Nombre</span>
                            <input
                                type="text"
                                className="data-input"
                                value={editingTeacher.name}
                                onChange={e => setEditingTeacher({ ...editingTeacher, name: e.target.value })}
                            />
                        </label>
                        <div className="modal-field">
                            <span>Materias asignadas</span>
                            <div className="checkbox-scroll-grid">
                                {courses.length === 0 ? (
                                    <p className="empty-hint">No hay materias disponibles.</p>
                                ) : courses.map(course => (
                                    <label key={course.id} className="checkbox-pill">
                                        <input
                                            type="checkbox"
                                            checked={editingTeacher.assignedCourses?.includes(course.id)}
                                            onChange={(e) => {
                                                const current = editingTeacher.assignedCourses || [];
                                                setEditingTeacher({
                                                    ...editingTeacher,
                                                    assignedCourses: e.target.checked
                                                        ? [...current, course.id]
                                                        : current.filter(id => id !== course.id),
                                                });
                                            }}
                                        />
                                        <span>{course.name} <small>({course.cuatrimestre}°)</small></span>
                                    </label>
                                ))}
                            </div>
                        </div>
                        <AvailabilityGrid
                            availability={editingTeacher.availability}
                            onChange={(availability) => setEditingTeacher({ ...editingTeacher, availability })}
                        />
                        <div className="modal-actions">
                            <button type="button" onClick={handleSaveTeacher} className="action primary">Guardar cambios</button>
                            <button type="button" onClick={handleCancelEdit} className="action secondary">Cancelar</button>
                        </div>
                    </div>
                )}
            </Modal>

            <Modal isOpen={showCourseModal} onClose={handleCancelEdit} title="Editar materia">
                {editingCourse && (
                    <div className="modal-stack">
                        <label className="modal-field">
                            <span>Nombre de la materia</span>
                            <input
                                type="text"
                                className="data-input"
                                value={editingCourse.name}
                                onChange={e => setEditingCourse({ ...editingCourse, name: e.target.value })}
                            />
                        </label>
                        <div className="modal-two-cols">
                            <label className="modal-field">
                                <span>Cuatrimestre</span>
                                <select
                                    className="data-input"
                                    value={editingCourse.cuatrimestre}
                                    onChange={e => setEditingCourse({ ...editingCourse, cuatrimestre: e.target.value })}
                                >
                                    <option value="">Seleccionar</option>
                                    {ACADEMIC_TERMS.map(c => <option key={c} value={c}>{c}° Cuatrimestre</option>)}
                                </select>
                            </label>
                            <label className="modal-field">
                                <span>Sesiones por semana</span>
                                <input
                                    type="number"
                                    className="data-input"
                                    value={editingCourse.weekly_sessions || editingCourse.duration || ''}
                                    onChange={e => setEditingCourse({ ...editingCourse, weekly_sessions: e.target.value })}
                                />
                            </label>
                        </div>
                        <CourseTeachers course={editingCourse} teachers={teachers} groupCounts={groupCounts} onChange={setEditingCourse} />
                        <label className="course-limit">
                            Máximo por día
                            <input
                                type="number"
                                min="1"
                                max={Math.min(14, Number(editingCourse.weekly_sessions) || 14)}
                                value={editingCourse.max_per_day ?? ''}
                                placeholder="Sin límite adicional"
                                onChange={e => setEditingCourse({ ...editingCourse, max_per_day: e.target.value })}
                            />
                            <small>Déjalo vacío para permitir varias sesiones del mismo grupo en un día según la disponibilidad docente.</small>
                        </label>
                        <div className="modal-actions">
                            <button type="button" onClick={handleSaveCourse} className="action primary">Guardar cambios</button>
                            <button type="button" onClick={handleCancelEdit} className="action secondary">Cancelar</button>
                        </div>
                    </div>
                )}
            </Modal>
        </section>
    );
};

const Modal = ({ isOpen, onClose, title, children }) => {
    useEffect(() => {
        if (!isOpen) return undefined;
        const onKey = (event) => {
            if (event.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isOpen, onClose]);

    if (!isOpen) return null;
    return (
        <div className="modal-backdrop" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="modal-dialog" role="dialog" aria-modal="true" aria-label={title}>
                <div className="modal-header">
                    <h3>{title}</h3>
                    <button type="button" onClick={onClose} className="icon-button" aria-label="Cerrar diálogo">
                        <X size={20} />
                    </button>
                </div>
                <div className="modal-body">{children}</div>
            </div>
        </div>
    );
};

export default Data;
