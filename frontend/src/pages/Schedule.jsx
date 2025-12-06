import React, { useState, useEffect } from 'react';
import { storage } from '../utils/storage';
import { TIME_SLOTS } from '../utils/initialData';
import { Play, Loader, Download, FileSpreadsheet, FileText } from 'lucide-react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import 'jspdf-autotable';

const Schedule = () => {
    const [loading, setLoading] = useState(false);
    const [schedule, setSchedule] = useState(storage.getSchedule());
    const [error, setError] = useState(null);
    const [selectedRoom, setSelectedRoom] = useState(null);
    const [rooms, setRooms] = useState([]); // This will now hold "Virtual Rooms" (Quarter-Room)
    const [courses, setCourses] = useState([]);
    const [teachers, setTeachers] = useState([]);

    // Días y horas para el horario
    const days = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'];
    const hours = TIME_SLOTS;

    useEffect(() => {
        // Load initial data
        setCourses(storage.getCourses());
        setTeachers(storage.getTeachers());

        // Try to load "Schedule Rooms" (Virtual Rooms) first
        const savedScheduleRooms = storage.getScheduleRooms();
        if (savedScheduleRooms && savedScheduleRooms.length > 0) {
            setRooms(savedScheduleRooms);
        } else {
            // Fallback to physical rooms if no schedule generated yet (though logic changes this)
            setRooms(storage.getRooms());
        }

        const savedSchedule = storage.getSchedule();
        if (savedSchedule) {
            setSchedule(savedSchedule);
        }
    }, []);

    useEffect(() => {
        if (rooms.length > 0 && !selectedRoom) {
            setSelectedRoom(rooms[0]?.id);
        }
    }, [rooms]);

    // Helper to allocate rooms to quarters based on student count
    const allocateRooms = (physicalRooms, studentsByQuarter) => {
        const virtualRooms = [];
        const usedRoomIds = new Set();

        // Sort physical rooms by capacity (ascending) to fit smaller groups first? 
        // Or descending to fit largest? 
        // Let's just use them as they come or maybe sort by capacity descending to ensure big groups fit.
        // Actually, we want to optimize. But for now, let's just use a greedy approach.
        const sortedPhysicalRooms = [...physicalRooms].sort((a, b) => b.capacity - a.capacity);

        for (let q = 1; q <= 10; q++) {
            const studentCount = studentsByQuarter[q] || 0;
            if (studentCount === 0) continue;

            let currentCapacity = 0;
            let assignedRooms = [];

            // Find rooms for this quarter
            for (const room of sortedPhysicalRooms) {
                if (usedRoomIds.has(room.id)) continue;

                // Add room
                assignedRooms.push(room);
                usedRoomIds.add(room.id);
                currentCapacity += room.capacity;

                if (currentCapacity >= studentCount) break;
            }

            if (currentCapacity < studentCount) {
                throw new Error(`Espacio insuficiente en cuatrimestre ${q}. Se requieren ${studentCount} lugares, pero solo hay ${currentCapacity} disponibles.`);
            }

            // Create Virtual Rooms
            assignedRooms.forEach((room, index) => {
                virtualRooms.push({
                    id: 1000 + (q * 100) + index + 1, // Unique ID: 1101, 1102...
                    name: `${q}-${index + 1}`, // "1-1", "1-2"
                    capacity: room.capacity,
                    original_room_id: room.id,
                    group_id: q // Quarter
                });
            });
        }

        return virtualRooms;
    };

    const generateSchedule = async () => {
        setLoading(true);
        setError(null);

        try {
            const physicalRooms = storage.getRooms();
            const studentsByQuarter = storage.getStudents();
            const allCourses = storage.getCourses();

            // 1. Allocate Rooms
            const virtualRooms = allocateRooms(physicalRooms, studentsByQuarter);

            // 2. Prepare data for backend
            // Map courses to include group_id (cuatrimestre)
            // And ensure we send the VIRTUAL rooms to the backend
            const data = {
                teachers: storage.getTeachers(),
                rooms: virtualRooms, // Send virtual rooms
                courses: allCourses.map(c => ({
                    ...c,
                    group_id: parseInt(c.cuatrimestre) // Ensure group_id is sent
                })),
                constraints: storage.getConstraints()
            };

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

                // Save and set Virtual Rooms
                setRooms(virtualRooms);
                storage.setScheduleRooms(virtualRooms);

                if (virtualRooms.length > 0) {
                    setSelectedRoom(virtualRooms[0].id);
                }
            }
        } catch (err) {
            console.error(err);
            setError(err.message || "Error connecting to server.");
        } finally {
            setLoading(false);
        }
    };

    // Obtener datos de una celda específica del horario
    const getCellData = (roomId, dayIndex, hourIndex) => {
        if (!schedule) return null;

        const currentSlot = dayIndex * 10 + hourIndex;

        // Buscar si hay una clase asignada en este slot
        const item = schedule.find(s => s.start_slot === currentSlot);
        if (!item) return null;

        const course = courses.find(c => c.id === item.course_id);

        // Verificar si esta materia está asignada a esta aula (Virtual Room ID)
        if (item.room_id !== roomId) return null;

        const teacher = teachers.find(t => t.id === course?.teacher_id);
        const room = rooms.find(r => r.id === roomId);

        return {
            course: course?.name || `Curso ${item.course_id}`,
            teacher: teacher?.name || 'Sin profesor',
            room: room?.name || `Aula ${roomId}`,
            students: course?.students || 0,
            weekly_sessions: course?.weekly_sessions || course?.duration || 1
        };
    };

    // Obtener el horario filtrado por aula/grupo
    const getScheduleByRoom = (roomId) => {
        if (!schedule) return [];
        return schedule.filter(s => s.room_id === roomId);
    };

    // Obtener el nombre del grupo/aula seleccionado
    const getSelectedRoomName = () => {
        const room = rooms.find(r => r.id === selectedRoom);
        return room?.name || 'Grupo';
    };

    // Exportar a XLSX
    const exportToXLSX = () => {
        if (!schedule || !selectedRoom) return;

        const room = rooms.find(r => r.id === selectedRoom);
        const roomName = room?.name || `Grupo_${selectedRoom}`;

        // Crear datos para Excel
        const wsData = [
            ['HORARIO DE CLASES'],
            [`Grupo: ${roomName}`],
            [''],
            ['Hora', ...days]
        ];

        hours.forEach((hour, hourIndex) => {
            const row = [hour];
            days.forEach((day, dayIndex) => {
                const cellData = getCellData(selectedRoom, dayIndex, hourIndex);
                if (cellData) {
                    row.push(`${cellData.course}\n${cellData.teacher}`);
                } else {
                    row.push('-');
                }
            });
            wsData.push(row);
        });

        const ws = XLSX.utils.aoa_to_sheet(wsData);

        // Ajustar anchos de columna
        ws['!cols'] = [
            { wch: 15 },
            { wch: 25 }, { wch: 25 }, { wch: 25 }, { wch: 25 }, { wch: 25 }, { wch: 25 }
        ];

        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Horario');

        XLSX.writeFile(wb, `Horario_${roomName}.xlsx`);
    };

    // Exportar a PDF
    const exportToPDF = () => {
        if (!schedule || !selectedRoom) return;

        const room = rooms.find(r => r.id === selectedRoom);
        const roomName = room?.name || `Grupo ${selectedRoom}`;

        const doc = new jsPDF('landscape', 'mm', 'a4');

        // Título
        doc.setFontSize(18);
        doc.setFont('helvetica', 'bold');
        doc.text('HORARIO DE CLASES', doc.internal.pageSize.width / 2, 15, { align: 'center' });

        doc.setFontSize(12);
        doc.setFont('helvetica', 'normal');
        doc.text(`Grupo: ${roomName}`, doc.internal.pageSize.width / 2, 23, { align: 'center' });

        // Preparar datos de la tabla
        const tableData = hours.map((hour, hourIndex) => {
            const row = [hour];
            days.forEach((day, dayIndex) => {
                const cellData = getCellData(selectedRoom, dayIndex, hourIndex);
                if (cellData) {
                    row.push(`${cellData.course}\n${cellData.teacher}`);
                } else {
                    row.push('-');
                }
            });
            return row;
        });

        // Generar tabla
        doc.autoTable({
            head: [['Hora', ...days]],
            body: tableData,
            startY: 30,
            theme: 'grid',
            headStyles: {
                fillColor: [71, 85, 105],
                textColor: 255,
                fontStyle: 'bold',
                halign: 'center'
            },
            styles: {
                fontSize: 8,
                cellPadding: 2,
                halign: 'center',
                valign: 'middle'
            },
            columnStyles: {
                0: { cellWidth: 25, fontStyle: 'bold' }
            },
            alternateRowStyles: {
                fillColor: [245, 245, 245]
            }
        });

        doc.save(`Horario_${roomName}.pdf`);
    };

    // Exportar todos los horarios
    const exportAllToXLSX = () => {
        if (!schedule) return;

        const wb = XLSX.utils.book_new();

        rooms.forEach(room => {
            const wsData = [
                ['HORARIO DE CLASES'],
                [`Grupo: ${room.name}`],
                [''],
                ['Hora', ...days]
            ];

            hours.forEach((hour, hourIndex) => {
                const row = [hour];
                days.forEach((day, dayIndex) => {
                    const cellData = getCellData(room.id, dayIndex, hourIndex);
                    if (cellData) {
                        row.push(`${cellData.course}\n${cellData.teacher}`);
                    } else {
                        row.push('-');
                    }
                });
                wsData.push(row);
            });

            const ws = XLSX.utils.aoa_to_sheet(wsData);
            ws['!cols'] = [
                { wch: 15 },
                { wch: 25 }, { wch: 25 }, { wch: 25 }, { wch: 25 }, { wch: 25 }, { wch: 25 }
            ];

            // Limitar nombre de hoja a 31 caracteres (límite de Excel)
            const sheetName = room.name.substring(0, 31);
            XLSX.utils.book_append_sheet(wb, ws, sheetName);
        });

        XLSX.writeFile(wb, 'Horarios_Todos_Grupos.xlsx');
    };

    const exportAllToPDF = () => {
        if (!schedule) return;

        const doc = new jsPDF('landscape', 'mm', 'a4');
        let isFirstPage = true;

        rooms.forEach(room => {
            if (!isFirstPage) {
                doc.addPage();
            }
            isFirstPage = false;

            // Título
            doc.setFontSize(18);
            doc.setFont('helvetica', 'bold');
            doc.text('HORARIO DE CLASES', doc.internal.pageSize.width / 2, 15, { align: 'center' });

            doc.setFontSize(12);
            doc.setFont('helvetica', 'normal');
            doc.text(`Grupo: ${room.name}`, doc.internal.pageSize.width / 2, 23, { align: 'center' });

            // Preparar datos de la tabla
            const tableData = hours.map((hour, hourIndex) => {
                const row = [hour];
                days.forEach((day, dayIndex) => {
                    const cellData = getCellData(room.id, dayIndex, hourIndex);
                    if (cellData) {
                        row.push(`${cellData.course}\n${cellData.teacher}`);
                    } else {
                        row.push('-');
                    }
                });
                return row;
            });

            // Generar tabla
            doc.autoTable({
                head: [['Hora', ...days]],
                body: tableData,
                startY: 30,
                theme: 'grid',
                headStyles: {
                    fillColor: [71, 85, 105],
                    textColor: 255,
                    fontStyle: 'bold',
                    halign: 'center'
                },
                styles: {
                    fontSize: 8,
                    cellPadding: 2,
                    halign: 'center',
                    valign: 'middle'
                },
                columnStyles: {
                    0: { cellWidth: 25, fontStyle: 'bold' }
                },
                alternateRowStyles: {
                    fillColor: [245, 245, 245]
                }
            });
        });

        doc.save('Horarios_Todos_Grupos.pdf');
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
                <div className="space-y-6">
                    {/* Selector de Grupo y Botones de Exportación */}
                    <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-4 rounded-xl shadow-sm border border-gray-100">
                        <div className="flex items-center gap-4">
                            <label className="font-medium text-gray-700">Seleccionar Grupo:</label>
                            <select
                                value={selectedRoom || ''}
                                onChange={(e) => setSelectedRoom(parseInt(e.target.value))}
                                className="border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            >
                                {rooms.map(room => (
                                    <option key={room.id} value={room.id}>
                                        {room.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="flex flex-wrap gap-2">
                            <div className="flex gap-2 border-r pr-4 mr-2">
                                <button
                                    onClick={exportToXLSX}
                                    className="flex items-center gap-2 px-4 py-2 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600 transition-colors"
                                >
                                    <FileSpreadsheet size={18} />
                                    Excel
                                </button>
                                <button
                                    onClick={exportToPDF}
                                    className="flex items-center gap-2 px-4 py-2 bg-rose-400 text-white rounded-lg hover:bg-rose-500 transition-colors"
                                >
                                    <FileText size={18} />
                                    PDF
                                </button>
                            </div>
                            <div className="flex gap-2">
                                <button
                                    onClick={exportAllToXLSX}
                                    className="flex items-center gap-2 px-4 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700 transition-colors"
                                    title="Exportar todos los grupos"
                                >
                                    <Download size={18} />
                                    Todos (Excel)
                                </button>
                                <button
                                    onClick={exportAllToPDF}
                                    className="flex items-center gap-2 px-4 py-2 bg-slate-500 text-white rounded-lg hover:bg-slate-600 transition-colors"
                                    title="Exportar todos los grupos"
                                >
                                    <Download size={18} />
                                    Todos (PDF)
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Información del Grupo */}
                    <div className="bg-gradient-to-r from-slate-700 to-slate-800 text-white p-4 rounded-t-xl">
                        <h3 className="text-xl font-bold text-center">HORARIO DE CLASES</h3>
                        <p className="text-center text-slate-300">Grupo: {getSelectedRoomName()}</p>
                    </div>

                    {/* Tabla de Horario */}
                    <div className="bg-white rounded-b-xl shadow-sm border border-gray-100 overflow-x-auto -mt-6">
                        <table className="w-full border-collapse">
                            <thead>
                                <tr className="bg-slate-600 text-white">
                                    <th className="border border-slate-500 px-4 py-3 text-sm font-semibold">Hora</th>
                                    {days.map(day => (
                                        <th key={day} className="border border-slate-500 px-4 py-3 text-sm font-semibold">
                                            {day}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {hours.map((hour, hourIndex) => {
                                    const isBreak = hour.includes('(Receso)');
                                    return (
                                        <tr key={hourIndex} className={isBreak ? 'bg-gray-200' : (hourIndex % 2 === 0 ? 'bg-gray-50' : 'bg-white')}>
                                            <td className="border border-gray-300 px-4 py-3 text-sm font-medium text-gray-700 whitespace-nowrap">
                                                {hour}
                                            </td>
                                            {isBreak ? (
                                                <td colSpan={days.length} className="border border-gray-300 px-2 py-2 text-xs text-center font-bold text-gray-500 tracking-wider">
                                                    RECESO
                                                </td>
                                            ) : (
                                                days.map((day, dayIndex) => {
                                                    const cellData = getCellData(selectedRoom, dayIndex, hourIndex);
                                                    return (
                                                        <td
                                                            key={dayIndex}
                                                            className={`border border-gray-300 px-2 py-2 text-xs text-center ${cellData ? 'bg-blue-50' : ''
                                                                }`}
                                                        >
                                                            {cellData ? (
                                                                <div className="space-y-1">
                                                                    <div className="font-semibold text-gray-800">
                                                                        {cellData.course}
                                                                    </div>
                                                                    <div className="text-gray-600">
                                                                        {cellData.teacher}
                                                                    </div>
                                                                    <div className="text-gray-400 text-xs">
                                                                        {cellData.room}
                                                                    </div>
                                                                </div>
                                                            ) : (
                                                                <span className="text-gray-300">-</span>
                                                            )}
                                                        </td>
                                                    );
                                                })
                                            )}
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* Resumen de clases del grupo */}
                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                        <h4 className="font-semibold text-gray-800 mb-4">Resumen de Materias - {getSelectedRoomName()}</h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {(() => {
                                const roomSchedule = getScheduleByRoom(selectedRoom);
                                const uniqueCourses = [...new Set(roomSchedule.map(s => s.course_id))];
                                return uniqueCourses.map(courseId => {
                                    const course = courses.find(c => c.id === courseId);
                                    const teacher = teachers.find(t => t.id === course?.teacher_id);
                                    const sessionsCount = roomSchedule.filter(s => s.course_id === courseId).length;
                                    return (
                                        <div key={courseId} className="bg-gray-50 p-4 rounded-lg">
                                            <div className="font-medium text-gray-800">{course?.name || `Curso ${courseId}`}</div>
                                            <div className="text-sm text-gray-600">{teacher?.name || 'Sin profesor'}</div>
                                            <div className="text-xs text-gray-400 mt-1">{sessionsCount} sesión(es) por semana</div>
                                        </div>
                                    );
                                });
                            })()}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Schedule;
