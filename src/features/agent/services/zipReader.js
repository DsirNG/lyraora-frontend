export function zipReader() {
    const worker = new Worker(
        new URL("./zipPreview.worker.js", import.meta.url),
        { type: "module" },
    );
    const jobs = new Map();
    let seq = 0,
        closed = false;
    function close() {
        closed = true;
        worker.terminate();
        for (const job of jobs.values()) job.finish();
    }
    worker.onerror = close;
    worker.onmessage = ({ data }) => jobs.get(data.id)?.finish(data.value);
    function send(payload, signal) {
        return new Promise((resolve, reject) => {
            if (closed || signal?.aborted) return reject(Error("closed"));
            const id = ++seq;
            const timer = setTimeout(close, 30000);
            const abort = () => finish();
            function finish(value) {
                clearTimeout(timer);
                jobs.delete(id);
                signal?.removeEventListener("abort", abort);
                if (value) resolve(value);
                else reject(Error("ZIP read failed"));
            }
            jobs.set(id, { finish });
            signal?.addEventListener("abort", abort, { once: true });
            worker.postMessage(
                { id, ...payload },
                payload.bytes ? [payload.bytes] : [],
            );
        });
    }
    return {
        close,
        index: (bytes) => send({ bytes }),
        read: (path, signal) => send({ path }, signal),
    };
}
