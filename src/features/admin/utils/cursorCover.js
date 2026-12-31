export class CursorCoverError extends Error {
    constructor(code) { super(code); this.code = code; }
}

function loadImage(url, signal) {
    return new Promise((resolve, reject) => {
        const image = new Image();
        const cleanup = () => { image.onload = null; image.onerror = null; signal?.removeEventListener("abort", abort); };
        const abort = () => { cleanup(); image.src = ""; reject(new DOMException("Aborted", "AbortError")); };
        image.onload = () => {
            cleanup();
            if (image.naturalWidth > 0 && image.naturalHeight > 0) resolve(image);
            else reject(new CursorCoverError("coverInvalidImage"));
        };
        image.onerror = () => { cleanup(); reject(new CursorCoverError("coverInvalidImage")); };
        if (signal?.aborted) { abort(); return; }
        signal?.addEventListener("abort", abort, { once: true });
        image.src = url;
    });
}

async function canvasPng(canvas, signal) {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    signal?.throwIfAborted();
    if (!blob) throw new CursorCoverError("coverGenerationFailed");
    return blob;
}

async function toPng(image, signal) {
    signal?.throwIfAborted();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new CursorCoverError("coverGenerationFailed");
    context.drawImage(image, 0, 0);
    return canvasPng(canvas, signal);
}

// PNG and JPEG uploads retain their original bytes and dimensions. WebP is converted at its native resolution.
export async function prepareCursorCover(file, { signal } = {}) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    signal?.throwIfAborted();
    const png = [137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => bytes[i] === byte);
    const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
    const webp = String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" && String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP";
    if (!png && !jpeg && !webp) throw new CursorCoverError("coverUnsupported");
    const type = png ? "image/png" : jpeg ? "image/jpeg" : "image/webp";
    const url = URL.createObjectURL(new Blob([bytes], { type }));
    try {
        const image = await loadImage(url, signal);
        const name = (file.name || "cover").replace(/[.][^.]+$/, "");
        return new File([webp ? await toPng(image, signal) : bytes], `${name}.${jpeg ? "jpg" : "png"}`, { type: jpeg ? "image/jpeg" : "image/png" });
    } finally { URL.revokeObjectURL(url); }
}

// Match the desktop's multi-role presentation, reading the largest native frames. Original cursor files stay intact.
export async function generateCursorCover(previews, { signal } = {}) {
    const cursor = previews.find((item) => item.role === "Arrow") || previews[0];
    if (!cursor) throw new CursorCoverError("coverNoCursor");
    const image = await loadImage(cursor.previewUrl, signal);
    const companions = [];
    for (const [role, x, y, scale, opacity] of [["Hand", -0.65, 0.14, 0.51, 0.72], ["Wait", 0.65, -0.13, 0.47, 0.74], ["IBeam", 0.57, 0.35, 0.4, 0.62]]) {
        const preview = previews.find((item) => item.role === role && item !== cursor);
        if (!preview) continue;
        try { companions.push({ image: await loadImage(preview.previewUrl, signal), x, y, scale, opacity }); }
        catch (error) { if (signal?.aborted) throw error; }
    }
    signal?.throwIfAborted();
    if (!companions.length) return new File([await toPng(image, signal)], "cursor-cover.png", { type: "image/png" });
    const size = Math.max(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(size * 3.4); canvas.height = Math.ceil(size * 2.25);
    const context = canvas.getContext("2d");
    if (!context) throw new CursorCoverError("coverGenerationFailed");
    context.imageSmoothingEnabled = true; context.imageSmoothingQuality = "high";
    for (const item of [...companions, { image, x: 0, y: 0, scale: 1, opacity: 1 }]) {
        const factor = Math.min(1, size * item.scale / Math.max(item.image.naturalWidth, item.image.naturalHeight));
        const width = item.image.naturalWidth * factor, height = item.image.naturalHeight * factor;
        context.globalAlpha = item.opacity;
        context.drawImage(item.image, canvas.width / 2 + item.x * size - width / 2, canvas.height / 2 + item.y * size - height / 2, width, height);
    }
    return new File([await canvasPng(canvas, signal)], "cursor-cover.png", { type: "image/png" });
}
