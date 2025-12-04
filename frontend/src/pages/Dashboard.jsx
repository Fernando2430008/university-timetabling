import React, { useEffect, useState } from 'react';
import { storage } from '../utils/storage';
import { Users, BookOpen, School, AlertTriangle } from 'lucide-react';

const StatCard = ({ title, value, subtitle, icon: Icon, color }) => (
    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
        <div className="flex justify-between items-start">
            <div>
                <p className="text-gray-500 text-sm font-medium">{title}</p>
                <h3 className="text-3xl font-bold mt-2 text-gray-800">{value}</h3>
                <p className="text-gray-400 text-xs mt-1">{subtitle}</p>
            </div>
            <div className={`p-3 rounded-lg ${color}`}>
                <Icon size={24} className="text-white" />
            </div>
        </div>
    </div>
);

const Dashboard = () => {
    const [stats, setStats] = useState({
        teachers: 0,
        courses: 0,
        rooms: 0
    });

    useEffect(() => {
        setStats({
            teachers: storage.getTeachers().length,
            courses: storage.getCourses().length,
            rooms: storage.getRooms().length
        });
    }, []);

    return (
        <div className="p-8">
            <h2 className="text-2xl font-bold text-gray-800 mb-6">Vista General</h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                <StatCard
                    title="Cursos"
                    value={stats.courses}
                    subtitle="activos"
                    icon={BookOpen}
                    color="bg-blue-500"
                />
                <StatCard
                    title="Profesores"
                    value={stats.teachers}
                    subtitle="asignados"
                    icon={Users}
                    color="bg-green-500"
                />
                <StatCard
                    title="Aulas"
                    value={stats.rooms}
                    subtitle="disponibles"
                    icon={School}
                    color="bg-purple-500"
                />
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
                <h3 className="text-lg font-bold text-gray-800 mb-4">Alertas Recientes</h3>
                <div className="space-y-3">
                    {/* Placeholder for alerts - in a real app, this would come from validation logic */}
                    <div className="flex items-center p-4 bg-yellow-50 text-yellow-800 rounded-lg border border-yellow-100">
                        <AlertTriangle size={20} className="mr-3" />
                        <span>Bienvenido al sistema. Asegúrese de registrar todos los datos antes de generar el horario.</span>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Dashboard;
