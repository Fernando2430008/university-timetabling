import React, { useState, useEffect } from 'react';
import { storage } from '../utils/storage';
import { Plus, Trash2, Edit2 } from 'lucide-react';
import AvailabilityGrid from '../components/AvailabilityGrid';
import Swal from 'sweetalert2';

const Data = () => {
    const [activeTab, setActiveTab] = useState('teachers');
    const [teachers, setTeachers] = useState([]);
    const [rooms, setRooms] = useState([]);
    const [courses, setCourses] = useState([]);

    // Form states
    const [newTeacher, setNewTeacher] = useState({ id: '', name: '', subjects: [], availability: {} });
    const [newRoom, setNewRoom] = useState({ id: '', name: '', capacity: '' });
    const [newCourse, setNewCourse] = useState({ id: '', name: '', teacher_id: '', students: '', duration: '' });

    // Edit states
    const [editingTeacher, setEditingTeacher] = useState(null);
    const [editingRoom, setEditingRoom] = useState(null);
    const [editingCourse, setEditingCourse] = useState(null);

    // Subject input state
    const [subjectInput, setSubjectInput] = useState('');

    useEffect(() => {
        refreshData();
    }, []);

    const refreshData = () => {
        setTeachers(storage.getTeachers());
        setRooms(storage.getRooms());
        setCourses(storage.getCourses());
    };

    // Validation functions
    const validateTeacher = (teacher, isEdit = false) => {
        // Required fields
        if (!teacher.id || !teacher.name) {
            Swal.fire({
                icon: 'error',
                title: 'Campos Requeridos',
                text: 'El ID y el nombre son obligatorios'
            });
            return false;
        }

        // Validate ID is positive
        const id = parseInt(teacher.id);
        if (id <= 0 || isNaN(id)) {
            Swal.fire({
                icon: 'error',
                title: 'ID Inválido',
                text: 'El ID debe ser un número positivo'
            });
            return false;
        }

        // Check duplicate ID
        const duplicateId = teachers.find(t => t.id === id && (!isEdit || t.id !== teacher.id));
        if (duplicateId) {
            Swal.fire({
                icon: 'error',
                title: 'ID Duplicado',
                text: `Ya existe un profesor con el ID ${id}`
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
        if (!room.id || !room.name || !room.capacity) {
            Swal.fire({
                icon: 'error',
                title: 'Campos Requeridos',
                text: 'El ID, nombre y capacidad son obligatorios'
            });
            return false;
        }

        // Validate ID is positive
        const id = parseInt(room.id);
        if (id <= 0 || isNaN(id)) {
            Swal.fire({
                icon: 'error',
                title: 'ID Inválido',
                text: 'El ID debe ser un número positivo'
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

        // Check duplicate ID
        const duplicateId = rooms.find(r => r.id === id && (!isEdit || r.id !== room.id));
        if (duplicateId) {
            Swal.fire({
                icon: 'error',
                title: 'ID Duplicado',
                text: `Ya existe un aula con el ID ${id}`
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
        if (!course.id || !course.name || !course.teacher_id || !course.students || !course.duration) {
            Swal.fire({
                icon: 'error',
                title: 'Campos Requeridos',
                text: 'Todos los campos son obligatorios'
            });
            return false;
        }

        // Validate ID is positive
        const id = parseInt(course.id);
        if (id <= 0 || isNaN(id)) {
            Swal.fire({
                icon: 'error',
                title: 'ID Inválido',
                text: 'El ID debe ser un número positivo'
            });
            return false;
        }

        // Validate students is positive
        const students = parseInt(course.students);
        if (students <= 0 || isNaN(students)) {
            Swal.fire({
                icon: 'error',
                title: 'Número de Estudiantes Inválido',
                text: 'El número de estudiantes debe ser mayor a 0'
            });
            return false;
        }

        // Validate duration is positive
        const duration = parseInt(course.duration);
        if (duration <= 0 || isNaN(duration)) {
            Swal.fire({
                icon: 'error',
                title: 'Duración Inválida',
                text: 'La duración debe ser mayor a 0 horas'
            });
            return false;
        }

        // Check duplicate ID
        const duplicateId = courses.find(c => c.id === id && (!isEdit || c.id !== course.id));
        if (duplicateId) {
            Swal.fire({
                icon: 'error',
                title: 'ID Duplicado',
                text: `Ya existe un curso con el ID ${id}`
            });
            return false;
        }

        return true;
    };

    const handleAddTeacher = () => {
        if (!validateTeacher(newTeacher, false)) return;

        const updated = [...teachers, {
            ...newTeacher,
            id: parseInt(newTeacher.id),
            subjects: newTeacher.subjects || [],
            availability: newTeacher.availability || {}
        }];
        storage.setTeachers(updated);
        setTeachers(updated);
        setNewTeacher({ id: '', name: '', subjects: [], availability: {} });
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

        const updated = [...rooms, { ...newRoom, id: parseInt(newRoom.id), capacity: parseInt(newRoom.capacity) }];
        storage.setRooms(updated);
        setRooms(updated);
        setNewRoom({ id: '', name: '', capacity: '' });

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

        const updated = [...courses, {
            ...newCourse,
            id: parseInt(newCourse.id),
            teacher_id: parseInt(newCourse.teacher_id),
            students: parseInt(newCourse.students),
            duration: parseInt(newCourse.duration)
        }];
        storage.setCourses(updated);
        setCourses(updated);
        setNewCourse({ id: '', name: '', teacher_id: '', students: '', duration: '' });

        Swal.fire({
            icon: 'success',
            title: '¡Curso Agregado!',
            text: `El curso "${newCourse.name}" ha sido agregado exitosamente`,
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
            itemName = course?.name || 'este curso';
            itemType = 'Curso';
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
    };

    const handleSaveTeacher = () => {
        if (!validateTeacher(editingTeacher, true)) return;

        const updated = teachers.map(t => t.id === editingTeacher.id ? editingTeacher : t);
        storage.setTeachers(updated);
        setTeachers(updated);
        setEditingTeacher(null);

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
    };

    const handleSaveRoom = () => {
        if (!validateRoom(editingRoom, true)) return;

        const updated = rooms.map(r => r.id === editingRoom.id ? { ...editingRoom, capacity: parseInt(editingRoom.capacity) } : r);
        storage.setRooms(updated);
        setRooms(updated);
        setEditingRoom(null);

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
    };

    const handleSaveCourse = () => {
        if (!validateCourse(editingCourse, true)) return;

        const updated = courses.map(c => c.id === editingCourse.id ? {
            ...editingCourse,
            teacher_id: parseInt(editingCourse.teacher_id),
            students: parseInt(editingCourse.students),
            duration: parseInt(editingCourse.duration)
        } : c);
        storage.setCourses(updated);
        setCourses(updated);
        setEditingCourse(null);

        Swal.fire({
            icon: 'success',
            title: '¡Curso Actualizado!',
            text: 'Los cambios han sido guardados exitosamente',
            timer: 2000,
            showConfirmButton: false
        });
    };

    const handleCancelEdit = () => {
        setEditingTeacher(null);
        setEditingRoom(null);
        setEditingCourse(null);
    };

    return (
        <div className="p-8">
            <h2 className="text-2xl font-bold text-gray-800 mb-6">Gestión de Datos</h2>

            <div className="flex space-x-4 mb-6 border-b">
                {['teachers', 'rooms', 'courses'].map(tab => (
                    <button
                        key={tab}
                        onClick={() => setActiveTab(tab)}
                        className={`pb-2 px-4 capitalize font-medium ${activeTab === tab
                            ? 'border-b-2 border-blue-500 text-blue-600'
                            : 'text-gray-500 hover:text-gray-700'
                            }`}
                    >
                        {tab === 'teachers' ? 'Profesores' : tab === 'rooms' ? 'Aulas' : 'Cursos'}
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
                                    type="number" placeholder="ID" className="border p-2 rounded w-20"
                                    value={newTeacher.id} onChange={e => setNewTeacher({ ...newTeacher, id: e.target.value })}
                                />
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
                                        type="text"
                                        placeholder="Agregar materia"
                                        className="border p-2 rounded flex-1"
                                        value={subjectInput}
                                        onChange={e => setSubjectInput(e.target.value)}
                                        onKeyPress={e => e.key === 'Enter' && (e.preventDefault(), handleAddSubject(false))}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => handleAddSubject(false)}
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
                                        <td className="py-3">
                                            {editingTeacher?.id === t.id ? (
                                                <input
                                                    type="text"
                                                    className="border p-1 rounded w-full"
                                                    value={editingTeacher.name}
                                                    onChange={e => setEditingTeacher({ ...editingTeacher, name: e.target.value })}
                                                />
                                            ) : (
                                                t.name
                                            )}
                                        </td>
                                        <td className="py-3">
                                            {editingTeacher?.id === t.id ? (
                                                <div className="space-y-2">
                                                    <div className="flex gap-2">
                                                        <input
                                                            type="text"
                                                            placeholder="Agregar materia"
                                                            className="border p-1 rounded flex-1 text-sm"
                                                            value={subjectInput}
                                                            onChange={e => setSubjectInput(e.target.value)}
                                                            onKeyPress={e => e.key === 'Enter' && (e.preventDefault(), handleAddSubject(true))}
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => handleAddSubject(true)}
                                                            className="bg-gray-500 text-white px-2 py-1 rounded text-xs hover:bg-gray-600"
                                                        >
                                                            +
                                                        </button>
                                                    </div>
                                                    <div className="flex flex-wrap gap-1">
                                                        {(editingTeacher.subjects || []).map((subject, idx) => (
                                                            <span key={idx} className="bg-blue-100 text-blue-800 px-2 py-1 rounded-full text-xs flex items-center gap-1">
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
                                            ) : (
                                                <div className="flex flex-wrap gap-1">
                                                    {(t.subjects || []).map((subject, idx) => (
                                                        <span key={idx} className="bg-blue-100 text-blue-800 px-2 py-1 rounded-full text-xs">
                                                            {subject}
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                        </td>
                                        <td className="py-3">
                                            {editingTeacher?.id === t.id ? (
                                                <AvailabilityGrid
                                                    availability={editingTeacher.availability}
                                                    onChange={(availability) => setEditingTeacher({ ...editingTeacher, availability })}
                                                />
                                            ) : (
                                                <div className="text-xs text-gray-600">
                                                    {Object.keys(t.availability || {}).length > 0 ? (
                                                        <span className="text-green-600">✓ Configurado</span>
                                                    ) : (
                                                        <span className="text-gray-400">Sin configurar</span>
                                                    )}
                                                </div>
                                            )}
                                        </td>
                                        <td className="py-3">
                                            {editingTeacher?.id === t.id ? (
                                                <div className="flex gap-2">
                                                    <button onClick={handleSaveTeacher} className="bg-green-500 text-white px-3 py-1 rounded text-sm hover:bg-green-600">
                                                        Guardar
                                                    </button>
                                                    <button onClick={handleCancelEdit} className="bg-gray-500 text-white px-3 py-1 rounded text-sm hover:bg-gray-600">
                                                        Cancelar
                                                    </button>
                                                </div>
                                            ) : (
                                                <div className="flex gap-2">
                                                    <button onClick={() => handleEditTeacher(t)} className="text-blue-500 hover:text-blue-700">
                                                        <Edit2 size={18} />
                                                    </button>
                                                    <button onClick={() => handleDelete('teachers', t.id)} className="text-red-500 hover:text-red-700">
                                                        <Trash2 size={18} />
                                                    </button>
                                                </div>
                                            )}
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
                                type="number" placeholder="ID" className="border p-2 rounded w-20"
                                value={newRoom.id} onChange={e => setNewRoom({ ...newRoom, id: e.target.value })}
                            />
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
                                        <td className="py-3">
                                            {editingRoom?.id === r.id ? (
                                                <input
                                                    type="text"
                                                    className="border p-1 rounded w-full"
                                                    value={editingRoom.name}
                                                    onChange={e => setEditingRoom({ ...editingRoom, name: e.target.value })}
                                                />
                                            ) : (
                                                r.name
                                            )}
                                        </td>
                                        <td className="py-3">
                                            {editingRoom?.id === r.id ? (
                                                <input
                                                    type="number"
                                                    className="border p-1 rounded w-20"
                                                    value={editingRoom.capacity}
                                                    onChange={e => setEditingRoom({ ...editingRoom, capacity: e.target.value })}
                                                />
                                            ) : (
                                                r.capacity
                                            )}
                                        </td>
                                        <td className="py-3">
                                            {editingRoom?.id === r.id ? (
                                                <div className="flex gap-2">
                                                    <button onClick={handleSaveRoom} className="bg-green-500 text-white px-3 py-1 rounded text-sm hover:bg-green-600">
                                                        Guardar
                                                    </button>
                                                    <button onClick={handleCancelEdit} className="bg-gray-500 text-white px-3 py-1 rounded text-sm hover:bg-gray-600">
                                                        Cancelar
                                                    </button>
                                                </div>
                                            ) : (
                                                <div className="flex gap-2">
                                                    <button onClick={() => handleEditRoom(r)} className="text-blue-500 hover:text-blue-700">
                                                        <Edit2 size={18} />
                                                    </button>
                                                    <button onClick={() => handleDelete('rooms', r.id)} className="text-red-500 hover:text-red-700">
                                                        <Trash2 size={18} />
                                                    </button>
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {activeTab === 'courses' && (
                    <div>
                        <div className="flex gap-4 mb-6 flex-wrap">
                            <input
                                type="number" placeholder="ID" className="border p-2 rounded w-20"
                                value={newCourse.id} onChange={e => setNewCourse({ ...newCourse, id: e.target.value })}
                            />
                            <input
                                type="text" placeholder="Nombre" className="border p-2 rounded flex-1"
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
                                        {t.name} {(t.subjects || []).length > 0 && `(${(t.subjects || []).join(', ')})`}
                                    </option>
                                ))}
                            </select>
                            <input
                                type="number" placeholder="Estudiantes" className="border p-2 rounded w-24"
                                value={newCourse.students} onChange={e => setNewCourse({ ...newCourse, students: e.target.value })}
                            />
                            <input
                                type="number" placeholder="Duración (hrs)" className="border p-2 rounded w-24"
                                value={newCourse.duration} onChange={e => setNewCourse({ ...newCourse, duration: e.target.value })}
                            />
                            <button onClick={handleAddCourse} className="bg-blue-500 text-white px-4 py-2 rounded flex items-center">
                                <Plus size={18} className="mr-2" /> Agregar
                            </button>
                        </div>
                        <table className="w-full">
                            <thead>
                                <tr className="text-left text-gray-500 border-b">
                                    <th className="pb-2">ID</th>
                                    <th className="pb-2">Nombre</th>
                                    <th className="pb-2">Profesor</th>
                                    <th className="pb-2">Materias</th>
                                    <th className="pb-2">Estudiantes</th>
                                    <th className="pb-2">Duración</th>
                                    <th className="pb-2">Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                {courses.map(c => (
                                    <tr key={c.id} className="border-b last:border-0">
                                        <td className="py-3">{c.id}</td>
                                        <td className="py-3">
                                            {editingCourse?.id === c.id ? (
                                                <input
                                                    type="text"
                                                    className="border p-1 rounded w-full"
                                                    value={editingCourse.name}
                                                    onChange={e => setEditingCourse({ ...editingCourse, name: e.target.value })}
                                                />
                                            ) : (
                                                c.name
                                            )}
                                        </td>
                                        <td className="py-3">
                                            {editingCourse?.id === c.id ? (
                                                <select
                                                    className="border p-1 rounded"
                                                    value={editingCourse.teacher_id}
                                                    onChange={e => handleTeacherSelect(e.target.value, true)}
                                                >
                                                    <option value="">Profesor</option>
                                                    {teachers.map(t => (
                                                        <option key={t.id} value={t.id}>
                                                            {t.name} {(t.subjects || []).length > 0 && `(${(t.subjects || []).join(', ')})`}
                                                        </option>
                                                    ))}
                                                </select>
                                            ) : (
                                                teachers.find(t => t.id === c.teacher_id)?.name || c.teacher_id
                                            )}
                                        </td>
                                        <td className="py-3">
                                            <div className="flex flex-wrap gap-1">
                                                {(() => {
                                                    const teacher = teachers.find(t => t.id === (editingCourse?.id === c.id ? editingCourse.teacher_id : c.teacher_id));
                                                    return (teacher?.subjects || []).map((subject, idx) => (
                                                        <span key={idx} className="bg-purple-100 text-purple-800 px-2 py-1 rounded-full text-xs">
                                                            {subject}
                                                        </span>
                                                    ));
                                                })()}
                                            </div>
                                        </td>
                                        <td className="py-3">
                                            {editingCourse?.id === c.id ? (
                                                <input
                                                    type="number"
                                                    className="border p-1 rounded w-20"
                                                    value={editingCourse.students}
                                                    onChange={e => setEditingCourse({ ...editingCourse, students: e.target.value })}
                                                />
                                            ) : (
                                                c.students
                                            )}
                                        </td>
                                        <td className="py-3">
                                            {editingCourse?.id === c.id ? (
                                                <input
                                                    type="number"
                                                    className="border p-1 rounded w-16"
                                                    value={editingCourse.duration}
                                                    onChange={e => setEditingCourse({ ...editingCourse, duration: e.target.value })}
                                                />
                                            ) : (
                                                `${c.duration}h`
                                            )}
                                        </td>
                                        <td className="py-3">
                                            {editingCourse?.id === c.id ? (
                                                <div className="flex gap-2">
                                                    <button onClick={handleSaveCourse} className="bg-green-500 text-white px-3 py-1 rounded text-sm hover:bg-green-600">
                                                        Guardar
                                                    </button>
                                                    <button onClick={handleCancelEdit} className="bg-gray-500 text-white px-3 py-1 rounded text-sm hover:bg-gray-600">
                                                        Cancelar
                                                    </button>
                                                </div>
                                            ) : (
                                                <div className="flex gap-2">
                                                    <button onClick={() => handleEditCourse(c)} className="text-blue-500 hover:text-blue-700">
                                                        <Edit2 size={18} />
                                                    </button>
                                                    <button onClick={() => handleDelete('courses', c.id)} className="text-red-500 hover:text-red-700">
                                                        <Trash2 size={18} />
                                                    </button>
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Data;
