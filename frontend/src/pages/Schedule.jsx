import React, { useState } from 'react';
import { storage } from '../utils/storage';
import { Play, Loader } from 'lucide-react';

const Schedule = () => {
    const [loading, setLoading] = useState(false);
    const [schedule, setSchedule] = useState(storage.getSchedule());
    const [error, setError] = useState(null);

    const generateSchedule = async () => {
        setLoading(true);
        setError(null);

        const data = {
            teachers: storage.getTeachers(),
            rooms: storage.getRooms(),
            courses: storage.getCourses(),
            constraints: storage.getConstraints()
        };

        try {
            const response = await fetch('http://localhost:3001/api/solve', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });

            const result = await response.json();

            if (result.error) {
                setError(result.error);
            } else {
                setSchedule(result.schedule);
                storage.setSchedule(result.schedule);
            }
        } catch (err) {
            setError("Error connecting to server. Make sure the backend is running.");
        } finally {
            setLoading(false);
        }
    };

    // Helper to format slot to time (Assuming 8am start, 1 hour slots)
    const formatTime = (slot) => {
        const dayNames = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'];
        const day = Math.floor(slot / 10);
        const hour = (slot % 10) + 8;
        return `${dayNames[day]} ${hour}:00`;
    };

    return (
        <div className="p-8">
            <div className="flex justify-between items-center mb-6">
                <h2 className="text-2xl font-bold text-gray-800">Horarios Generados</h2>
                <button
                    onClick={generateSchedule}
                    disabled={loading}
                    className={`px-6 py-3 rounded-lg text-white font-medium flex items-center ${loading ? 'bg-gray-400' : 'bg-blue-600 hover:bg-blue-700'
                        }`}
                >
                    {loading ? <Loader className="animate-spin mr-2" /> : <Play className="mr-2" />}
                    {loading ? 'Generando...' : 'Generar Horario'}
                </button>
            </div>

            {error && (
                <div className="bg-red-50 text-red-600 p-4 rounded-lg mb-6 border border-red-100">
                    {error}
                </div>
            )}

            {!schedule && !loading && (
                <div className="text-center py-20 text-gray-500">
                    No hay horario generado. Haz clic en "Generar Horario" para comenzar.
                </div>
            )}

            {schedule && (
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                    <table className="w-full">
                        <thead className="bg-gray-50">
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Curso</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Aula</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Horario</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                            {schedule.map((item, index) => {
                                const course = storage.getCourses().find(c => c.id === item.course_id);
                                const room = storage.getRooms().find(r => r.id === item.room_id);
                                return (
                                    <tr key={index}>
                                        <td className="px-6 py-4 whitespace-nowrap font-medium text-gray-900">
                                            {course ? course.name : `ID: ${item.course_id}`}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-gray-500">
                                            {room ? room.name : `ID: ${item.room_id}`}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-gray-500">
                                            {formatTime(item.start_slot)}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
};

export default Schedule;
