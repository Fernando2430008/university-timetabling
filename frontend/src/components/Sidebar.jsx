import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, Database, Calendar, Settings } from 'lucide-react';

const Sidebar = () => {
    const location = useLocation();

    const isActive = (path) => location.pathname === path;

    const navItems = [
        { path: '/', label: 'Inicio', icon: LayoutDashboard },
        { path: '/data', label: 'Datos', icon: Database },
        { path: '/schedule', label: 'Horarios', icon: Calendar },
    ];

    return (
        <div className="w-64 bg-white h-screen shadow-md flex flex-col">
            <div className="p-6 border-b">
                <h1 className="text-2xl font-bold text-blue-600">UPV Horarios</h1>
            </div>
            <nav className="flex-1 p-4 space-y-2">
                {navItems.map((item) => (
                    <Link
                        key={item.path}
                        to={item.path}
                        className={`flex items-center space-x-3 px-4 py-3 rounded-lg transition-colors ${isActive(item.path)
                                ? 'bg-blue-50 text-blue-600'
                                : 'text-gray-600 hover:bg-gray-50'
                            }`}
                    >
                        <item.icon size={20} />
                        <span className="font-medium">{item.label}</span>
                    </Link>
                ))}
            </nav>
            <div className="p-4 border-t">
                <div className="flex items-center space-x-3 px-4 py-3 text-gray-500">
                    <Settings size={20} />
                    <span>Configuración</span>
                </div>
            </div>
        </div>
    );
};

export default Sidebar;
