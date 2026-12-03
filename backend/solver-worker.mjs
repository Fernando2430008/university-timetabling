import { parentPort, workerData } from 'node:worker_threads';
import { solveTimetable } from './genetic.mjs';
import { TimetableError } from './timetable.mjs';

try {
    parentPort.postMessage(solveTimetable(workerData));
} catch (error) {
    if (!(error instanceof TimetableError)) throw error;
    parentPort.postMessage({ status: error.status, error: error.message, details: error.details, diagnostics: error.diagnostics });
}
