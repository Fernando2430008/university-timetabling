import React from 'react';
import { DAYS, TIME_SLOTS as HOURS } from '../../../backend/calendar.mjs';

const AvailabilityGrid = ({ availability, onChange, disabled = false, readOnly = false,
    allowedSlots, title = 'Horario de Disponibilidad', hint = 'Selecciona las franjas en las que puede impartir clase.' }) => {
    const toggleSlot = (day, hour) => {
        if (disabled) return;

        onChange({ ...availability, [day]: { ...availability?.[day], [hour]: !availability?.[day]?.[hour] } });
    };

    const isSlotSelected = (day, hour) => {
        return availability?.[day]?.[hour] || false;
    };

    return (
        <div className="border rounded-lg p-4 bg-gray-50">
            <div className="text-sm font-medium text-gray-700 mb-3">{title}</div>
            <div className="overflow-x-auto">
                <table className="min-w-full border-collapse">
                    <thead>
                        <tr>
                            <th className="border border-gray-300 bg-gray-100 p-2 text-xs font-medium text-gray-600 sticky left-0 z-10">Hora</th>
                            {DAYS.map(day => (
                                <th key={day} className="border border-gray-300 bg-gray-100 p-2 text-xs font-medium text-gray-600">
                                    {day.substring(0, 3)}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {HOURS.map((hour, hourIndex) => {
                            const isBreak = hour.includes('(Receso)');
                            return (
                                <tr key={hour} className={isBreak ? 'bg-gray-100' : ''}>
                                    <td className="border border-gray-300 bg-gray-100 p-2 text-xs font-medium text-gray-600 sticky left-0 z-10">
                                        {hour}
                                    </td>
                                    {DAYS.map((day, dayIndex) => (
                                        <td key={`${day}-${hour}`} className={`border border-gray-300 p-0 ${isBreak ? 'bg-gray-200' : ''}`}>
                                            {!isBreak && (readOnly ? (
                                                <span className={isSlotSelected(day, hour) ? 'availability-slot available' : 'availability-slot'}>
                                                    {isSlotSelected(day, hour) ? 'Sí' : '—'}
                                                </span>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => toggleSlot(day, hour)}
                                                    disabled={disabled || (allowedSlots != null && !allowedSlots.includes(dayIndex * HOURS.length + hourIndex))}
                                                    className={`w-full h-8 transition-colors ${isSlotSelected(day, hour)
                                                        ? 'bg-green-500 hover:bg-green-600'
                                                        : 'bg-white hover:bg-gray-100'
                                                    } disabled:cursor-not-allowed disabled:bg-gray-100 disabled:opacity-60`}
                                                    aria-label={`${day} ${hour}`}
                                                    aria-pressed={isSlotSelected(day, hour)}
                                                />
                                            ))}
                                        </td>
                                    ))}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
            {!readOnly && hint && <p className="mt-2 text-sm">{hint}</p>}
        </div>
    );
};

export default AvailabilityGrid;
