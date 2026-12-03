import { solveTimetable } from '../../../backend/genetic.mjs';
import { TimetableError } from '../../../backend/timetable.mjs';

self.onmessage = ({ data }) => {
    try {
        const result = solveTimetable(data, entry => self.postMessage({ type: 'progress', entry }), data.initialSchedule);
        self.postMessage({ type: 'result', result });
    } catch (error) {
        const result = error instanceof TimetableError
            ? { status: error.status, error: error.message, details: error.details, diagnostics: error.diagnostics }
            : { status: 'error', error: 'La búsqueda falló. Vuelve a ejecutarla.' };
        self.postMessage({ type: 'result', result });
    }
};
