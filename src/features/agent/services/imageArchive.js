import { mediaDownloadUrl } from "@shared/utils/mediaDownloadUrl";
import { get, isRequestCancelled } from "@api";
export { isRequestCancelled };

// Signed storage links and Markdown URLs must never receive a workspace token.
async function readImage(image, signal) {
    if (typeof image.readOriginal === "function")
        try {
            return await image.readOriginal(signal);
        } catch (error) {
            if (signal.aborted || isRequestCancelled(error) || [401,403,404].includes(error?.response?.status)) throw error;
            return image.readOriginal(signal);
        }
    for (const url of new Set([image.publicUrl, image.url].filter(Boolean))) {
        try {
            if (url.startsWith("data:image/")) {
                const [header, data] = url.split(",");
                return new Blob(
                    [Uint8Array.from(atob(data), (c) => c.charCodeAt(0))],
                    { type: header.slice(5, -7) },
                );
            }
            const blob = await get(mediaDownloadUrl(url), undefined, {
                baseURL: "",
                withToken: false,
                withCredentials: false,
                responseType: "blob",
                _skipAuthRecovery: true,
                _silent: true,
                _sensitive: true,
                _skipRetry: true,
                dedupe: false,
                signal,
            });
            if (
                blob.size &&
                (blob.type.startsWith("image/") ||
                    blob.type === "application/octet-stream")
            )
                return blob;
        } catch (error) {
            if (signal.aborted || isRequestCancelled(error)) throw error;
        }
    }
    throw new Error("Image unavailable");
}
export async function imageArchive(images, signal, onProgress) {
    const { default: JSZip } = await import("jszip");
    const zip = new JSZip();
    let size = 0;
    const stop = new AbortController();
    const results = new Array(images.length);
    let next = 0, completed = 0;
    async function worker() {
        while (next < images.length) {
            signal.throwIfAborted();
            stop.signal.throwIfAborted();
            const index = next++;
            const deadline = AbortSignal.timeout(45000);
            const pageSignal = AbortSignal.any([signal, stop.signal, deadline]);
            try {
                const blob = await readImage(images[index], pageSignal);
                pageSignal.throwIfAborted();
                size += blob.size;
                if (size > 256 * 1024 * 1024) throw new RangeError('Archive too large');
                results[index] = {type:blob.type, bytes:await blob.arrayBuffer()};
                pageSignal.throwIfAborted();
                onProgress(++completed);
            } catch (error) {
                if (signal.aborted || error instanceof RangeError) throw error;
                throw Object.assign(new Error('Image unavailable', {cause:error}), {page:index+1});
            }
        }
    }
    try { await Promise.all(Array.from({length:Math.min(4,images.length)},worker)); }
    finally { stop.abort(); }
    for (const [index, image] of images.entries()) {
        const blob = results[index];

        const mime = blob.type.split(";")[0].split("/")[1];
        const ext =
            { jpeg: "jpg", "svg+xml": "svg" }[mime] ||
            (/^(png|gif|webp|avif|bmp|jpg)$/.test(mime)
                ? mime
                : image.url?.match(
                      /\.(png|jpe?g|gif|webp|avif|bmp)(?:[?#]|$)/i,
                  )?.[1] || "bin");
        const title = (image.title || "image")
            .replace(/\.[a-z0-9]+$/i, "")
            .replace(/[\\/:*?"<>|]/g, "_")
            .slice(0, 64);
        zip.file(
            `${String(index + 1).padStart(3, "0")}-${title}.${ext}`,
            blob.bytes,
        );

    }
    signal.throwIfAborted();
    return zip.generateAsync({ type: "blob", streamFiles: true });
}
