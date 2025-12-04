import React, { useState, useEffect } from 'react';
import { storage } from '../utils/storage';
import { Plus, Trash2, Edit2 } from 'lucide-react';

const Data = () => {
    const [activeTab, setActiveTab] = useState('teachers');
    const [teachers, setTeachers] = useState([]);
    const [rooms, setRooms] = useState([]);
    const [courses, setCourses] = useState([]);

    // Form states
    const [newTeacher, setNewTeacher] = useState({ id: '', name: '' });
    const [newRoom, setNewRoom] = useState({ id: '', name: '', capacity: '' });
    const [newCourse, setNewCourse] = useState({ id: '', name: '', teacher_id: '', students: '', duration: '' });

    useEffect(() => {
        refreshData();
    }, []);

    const refreshData = () => {
        setTeachers(storage.getTeachers());
        setRooms(storage.getRooms());
        setCourses(storage.getCourses());
    };

    const handleAddTeacher = () => {
        if (!newTeacher.id || !newTeacher.name) return;
        const updated = [...teachers, { ...newTeacher, id: parseInt(newTeacher.id) }];
        storage.setTeachers(updated);
        setTeachers(updated);
        setNewTeacher({ id: '', name: '' });
    };

    const handleAddRoom = () => {
        if (!newRoom.id || !newRoom.name) return;
        const updated = [...rooms, { ...newRoom, id: parseInt(newRoom.id), capacity: parseInt(newRoom.capacity) }];
        storage.setRooms(updated);
        setRooms(updated);
        setNewRoom({ id: '', name: '', capacity: '' });
    };

    const handleAddCourse = () => {
        if (!newCourse.id || !newCourse.name) return;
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
    };

    const handleDelete = (type, id) => {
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
                        <div className="flex gap-4 mb-6">
                            <input
                                type="number" placeholder="ID" className="border p-2 rounded w-20"
                                value={newTeacher.id} onChange={e => setNewTeacher({ ...newTeacher, id: e.target.value })}
                            />
                            <input
                                type="text" placeholder="Nombre" className="border p-2 rounded flex-1"
                                value={newTeacher.name} onChange={e => setNewTeacher({ ...newTeacher, name: e.target.value })}
                            />
                            <button onClick={handleAddTeacher} className="bg-blue-500 text-white px-4 py-2 rounded flex items-center">
                                <Plus size={18} className="mr-2" /> Agregar
                            </button>
                        </div>
                        <table className="w-full">
                            <thead>
                                <tr className="text-left text-gray-500 border-b">
                                    <th className="pb-2">ID</th>
                                    <th className="pb-2">Nombre</th>
                                    <th className="pb-2">Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                {teachers.map(t => (
                                    <tr key={t.id} className="border-b last:border-0">
                                        <td className="py-3">{t.id}</td>
                                        <td className="py-3">{t.name}</td>
                                        <td className="py-3">
                                            <button onClick={() => handleDelete('teachers', t.id)} className="text-red-500 hover:text-red-700">
                                                <Trash2 size={18} />
                                            </button>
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
                                        <td className="py-3">{r.name}</td>
                                        <td className="py-3">{r.capacity}</td>
                                        <td className="py-3">
                                            <button onClick={() => handleDelete('rooms', r.id)} className="text-red-500 hover:text-red-700">
                                                <Trash2 size={18} />
                                            </button>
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
                                value={newCourse.teacher_id} onChange={e => setNewCourse({ ...newCourse, teacher_id: e.target.value })}
                            >
                                <option value="">Profesor</option>
                                {teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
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
                                    <th className="pb-2">Estudiantes</th>
                                    <th className="pb-2">Duración</th>
                                    <th className="pb-2">Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                {courses.map(c => (
                                    <tr key={c.id} className="border-b last:border-0">
                                        <td className="py-3">{c.id}</td>
                                        <td className="py-3">{c.name}</td>
                                        <td className="py-3">{teachers.find(t => t.id === c.teacher_id)?.name || c.teacher_id}</td>
                                        <td className="py-3">{c.students}</td>
                                        <td className="py-3">{c.duration}h</td>
                                        <td className="py-3">
                                            <button onClick={() => handleDelete('courses', c.id)} className="text-red-500 hover:text-red-700">
                                                <Trash2 size={18} />
                                            </button>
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
