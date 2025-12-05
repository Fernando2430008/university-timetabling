import React, { useState, useEffect, useRef } from 'react';
import { storage } from '../utils/storage';
import { Plus, Trash2, Edit2, X } from 'lucide-react';
import AvailabilityGrid from '../components/AvailabilityGrid';
import Swal from 'sweetalert2';

const Data = () => {
    const [activeTab, setActiveTab] = useState('teachers');
    const [teachers, setTeachers] = useState([]);
    const [rooms, setRooms] = useState([]);
    const [courses, setCourses] = useState([]);
    const [students, setStudents] = useState({});

    // Cuatrimestres disponibles
    const cuatrimestres = Array.from({ length: 10 }, (_, i) => i + 1);

    // Form states
    const [newTeacher, setNewTeacher] = useState({ name: '', subjects: [], availability: {} });
    const [newRoom, setNewRoom] = useState({ name: '', capacity: '' });
    const [newCourse, setNewCourse] = useState({ name: '', teacher_id: '', room_id: '', cuatrimestre: '', weekly_sessions: '' });

    // Edit states
    const [editingTeacher, setEditingTeacher] = useState(null);
    const [editingRoom, setEditingRoom] = useState(null);
    const [editingCourse, setEditingCourse] = useState(null);

    // Modal visibility states
    const [showTeacherModal, setShowTeacherModal] = useState(false);
    const [showRoomModal, setShowRoomModal] = useState(false);
    const [showCourseModal, setShowCourseModal] = useState(false);

    // Subject input state
    const [subjectInput, setSubjectInput] = useState('');

    // Ref for subject input to maintain focus
    const subjectInputRef = useRef(null);

    // Función para generar el siguiente ID automáticamente
    const getNextId = (items) => {
        if (items.length === 0) return 1;
        const maxId = Math.max(...items.map(item => item.id));
        return maxId + 1;
    };

    useEffect(() => {
        refreshData();
    }, []);

    const refreshData = () => {
        setTeachers(storage.getTeachers());
        setRooms(storage.getRooms());
        setCourses(storage.getCourses());
        setStudents(storage.getStudents());
    };

    // Guardar cambios en alumnos por cuatrimestre
    const handleStudentChange = (cuatrimestre, value) => {
        const newStudents = { ...students, [cuatrimestre]: parseInt(value) || 0 };
        setStudents(newStudents);
        storage.setStudents(newStudents);
    };

    // Validation functions
    const validateTeacher = (teacher, isEdit = false) => {
        // Required fields
        if (!teacher.name) {
            Swal.fire({
                icon: 'error',
                title: 'Campos Requeridos',
                text: 'El nombre es obligatorio'
            });
            return false;
        }

        // Check duplicate name (case-insensitive)
        const duplicateName = teachers.find(t =>
            t.name.toLowerCase().trim() === teacher.name.toLowerCase().trim() &&
            (!isEdit || t.id !== teacher.id)
        );
        if (duplicateName) {
            Swal.fire({
                icon: 'error',
                title: 'Nombre Duplicado',
                text: `Ya existe un profesor con el nombre "${teacher.name}"`
            });
            return false;
        }

        // Validate at least one subject
        if (!teacher.subjects || teacher.subjects.length === 0) {
            Swal.fire({
                icon: 'warning',
                title: 'Sin Materias',
                text: 'Debes agregar al menos una materia al profesor'
            });
            return false;
        }

        return true;
    };

    const validateRoom = (room, isEdit = false) => {
        // Required fields
        if (!room.name || !room.capacity) {
            Swal.fire({
                icon: 'error',
                title: 'Campos Requeridos',
                text: 'El nombre y capacidad son obligatorios'
            });
            return false;
        }

        // Validate capacity is positive
        const capacity = parseInt(room.capacity);
        if (capacity <= 0 || isNaN(capacity)) {
            Swal.fire({
                icon: 'error',
                title: 'Capacidad Inválida',
                text: 'La capacidad debe ser un número positivo'
            });
            return false;
        }

        // Check duplicate name (case-insensitive)
        const duplicateName = rooms.find(r =>
            r.name.toLowerCase().trim() === room.name.toLowerCase().trim() &&
            (!isEdit || r.id !== room.id)
        );
        if (duplicateName) {
            Swal.fire({
                icon: 'error',
                title: 'Nombre Duplicado',
                text: `Ya existe un aula con el nombre "${room.name}"`
            });
            return false;
        }

        return true;
    };

    const validateCourse = (course, isEdit = false) => {
        // Required fields
        if (!course.name || !course.teacher_id || !course.room_id || !course.cuatrimestre || !course.weekly_sessions) {
            Swal.fire({
                icon: 'error',
                title: 'Campos Requeridos',
                text: 'Todos los campos son obligatorios'
            });
            return false;
        }

        // Validate cuatrimestre is valid
        const cuatrimestre = parseInt(course.cuatrimestre);
        if (cuatrimestre < 1 || cuatrimestre > 10 || isNaN(cuatrimestre)) {
            Swal.fire({
                icon: 'error',
                title: 'Cuatrimestre Inválido',
                text: 'El cuatrimestre debe estar entre 1 y 10'
            });
            return false;
        }

        // Validate weekly_sessions is positive
        const weeklySessions = parseInt(course.weekly_sessions);
        if (weeklySessions <= 0 || isNaN(weeklySessions)) {
            Swal.fire({
                icon: 'error',
                title: 'Sesiones Semanales Inválidas',
                text: 'Las sesiones por semana deben ser mayor a 0'
            });
            return false;
        }

        // Validate not more than 5 sessions per week (Mon-Fri)
        if (weeklySessions > 5) {
            Swal.fire({
                icon: 'warning',
                title: 'Muchas Sesiones',
                text: `${weeklySessions} sesiones por semana puede ser difícil de distribuir (máx recomendado: 5)`,
                confirmButtonText: 'Continuar de todos modos'
            });
        }

        return true;
    };

    const handleAddTeacher = () => {
        if (!validateTeacher(newTeacher, false)) return;

        const newId = getNextId(teachers);
        const updated = [...teachers, {
            ...newTeacher,
            id: newId,
            subjects: newTeacher.subjects || [],
            availability: newTeacher.availability || {}
        }];
        storage.setTeachers(updated);
        setTeachers(updated);
        setNewTeacher({ name: '', subjects: [], availability: {} });
        setSubjectInput('');

        Swal.fire({
            icon: 'success',
            title: '¡Profesor Agregado!',
            text: `El profesor "${newTeacher.name}" ha sido agregado exitosamente`,
            timer: 2000,
            showConfirmButton: false
        });
    };

    const handleAddRoom = () => {
        if (!validateRoom(newRoom, false)) return;

        const newId = getNextId(rooms);
        const updated = [...rooms, { ...newRoom, id: newId, capacity: parseInt(newRoom.capacity) }];
        storage.setRooms(updated);
        setRooms(updated);
        setNewRoom({ name: '', capacity: '' });

        Swal.fire({
            icon: 'success',
            title: '¡Aula Agregada!',
            text: `El aula "${newRoom.name}" ha sido agregada exitosamente`,
            timer: 2000,
            showConfirmButton: false
        });
    };

    const handleAddCourse = () => {
        if (!validateCourse(newCourse, false)) return;

        const newId = getNextId(courses);
        const updated = [...courses, {
            ...newCourse,
            id: newId,
            teacher_id: parseInt(newCourse.teacher_id),
            room_id: parseInt(newCourse.room_id),
            cuatrimestre: parseInt(newCourse.cuatrimestre),
            weekly_sessions: parseInt(newCourse.weekly_sessions)
        }];
        storage.setCourses(updated);
        setCourses(updated);
        setNewCourse({ name: '', teacher_id: '', room_id: '', cuatrimestre: '', weekly_sessions: '' });

        Swal.fire({
            icon: 'success',
            title: '¡Materia Agregada!',
            text: `La materia "${newCourse.name}" ha sido agregada exitosamente`,
            timer: 2000,
            showConfirmButton: false
        });
    };

    // Handle teacher selection in course form
    const handleTeacherSelect = (teacherId, isEditing = false) => {
        const teacher = teachers.find(t => t.id === parseInt(teacherId));
        if (isEditing && editingCourse) {
            setEditingCourse({ ...editingCourse, teacher_id: teacherId });
        } else {
            setNewCourse({ ...newCourse, teacher_id: teacherId });
        }
        // Teacher data is now available through the teacher object if needed
    };

    const handleDelete = async (type, id) => {
        let itemName = '';
        let itemType = '';

        if (type === 'teachers') {
            const teacher = teachers.find(t => t.id === id);
            itemName = teacher?.name || 'este profesor';
            itemType = 'Profesor';
        } else if (type === 'rooms') {
            const room = rooms.find(r => r.id === id);
            itemName = room?.name || 'esta aula';
            itemType = 'Aula';
        } else if (type === 'courses') {
            const course = courses.find(c => c.id === id);
            itemName = course?.name || 'esta materia';
            itemType = 'Materia';
        }

        const result = await Swal.fire({
            title: '¿Estás seguro?',
            text: `Se eliminará ${itemType.toLowerCase()}: "${itemName}"`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#d33',
            cancelButtonColor: '#3085d6',
            confirmButtonText: 'Sí, eliminar',
            cancelButtonText: 'Cancelar'
        });

        if (!result.isConfirmed) return;

        if (type === 'teachers') {
            const updated = teachers.filter(t => t.id !== id);
            storage.setTeachers(updated);
            setTeachers(updated);
        } else if (type === 'rooms') {
            const updated = rooms.filter(r => r.id !== id);
            storage.setRooms(updated);
            setRooms(updated);
        } else if (type === 'courses') {
            const updated = courses.filter(c => c.id !== id);
            storage.setCourses(updated);
            setCourses(updated);
        }

        Swal.fire({
            icon: 'success',
            title: '¡Eliminado!',
            text: `${itemType} "${itemName}" ha sido eliminado exitosamente`,
            timer: 2000,
            showConfirmButton: false
        });
    };

    // Subject management helpers
    const handleAddSubject = (isEditing = false) => {
        const trimmedSubject = subjectInput.trim();
        if (!trimmedSubject) return;

        if (isEditing && editingTeacher) {
            const subjects = editingTeacher.subjects || [];
            if (!subjects.includes(trimmedSubject)) {
                setEditingTeacher({ ...editingTeacher, subjects: [...subjects, trimmedSubject] });
            }
        } else {
            const subjects = newTeacher.subjects || [];
            if (!subjects.includes(trimmedSubject)) {
                setNewTeacher({ ...newTeacher, subjects: [...subjects, trimmedSubject] });
            }
        }
        setSubjectInput('');
    };

    const handleRemoveSubject = (subject, isEditing = false) => {
        if (isEditing && editingTeacher) {
            const subjects = (editingTeacher.subjects || []).filter(s => s !== subject);
            setEditingTeacher({ ...editingTeacher, subjects });
        } else {
            const subjects = (newTeacher.subjects || []).filter(s => s !== subject);
            setNewTeacher({ ...newTeacher, subjects });
        }
    };

    // Edit handlers for teachers
    const handleEditTeacher = (teacher) => {
        setEditingTeacher({
            ...teacher,
            subjects: teacher.subjects || [],
            availability: teacher.availability || {}
        });
        setSubjectInput('');
        setShowTeacherModal(true);
    };

    const handleSaveTeacher = () => {
        if (!validateTeacher(editingTeacher, true)) return;

        const updated = teachers.map(t => t.id === editingTeacher.id ? editingTeacher : t);
        storage.setTeachers(updated);
        setTeachers(updated);
        setEditingTeacher(null);
        setShowTeacherModal(false);

        Swal.fire({
            icon: 'success',
            title: '¡Profesor Actualizado!',
            text: 'Los cambios han sido guardados exitosamente',
            timer: 2000,
            showConfirmButton: false
        });
    };

    // Edit handlers for rooms
    const handleEditRoom = (room) => {
        setEditingRoom({ ...room });
        setShowRoomModal(true);
    };

    const handleSaveRoom = () => {
        if (!validateRoom(editingRoom, true)) return;

        const updated = rooms.map(r => r.id === editingRoom.id ? { ...editingRoom, capacity: parseInt(editingRoom.capacity) } : r);
        storage.setRooms(updated);
        setRooms(updated);
        setEditingRoom(null);
        setShowRoomModal(false);

        Swal.fire({
            icon: 'success',
            title: '¡Aula Actualizada!',
            text: 'Los cambios han sido guardados exitosamente',
            timer: 2000,
            showConfirmButton: false
        });
    };

    // Edit handlers for courses
    const handleEditCourse = (course) => {
        setEditingCourse({ ...course });
        setShowCourseModal(true);
    };

    const handleSaveCourse = () => {
        if (!validateCourse(editingCourse, true)) return;

        const updated = courses.map(c => c.id === editingCourse.id ? {
            ...editingCourse,
            teacher_id: parseInt(editingCourse.teacher_id),
            room_id: parseInt(editingCourse.room_id),
            cuatrimestre: parseInt(editingCourse.cuatrimestre),
            weekly_sessions: parseInt(editingCourse.weekly_sessions)
        } : c);
        storage.setCourses(updated);
        setCourses(updated);
        setEditingCourse(null);
        setShowCourseModal(false);

        Swal.fire({
            icon: 'success',
            title: '¡Materia Actualizada!',
            text: 'Los cambios han sido guardados exitosamente',
            timer: 2000,
            showConfirmButton: false
        });
    };

    const handleCancelEdit = () => {
        setEditingTeacher(null);
        setEditingRoom(null);
        setEditingCourse(null);
        setShowTeacherModal(false);
        setShowRoomModal(false);
        setShowCourseModal(false);
        setSubjectInput('');
    };

    // Componente Modal reutilizable
    const Modal = ({ isOpen, onClose, title, children }) => {
        if (!isOpen) return null;
        return (
            <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
                    <div className="flex items-center justify-between p-4 border-b">
                        <h3 className="text-lg font-semibold text-gray-800">{title}</h3>
                        <button onClick={onClose} className="text-gray-500 hover:text-gray-700">
                            <X size={24} />
                        </button>
                    </div>
                    <div className="p-6">
                        {children}
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div className="p-8">
            <h2 className="text-2xl font-bold text-gray-800 mb-6">Gestión de Datos</h2>

            <div className="flex space-x-4 mb-6 border-b">
                {['teachers', 'courses', 'rooms', 'students'].map(tab => (
                    <button
                        key={tab}
                        onClick={() => setActiveTab(tab)}
                        className={`pb-2 px-4 capitalize font-medium ${activeTab === tab
                            ? 'border-b-2 border-blue-500 text-blue-600'
                            : 'text-gray-500 hover:text-gray-700'
                            }`}
                    >
                        {tab === 'teachers' ? 'Profesores' : tab === 'courses' ? 'Materias' : tab === 'rooms' ? 'Aulas' : 'Alumnos'}
                    </button>
                ))}
            </div>

            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                {activeTab === 'teachers' && (
                    <div>
                        {/* Add Teacher Form */}
                        <div className="mb-6 space-y-4">
                            <div className="flex gap-4">
                                <input
                                    type="text" placeholder="Nombre" className="border p-2 rounded flex-1"
                                    value={newTeacher.name} onChange={e => setNewTeacher({ ...newTeacher, name: e.target.value })}
                                />
                            </div>

                            {/* Subjects Input */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Materias</label>
                                <div className="flex gap-2 mb-2">
                                    <input
                                        ref={subjectInputRef}
                                        type="text"
                                        placeholder="Agregar materia"
                                        className="border p-2 rounded flex-1"
                                        value={subjectInput}
                                        onChange={e => setSubjectInput(e.target.value)}
                                        onKeyPress={e => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault();
                                                handleAddSubject(false);
                                                setTimeout(() => subjectInputRef.current?.focus(), 0);
                                            }
                                        }}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => {
                                            handleAddSubject(false);
                                            setTimeout(() => subjectInputRef.current?.focus(), 0);
                                        }}
                                        className="bg-gray-500 text-white px-4 py-2 rounded hover:bg-gray-600"
                                    >
                                        + Materia
                                    </button>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {(newTeacher.subjects || []).map((subject, idx) => (
                                        <span key={idx} className="bg-blue-100 text-blue-800 px-3 py-1 rounded-full text-sm flex items-center gap-2">
                                            {subject}
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveSubject(subject, false)}
                                                className="text-blue-600 hover:text-blue-800 font-bold"
                                            >
                                                ×
                                            </button>
                                        </span>
                                    ))}
                                </div>
                            </div>

                            {/* Availability Grid */}
                            <AvailabilityGrid
                                availability={newTeacher.availability}
                                onChange={(availability) => setNewTeacher({ ...newTeacher, availability })}
                            />

                            <button onClick={handleAddTeacher} className="bg-blue-500 text-white px-4 py-2 rounded flex items-center hover:bg-blue-600">
                                <Plus size={18} className="mr-2" /> Agregar Profesor
                            </button>
                        </div>
                        <table className="w-full">
                            <thead>
                                <tr className="text-left text-gray-500 border-b">
                                    <th className="pb-2">ID</th>
                                    <th className="pb-2">Nombre</th>
                                    <th className="pb-2">Materias</th>
                                    <th className="pb-2">Disponibilidad</th>
                                    <th className="pb-2">Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                {teachers.map(t => (
                                    <tr key={t.id} className="border-b last:border-0">
                                        <td className="py-3">{t.id}</td>
                                        <td className="py-3">{t.name}</td>
                                        <td className="py-3">
                                            <div className="flex flex-wrap gap-1">
                                                {(t.subjects || []).map((subject, idx) => (
                                                    <span key={idx} className="bg-blue-100 text-blue-800 px-2 py-1 rounded-full text-xs">
                                                        {subject}
                                                    </span>
                                                ))}
                                            </div>
                                        </td>
                                        <td className="py-3">
                                            <div className="text-xs text-gray-600">
                                                {Object.keys(t.availability || {}).length > 0 ? (
                                                    <span className="text-green-600">✓ Configurado</span>
                                                ) : (
                                                    <span className="text-gray-400">Sin configurar</span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="py-3">
                                            <div className="flex gap-2">
                                                <button onClick={() => handleEditTeacher(t)} className="text-blue-500 hover:text-blue-700">
                                                    <Edit2 size={18} />
                                                </button>
                                                <button onClick={() => handleDelete('teachers', t.id)} className="text-red-500 hover:text-red-700">
                                                    <Trash2 size={18} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {activeTab === 'rooms' && (
                    <div>
                        <div className="flex gap-4 mb-6">
                            <input
                                type="text" placeholder="Nombre" className="border p-2 rounded flex-1"
                                value={newRoom.name} onChange={e => setNewRoom({ ...newRoom, name: e.target.value })}
                            />
                            <input
                                type="number" placeholder="Capacidad" className="border p-2 rounded w-32"
                                value={newRoom.capacity} onChange={e => setNewRoom({ ...newRoom, capacity: e.target.value })}
                            />
                            <button onClick={handleAddRoom} className="bg-blue-500 text-white px-4 py-2 rounded flex items-center">
                                <Plus size={18} className="mr-2" /> Agregar
                            </button>
                        </div>
                        <table className="w-full">
                            <thead>
                                <tr className="text-left text-gray-500 border-b">
                                    <th className="pb-2">ID</th>
                                    <th className="pb-2">Nombre</th>
                                    <th className="pb-2">Capacidad</th>
                                    <th className="pb-2">Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rooms.map(r => (
                                    <tr key={r.id} className="border-b last:border-0">
                                        <td className="py-3">{r.id}</td>
                                        <td className="py-3">{r.name}</td>
                                        <td className="py-3">{r.capacity}</td>
                                        <td className="py-3">
                                            <div className="flex gap-2">
                                                <button onClick={() => handleEditRoom(r)} className="text-blue-500 hover:text-blue-700">
                                                    <Edit2 size={18} />
                                                </button>
                                                <button onClick={() => handleDelete('rooms', r.id)} className="text-red-500 hover:text-red-700">
                                                    <Trash2 size={18} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {activeTab === 'students' && (
                    <div>
                        <h3 className="text-lg font-semibold text-gray-800 mb-4">Alumnos por Cuatrimestre</h3>
                        <p className="text-gray-600 mb-6">Ingresa la cantidad de alumnos registrados en cada cuatrimestre. Esta información se utilizará para generar los horarios.</p>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                            {cuatrimestres.map(cuatrimestre => (
                                <div key={cuatrimestre} className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                                    <label className="block text-sm font-medium text-gray-700 mb-2">
                                        Cuatrimestre {cuatrimestre}
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        className="border p-2 rounded w-full text-center text-lg font-semibold"
                                        value={students[cuatrimestre] || 0}
                                        onChange={e => handleStudentChange(cuatrimestre, e.target.value)}
                                    />
                                    <p className="text-xs text-gray-500 mt-1 text-center">alumnos</p>
                                </div>
                            ))}
                        </div>
                        <div className="mt-6 p-4 bg-blue-50 rounded-lg border border-blue-200">
                            <div className="flex justify-between items-center">
                                <span className="font-medium text-blue-800">Total de Alumnos:</span>
                                <span className="text-2xl font-bold text-blue-600">
                                    {Object.values(students).reduce((sum, val) => sum + (parseInt(val) || 0), 0)}
                                </span>
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === 'courses' && (
                    <div>
                        <div className="flex gap-4 mb-6 flex-wrap">
                            <input
                                type="text" placeholder="Nombre de la Materia" className="border p-2 rounded flex-1"
                                value={newCourse.name} onChange={e => setNewCourse({ ...newCourse, name: e.target.value })}
                            />
                            <select
                                className="border p-2 rounded"
                                value={newCourse.teacher_id}
                                onChange={e => handleTeacherSelect(e.target.value, false)}
                            >
                                <option value="">Profesor</option>
                                {teachers.map(t => (
                                    <option key={t.id} value={t.id}>
                                        {t.name}
                                    </option>
                                ))}
                            </select>
                            <select
                                className="border p-2 rounded"
                                value={newCourse.room_id}
                                onChange={e => setNewCourse({ ...newCourse, room_id: e.target.value })}
                            >
                                <option value="">Aula</option>
                                {rooms.map(r => (
                                    <option key={r.id} value={r.id}>
                                        {r.name}
                                    </option>
                                ))}
                            </select>
                            <select
                                className="border p-2 rounded"
                                value={newCourse.cuatrimestre}
                                onChange={e => setNewCourse({ ...newCourse, cuatrimestre: e.target.value })}
                            >
                                <option value="">Cuatrimestre</option>
                                {cuatrimestres.map(c => (
                                    <option key={c} value={c}>
                                        {c}° Cuatrimestre
                                    </option>
                                ))}
                            </select>
                            <input
                                type="number" placeholder="Sesiones/semana" className="border p-2 rounded w-32"
                                value={newCourse.weekly_sessions} onChange={e => setNewCourse({ ...newCourse, weekly_sessions: e.target.value })}
                            />
                            <button onClick={handleAddCourse} className="bg-blue-500 text-white px-4 py-2 rounded flex items-center">
                                <Plus size={18} className="mr-2" /> Agregar
                            </button>
                        </div>
                        <table className="w-full">
                            <thead>
                                <tr className="text-left text-gray-500 border-b">
                                    <th className="pb-2">ID</th>
                                    <th className="pb-2">Materia</th>
                                    <th className="pb-2">Profesor</th>
                                    <th className="pb-2">Aula</th>
                                    <th className="pb-2">Cuatrimestre</th>
                                    <th className="pb-2">Alumnos</th>
                                    <th className="pb-2">Sesiones/Semana</th>
                                    <th className="pb-2">Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                {courses.map(c => (
                                    <tr key={c.id} className="border-b last:border-0">
                                        <td className="py-3">{c.id}</td>
                                        <td className="py-3 font-medium">{c.name}</td>
                                        <td className="py-3">{teachers.find(t => t.id === c.teacher_id)?.name || c.teacher_id}</td>
                                        <td className="py-3">{rooms.find(r => r.id === c.room_id)?.name || 'Sin aula'}</td>
                                        <td className="py-3">
                                            <span className="bg-purple-100 text-purple-800 px-3 py-1 rounded-full text-sm">
                                                {c.cuatrimestre}° Cuatrimestre
                                            </span>
                                        </td>
                                        <td className="py-3">
                                            <span className="text-gray-600">
                                                {students[c.cuatrimestre] || 0} alumnos
                                            </span>
                                        </td>
                                        <td className="py-3">{c.weekly_sessions || c.duration || 1} sesiones</td>
                                        <td className="py-3">
                                            <div className="flex gap-2">
                                                <button onClick={() => handleEditCourse(c)} className="text-blue-500 hover:text-blue-700">
                                                    <Edit2 size={18} />
                                                </button>
                                                <button onClick={() => handleDelete('courses', c.id)} className="text-red-500 hover:text-red-700">
                                                    <Trash2 size={18} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Modal de Edición de Profesor */}
            <Modal isOpen={showTeacherModal} onClose={handleCancelEdit} title="Editar Profesor">
                {editingTeacher && (
                    <div className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Nombre</label>
                            <input
                                type="text"
                                className="border p-2 rounded w-full"
                                value={editingTeacher.name}
                                onChange={e => setEditingTeacher({ ...editingTeacher, name: e.target.value })}
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">Materias</label>
                            <div className="flex gap-2 mb-2">
                                <input
                                    ref={subjectInputRef}
                                    type="text"
                                    placeholder="Agregar materia"
                                    className="border p-2 rounded flex-1"
                                    value={subjectInput}
                                    onChange={e => setSubjectInput(e.target.value)}
                                    onKeyPress={e => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            handleAddSubject(true);
                                            // Mantener el foco después de agregar
                                            setTimeout(() => subjectInputRef.current?.focus(), 0);
                                        }
                                    }}
                                />
                                <button
                                    type="button"
                                    onClick={() => {
                                        handleAddSubject(true);
                                        // Mantener el foco después de agregar
                                        setTimeout(() => subjectInputRef.current?.focus(), 0);
                                    }}
                                    className="bg-gray-500 text-white px-4 py-2 rounded hover:bg-gray-600"
                                >
                                    + Materia
                                </button>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {(editingTeacher.subjects || []).map((subject, idx) => (
                                    <span key={idx} className="bg-blue-100 text-blue-800 px-3 py-1 rounded-full text-sm flex items-center gap-2">
                                        {subject}
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveSubject(subject, true)}
                                            className="text-blue-600 hover:text-blue-800 font-bold"
                                        >
                                            ×
                                        </button>
                                    </span>
                                ))}
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">Disponibilidad</label>
                            <AvailabilityGrid
                                availability={editingTeacher.availability}
                                onChange={(availability) => setEditingTeacher({ ...editingTeacher, availability })}
                            />
                        </div>

                        <div className="flex gap-3 pt-4 border-t">
                            <button
                                onClick={handleSaveTeacher}
                                className="bg-blue-500 text-white px-6 py-2 rounded hover:bg-blue-600 flex-1"
                            >
                                Guardar Cambios
                            </button>
                            <button
                                onClick={handleCancelEdit}
                                className="bg-gray-300 text-gray-700 px-6 py-2 rounded hover:bg-gray-400"
                            >
                                Cancelar
                            </button>
                        </div>
                    </div>
                )}
            </Modal>

            {/* Modal de Edición de Aula */}
            <Modal isOpen={showRoomModal} onClose={handleCancelEdit} title="Editar Aula">
                {editingRoom && (
                    <div className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Nombre</label>
                            <input
                                type="text"
                                className="border p-2 rounded w-full"
                                value={editingRoom.name}
                                onChange={e => setEditingRoom({ ...editingRoom, name: e.target.value })}
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Capacidad</label>
                            <input
                                type="number"
                                className="border p-2 rounded w-full"
                                value={editingRoom.capacity}
                                onChange={e => setEditingRoom({ ...editingRoom, capacity: e.target.value })}
                            />
                        </div>

                        <div className="flex gap-3 pt-4 border-t">
                            <button
                                onClick={handleSaveRoom}
                                className="bg-blue-500 text-white px-6 py-2 rounded hover:bg-blue-600 flex-1"
                            >
                                Guardar Cambios
                            </button>
                            <button
                                onClick={handleCancelEdit}
                                className="bg-gray-300 text-gray-700 px-6 py-2 rounded hover:bg-gray-400"
                            >
                                Cancelar
                            </button>
                        </div>
                    </div>
                )}
            </Modal>

            {/* Modal de Edición de Materia */}
            <Modal isOpen={showCourseModal} onClose={handleCancelEdit} title="Editar Materia">
                {editingCourse && (
                    <div className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Nombre de la Materia</label>
                            <input
                                type="text"
                                className="border p-2 rounded w-full"
                                value={editingCourse.name}
                                onChange={e => setEditingCourse({ ...editingCourse, name: e.target.value })}
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Profesor</label>
                            <select
                                className="border p-2 rounded w-full"
                                value={editingCourse.teacher_id}
                                onChange={e => handleTeacherSelect(e.target.value, true)}
                            >
                                <option value="">Seleccionar Profesor</option>
                                {teachers.map(t => (
                                    <option key={t.id} value={t.id}>
                                        {t.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Aula</label>
                            <select
                                className="border p-2 rounded w-full"
                                value={editingCourse.room_id}
                                onChange={e => setEditingCourse({ ...editingCourse, room_id: e.target.value })}
                            >
                                <option value="">Seleccionar Aula</option>
                                {rooms.map(r => (
                                    <option key={r.id} value={r.id}>
                                        {r.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Cuatrimestre</label>
                            <select
                                className="border p-2 rounded w-full"
                                value={editingCourse.cuatrimestre}
                                onChange={e => setEditingCourse({ ...editingCourse, cuatrimestre: e.target.value })}
                            >
                                <option value="">Seleccionar Cuatrimestre</option>
                                {cuatrimestres.map(c => (
                                    <option key={c} value={c}>
                                        {c}° Cuatrimestre
                                    </option>
                                ))}
                            </select>
                            {editingCourse.cuatrimestre && (
                                <p className="text-sm text-gray-500 mt-1">
                                    Alumnos en este cuatrimestre: {students[editingCourse.cuatrimestre] || 0}
                                </p>
                            )}
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Sesiones por Semana</label>
                            <input
                                type="number"
                                className="border p-2 rounded w-full"
                                value={editingCourse.weekly_sessions || editingCourse.duration || ''}
                                onChange={e => setEditingCourse({ ...editingCourse, weekly_sessions: e.target.value })}
                            />
                        </div>

                        <div className="flex gap-3 pt-4 border-t">
                            <button
                                onClick={handleSaveCourse}
                                className="bg-blue-500 text-white px-6 py-2 rounded hover:bg-blue-600 flex-1"
                            >
                                Guardar Cambios
                            </button>
                            <button
                                onClick={handleCancelEdit}
                                className="bg-gray-300 text-gray-700 px-6 py-2 rounded hover:bg-gray-400"
                            >
                                Cancelar
                            </button>
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    );
};

export default Data;
