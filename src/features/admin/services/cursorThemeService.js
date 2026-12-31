import { get, post, put } from "@api";

const root = "/api/admin/cursor-themes";
const uploadRoot = `${root}/uploads`;

async function sha256Hex(file) {
    const buffer = await file.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", buffer);
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export const cursorThemeService = {
    list: (_params, config) => get(root, undefined, config),
    downloadPackage: (urlOrId, { signal, themeId } = {}) => themeId
        ? get(`${root}/${encodeURIComponent(themeId)}/download`, undefined, {
            signal, responseType: "arraybuffer", timeout: 300000,
            _silent: true, _sensitive: true,
            headers: { Accept: "application/zip" },
        })
        : get(urlOrId, undefined, {
            signal, baseURL: "", responseType: "arraybuffer", timeout: 300000,
            withToken: false, withCredentials: false, _skipAuthRecovery: true, _silent: true, _sensitive: true,
            headers: { "Content-Type": undefined, Accept: "application/zip" },
        }),
    save: (draft, config) => draft.revision
        ? put(`${root}/${encodeURIComponent(draft.id)}`, draft, config)
        : post(root, draft, config),
    async uploadMultipart(file, { sha256, signal, _silent = true, onProgress } = {}) {
        const digest = sha256 || await sha256Hex(file);
        const init = await post(`${uploadRoot}/init`, {
            filename: file.name,
            contentType: file.type || "application/octet-stream",
        }, { signal, _silent, timeout: 30000 });
        const chunkSize = init.chunkSize || 8 * 1024 * 1024;
        const parts = [];
        try {
            let offset = 0;
            let partNumber = 1;
            while (offset < file.size) {
                const slice = file.slice(offset, Math.min(file.size, offset + chunkSize));
                const query = `storedName=${encodeURIComponent(init.storedName)}&uploadId=${encodeURIComponent(init.uploadId)}&partNumber=${partNumber}`;
                const part = await post(`${uploadRoot}/part?${query}`, slice, {
                    signal,
                    _silent,
                    timeout: 60000,
                    headers: { "Content-Type": "application/octet-stream" },
                });
                parts.push({ partNumber: part.partNumber, etag: part.etag });
                offset += slice.size;
                partNumber += 1;
                if (onProgress && file.size > 0) {
                    onProgress(Math.min(99, Math.round((offset / file.size) * 100)));
                }
            }
            const completed = await post(`${uploadRoot}/complete`, {
                storedName: init.storedName,
                uploadId: init.uploadId,
                originalName: file.name,
                byteSize: file.size,
                sha256: digest,
                parts,
            }, { signal, _silent, timeout: 60000 });
            if (onProgress) onProgress(100);
            return { ...completed, sha256: digest };
        } catch (error) {
            post(`${uploadRoot}/abort`, { storedName: init.storedName, uploadId: init.uploadId }, { _silent: true }).catch(() => {});
            throw error;
        }
    },
};
