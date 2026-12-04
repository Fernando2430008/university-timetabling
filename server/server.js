const express = require('express');
const cors = require('cors');

const app = express();
const port = Number(process.env.PORT || 3001);
let activeSearches = 0;

app.use('/api/solve', cors(), express.json({ limit: '1mb' }));
app.post('/api/solve', async (req, res) => {
    if (activeSearches >= 4) return res.status(503).json({ error: 'Hay varias búsquedas activas. Intenta de nuevo en unos segundos.' });
    activeSearches++;
    const controller = new AbortController();
    const stream = req.get('Accept') === 'application/x-ndjson';
    function sendResult(status, result) {
        if (res.destroyed || res.writableEnded) return;
        if (stream && res.headersSent) {
            res.end(JSON.stringify({ type: 'result', result }) + '\n');
        } else {
            res.status(status).json(result);
        }
    }
    const timeout = setTimeout(() => {
        sendResult(504, { status: 'error', error: 'La búsqueda alcanzó el tiempo máximo.' });
        controller.abort();
    }, 45_000);
    res.on('close', () => { if (!res.writableEnded) controller.abort(); });
    try {
        const { solveTimetableAsync } = await import('../backend/genetic.mjs');
        const result = await solveTimetableAsync(req.body, entry => {
            if (!stream || res.destroyed || res.writableEnded) return;
            timeout.refresh();
            if (!res.headersSent) res.type('application/x-ndjson');
            res.write(JSON.stringify({ type: 'progress', entry }) + '\n');
        }, controller.signal);
        sendResult(200, result);
    } catch (error) {
        if (controller.signal.aborted) return;
        const { TimetableError } = await import('../backend/timetable.mjs');
        if (error instanceof TimetableError) {
            sendResult(error.status === 'invalid_input' ? 400 : 200,
                { status: error.status, error: error.message, details: error.details, diagnostics: error.diagnostics });
        } else {
            console.error(error);
            sendResult(500, { status: 'error', error: 'La búsqueda falló. Verifica que Python y DEAP estén instalados.' });
        }
    } finally {
        clearTimeout(timeout);
        activeSearches--;
    }
});

module.exports = app;
if (require.main === module) {
    app.listen(port, '127.0.0.1', () => console.log('API genética disponible en http://127.0.0.1:' + port));
}
