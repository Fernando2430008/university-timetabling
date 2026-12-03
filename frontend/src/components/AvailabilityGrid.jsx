import React from 'react';
import { DAYS, HOURS, TIME_SLOTS } from '../../../backend/calendar.mjs';

const isClassHourIndex = hourIndex => !TIME_SLOTS[hourIndex].includes('(Receso)');

const AvailabilityGrid = ({
    availability,
    onChange,
    disabled = false,
    readOnly = false,
    allowedSlots,
    title = 'Horario de disponibilidad',
    hint = 'Selecciona las franjas en las que puede impartir clase.',
}) => {
    const isSlotAllowed = (dayIndex, hourIndex) => {
        if (!isClassHourIndex(hourIndex)) return false;
        if (allowedSlots == null) return true;
        return allowedSlots.includes(dayIndex * HOURS + hourIndex);
    };

    const isSlotSelected = (day, hour) => Boolean(availability?.[day]?.[hour]);

    const selectedCount = DAYS.reduce((sum, day, dayIndex) => (
        sum + TIME_SLOTS.reduce((inner, hour, hourIndex) => (
            inner + (isSlotAllowed(dayIndex, hourIndex) && isSlotSelected(day, hour) ? 1 : 0)
        ), 0)
    ), 0);

    const toggleSlot = (day, hour) => {
        if (disabled || readOnly) return;
        onChange({ ...availability, [day]: { ...availability?.[day], [hour]: !availability?.[day]?.[hour] } });
    };

    const applyPreset = (filterFn) => {
        if (disabled || readOnly) return;
        const next = {};
        DAYS.forEach((day, dayIndex) => {
            next[day] = {};
            TIME_SLOTS.forEach((hour, hourIndex) => {
                if (isSlotAllowed(dayIndex, hourIndex) && filterFn(hourIndex)) {
                    next[day][hour] = true;
                }
            });
        });
        onChange(next);
    };

    return (
        <div className="availability-box">
            <div className="availability-header">
                <div>
                    <span className="availability-title">{title}</span>
                    <span className={`availability-count ${selectedCount === 0 ? 'empty' : ''}`}>
                        {selectedCount} {selectedCount === 1 ? 'hora' : 'horas'}
                    </span>
                </div>
                {!readOnly && !disabled && (
                    <div className="availability-presets" role="group" aria-label="Atajos de disponibilidad">
                        <button type="button" onClick={() => applyPreset(h => h < 8)}>Matutino</button>
                        <button type="button" onClick={() => applyPreset(h => h > 8)}>Vespertino</button>
                        <button type="button" onClick={() => applyPreset(() => true)}>Todo</button>
                        <button type="button" onClick={() => applyPreset(() => false)}>Limpiar</button>
                    </div>
                )}
            </div>
            <div className="table-scroll">
                <table className="availability-table">
                    <thead>
                        <tr>
                            <th>Hora</th>
                            {DAYS.map(day => (
                                <th key={day}>{day.substring(0, 3)}</th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {TIME_SLOTS.map((hour, hourIndex) => {
                            const isBreak = hour.includes('(Receso)');
                            return (
                                <tr key={hour} className={isBreak ? 'availability-recess' : undefined}>
                                    <th>{hour.replace(' (Receso)', '').replace(' - ', '–')}</th>
                                    {isBreak ? (
                                        <td colSpan={DAYS.length}>Receso</td>
                                    ) : DAYS.map((day, dayIndex) => {
                                        const selected = isSlotSelected(day, hour);
                                        const allowed = isSlotAllowed(dayIndex, hourIndex);
                                        return (
                                            <td key={`${day}-${hour}`}>
                                                {readOnly ? (
                                                    <span className={selected ? 'availability-slot available' : 'availability-slot'}>
                                                        {selected ? 'Sí' : '—'}
                                                    </span>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => toggleSlot(day, hour)}
                                                        disabled={disabled || !allowed}
                                                        className={`avail-cell ${selected ? 'selected' : ''}`}
                                                        aria-label={`${day} ${hour}`}
                                                        aria-pressed={selected}
                                                    >
                                                        {selected ? '✓' : ''}
                                                    </button>
                                                )}
                                            </td>
                                        );
                                    })}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
            {!readOnly && hint && <p className="availability-hint">{hint}</p>}
        </div>
    );
};

export default AvailabilityGrid;
