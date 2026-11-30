import { DAYS } from '../../../backend/calendar.mjs';
import { getExportRows } from './scheduleView.js';

const slug = value => value.replace(/[^a-zA-Z0-9-]/g, '_');
const heads = ['Hora', ...DAYS];

export async function exportSchedule(format, view, rooms) {
    const suffix = (view.original ? 'Original_' : 'Genetico_') + (rooms.length === 1 ? slug(rooms[0].name) : 'Grupos_activos');
    if (format === 'xlsx') {
        const XLSX = await import('xlsx');
        const book = XLSX.utils.book_new();
        for (const room of rooms) {
            const rows = getExportRows(view, room);
            const sheet = XLSX.utils.aoa_to_sheet([
                [view.original ? 'HORARIO ORIGINAL · ITI' : 'HORARIO GENÉTICO'], [room.sourceTitle ?? room.name], [], heads, ...rows,
            ]);
            sheet['!cols'] = [{ wch: 19 }, ...DAYS.map(() => ({ wch: 37 }))];
            sheet['!rows'] = [{}, {}, {}, {}, ...rows.map(() => ({ hpt: 38 }))];
            XLSX.utils.book_append_sheet(book, sheet, slug(room.name).slice(0, 31), true);
        }
        XLSX.writeFile(book, `Horario_${suffix}.xlsx`);
        return;
    }
    const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
    const pdf = new jsPDF({ orientation: 'landscape', format: 'a4' });
    rooms.forEach((room, index) => {
        if (index) pdf.addPage();
        pdf.setFontSize(16);
        pdf.text(view.original ? 'Horario original de Excel' : 'Horario genético', 14, 17);
        pdf.setFontSize(11);
        pdf.text(`${room.sourceTitle ?? room.name} | ${room.shift}`, 14, 24);
        autoTable(pdf, {
            startY: 30, head: [heads], body: getExportRows(view, room), theme: 'grid',
            headStyles: { fillColor: [34, 57, 115] },
            styles: { fontSize: 8, cellPadding: 2, valign: 'middle', overflow: 'linebreak' },
            columnStyles: { 0: { cellWidth: 28 } }, rowPageBreak: 'avoid',
        });
    });
    pdf.save(`Horario_${suffix}.pdf`);
}
