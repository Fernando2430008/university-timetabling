export const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'];

export const TIME_SLOTS = [
    '07:00 - 07:55', '07:55 - 08:50', '08:50 - 09:45', '09:45 - 10:40',
    '10:40 - 11:10 (Receso)',
    '11:10 - 12:05', '12:05 - 13:00', '13:00 - 13:55',
    '13:55 - 14:00 (Receso)',
    '14:00 - 14:55', '14:55 - 15:50', '15:50 - 16:45', '16:45 - 17:40',
    '17:40 - 18:00 (Receso)',
    '18:00 - 18:55', '18:55 - 19:50', '19:50 - 20:45',
];

export const HOURS = TIME_SLOTS.length;
export const SLOT_COUNT = HOURS * DAYS.length;
export const isClassHour = hour => TIME_SLOTS[hour] != null && !TIME_SLOTS[hour].includes('Receso');
export const isClassSlot = slot => Number.isInteger(slot) && slot >= 0 && slot < SLOT_COUNT && isClassHour(slot % HOURS);
export const slotDay = slot => Math.floor(slot / HOURS);
export const slotLabel = slot => `${DAYS[slotDay(slot)]} · ${TIME_SLOTS[slot % HOURS]}`;
