export async function requestSchedule(input, signal, onProgress) {
    const response = await fetch('/api/solve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson' },
        body: JSON.stringify(input),
        signal,
    });
    const type = response.headers.get('content-type') ?? '';
    if (type.includes('application/json')) return response.json();
    if (!type.includes('application/x-ndjson')) throw new Error('No se pudo conectar con el generador de horarios.');

    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let pending = '';
    try {
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            const lines = (pending + value).split('\n');
            pending = lines.pop();
            for (const line of lines) {
                const message = JSON.parse(line);
                if (message.type === 'result') return message.result;
                onProgress(message.entry);
            }
        }
        throw new Error('Se interrumpió la conexión con el generador de horarios.');
    } finally {
        reader.releaseLock();
    }
}
