const express = require('express');
const cors = require('cors');
const path = require('node:path');
const { Worker } = require('node:worker_threads');

const app = express();
const port = Number(process.env.PORT || 3001);
const workerPath = path.join(__dirname, '../backend/solver-worker.mjs');
let activeWorkers = 0;

app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.post('/api/solve', (req, res) => {
    if (activeWorkers >= 4) return res.status(503).json({ error: 'Hay varias búsquedas activas. Intenta de nuevo en unos segundos.' });
    const worker = new Worker(workerPath, { workerData: req.body });
    activeWorkers++;
    const timeout = setTimeout(() => {
        if (!res.headersSent && !res.destroyed) res.status(504).json({ error: 'La búsqueda alcanzó el tiempo máximo.' });
        void worker.terminate();
    }, 45_000);
    res.on('close', () => {
        if (!res.writableEnded) void worker.terminate();
    });
    worker.once('message', result => {
        if (res.destroyed || res.headersSent) return;
        res.status(result.status === 'invalid_input' ? 400 : 200).json(result);
    });
    worker.once('error', error => {
        console.error(error);
        if (!res.headersSent && !res.destroyed) res.status(500).json({ error: 'La búsqueda falló.' });
    });
    worker.once('exit', () => {
        clearTimeout(timeout);
        activeWorkers--;
        if (!res.headersSent && !res.destroyed) res.status(500).json({ error: 'La búsqueda se interrumpió.' });
    });
});

app.listen(port, '127.0.0.1', () => console.log('API genética disponible en http://127.0.0.1:' + port));
