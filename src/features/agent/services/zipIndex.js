import JSZip from "jszip";
const MB = 1024 * 1024;
const types = new Map(
    Object.entries({
        png: "image/png",
        jpg: "image/jpeg",
        jpeg: "image/jpeg",
        webp: "image/webp",
        gif: "image/gif",
        avif: "image/avif",
        bmp: "image/bmp",
    }),
);
export async function indexZip(bytes) {
    if (!bytes.byteLength || bytes.byteLength > 32 * MB) throw Error("size");
    const zip = await JSZip.loadAsync(bytes, { createFolders: false });
    const entries = Object.values(zip.files);
    if (entries.length > 500) throw Error("count");
    let total = 0;
    const files = [];
    for (const entry of entries) {
        const path = entry.name;
        if (
            entry.dir ||
            /(^|\/)(__MACOSX|\.DS_Store|\._[^/]*)($|\/)/i.test(path)
        )
            continue;
        if (
            path !== entry.unsafeOriginalName ||
            path.length > 512 ||
            path.includes("\\") ||
            Array.from(path).some((character) => character.charCodeAt(0) < 32)
        )
            throw Error("path");
        const size = entry._data?.uncompressedSize ?? 0;
        total += size;
        if (
            !Number.isSafeInteger(size) ||
            size < 0 ||
            size > 32 * MB ||
            total > 256 * MB
        )
            throw Error("size");
        const ext = path.split(".").pop().toLowerCase();
        const type =
            types.get(ext) ||
            (/^(txt|md|json|csv|py|js|ts|css|html|xml|log|yaml|yml)$/.test(
                ext,
            ) && size <= 256 * 1024
                ? "text/plain"
                : "application/octet-stream");
        files.push({ path, size, type });
    }
    const order = new Intl.Collator("zh-CN", {
        numeric: true,
        sensitivity: "base",
    });
    files.sort((a, b) => order.compare(a.path, b.path));
    if (!files.length) throw Error("empty");
    return {
        files,
        read(path) {
            const item = files.find((file) => file.path === path);
            if (!item) throw Error("missing");
            return new Promise((resolve, reject) => {
                const stream = zip.files[path].internalStream("uint8array");
                let length = 0;
                const chunks = [];
                stream
                    .on("data", (chunk) => {
                        length += chunk.length;
                        if (length > item.size) {
                            stream.pause();
                            reject(Error("size"));
                            return;
                        }
                        chunks.push(chunk);
                    })
                    .on("error", reject)
                    .on("end", () => {
                        if (length !== item.size)
                            return reject(Error("length"));
                        resolve(new Blob(chunks, { type: item.type }));
                    })
                    .resume();
            });
        },
    };
}
