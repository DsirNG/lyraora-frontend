const decoder = new TextDecoder("ascii");

function readU16(bytes, offset) {
    return bytes[offset] | (bytes[offset + 1] << 8);
}

function readU32(bytes, offset) {
    return (
        bytes[offset] |
        (bytes[offset + 1] << 8) |
        (bytes[offset + 2] << 16) |
        (bytes[offset + 3] << 24)
    ) >>> 0;
}

function parseCurBytes(bytes) {
    if (!bytes || bytes.length < 22 || readU16(bytes, 0) !== 0) return null;
    const type = readU16(bytes, 2);
    const count = readU16(bytes, 4);
    if ((type !== 1 && type !== 2) || count === 0 || 6 + count * 16 > bytes.length) return null;
    let bestOffset = -1;
    let bestSize = 0;
    for (let i = 0; i < count; i += 1) {
        const entry = 6 + i * 16;
        const size = Math.max(bytes[entry] || 256, bytes[entry + 1] || 256);
        const len = readU32(bytes, entry + 8);
        const start = readU32(bytes, entry + 12);
        if (len === 0 || start < 6 + count * 16 || start + len > bytes.length) continue;
        if (size > bestSize) {
            bestSize = size;
            bestOffset = entry;
        }
    }
    if (bestOffset < 0) return null;
    const width = bytes[bestOffset] || 256;
    const height = bytes[bestOffset + 1] || 256;
    const hotspotX = type === 2 ? readU16(bytes, bestOffset + 4) : Math.floor(width / 2);
    const hotspotY = type === 2 ? readU16(bytes, bestOffset + 6) : Math.floor(height / 2);
    const payloadLength = readU32(bytes, bestOffset + 8);
    const payloadOffset = readU32(bytes, bestOffset + 12);

    // Promote selected frame to a single-entry ICO so browsers render it natively inside <img>.
    const ico = new Uint8Array(22 + payloadLength);
    ico.set(bytes.subarray(0, 6), 0);
    ico[2] = 1;
    ico[3] = 0;
    ico[4] = 1;
    ico[5] = 0;
    ico.set(bytes.subarray(bestOffset, bestOffset + 16), 6);
    ico[10] = 1;
    ico[11] = 0;
    ico[12] = 32;
    ico[13] = 0;
    ico[18] = 22;
    ico[19] = 0;
    ico[20] = 0;
    ico[21] = 0;
    ico.set(bytes.subarray(payloadOffset, payloadOffset + payloadLength), 22);

    const blob = new Blob([ico], { type: "image/x-icon" });
    return {
        width,
        height,
        defaultX: width > 1 ? Math.max(0, Math.min(1, hotspotX / (width - 1))) : 0,
        defaultY: height > 1 ? Math.max(0, Math.min(1, hotspotY / (height - 1))) : 0,
        previewUrl: URL.createObjectURL(blob),
    };
}

function findFirstAniIcon(bytes, start, end, depth = 0) {
    if (depth > 2) return null;
    for (let pos = start; pos + 8 <= end;) {
        const id = decoder.decode(bytes.subarray(pos, pos + 4));
        const len = readU32(bytes, pos + 4);
        if (len > end - pos - 8) return null;
        const data = pos + 8;
        if (id === "LIST" && len >= 4 && decoder.decode(bytes.subarray(data, data + 4)) === "fram") {
            const nested = findFirstAniIcon(bytes, data + 4, data + len, depth + 1);
            if (nested) return nested;
        } else if (id === "icon" && len >= 22) {
            return bytes.subarray(data, data + len);
        }
        pos = data + len + (len % 2);
    }
    return null;
}

export function parseCursorPreview(rawBytes, filename = "") {
    const bytes = rawBytes instanceof Uint8Array ? rawBytes : new Uint8Array(rawBytes);
    const ext = filename.toLowerCase().endsWith(".ani") ? ".ani" : ".cur";
    if (ext === ".ani") {
        if (bytes.length < 48 || decoder.decode(bytes.subarray(0, 4)) !== "RIFF" || decoder.decode(bytes.subarray(8, 12)) !== "ACON") {
            return null;
        }
        const first = findFirstAniIcon(bytes, 12, bytes.length);
        return first ? parseCurBytes(first) : null;
    }
    return parseCurBytes(bytes);
}

export const CURSOR_ROLES = [
    "Arrow", "Help", "AppStarting", "Wait", "Crosshair", "IBeam", "NWPen", "No",
    "SizeNS", "SizeWE", "SizeNWSE", "SizeNESW", "SizeAll", "UpArrow", "Hand", "Pin", "Person",
];

export async function extractCursorPreviewsFromZip(zip, manifest) {
    const entries = [];
    if (!manifest?.cursors) return entries;
    for (const role of CURSOR_ROLES) {
        const path = manifest.cursors[role];
        if (!path || typeof path !== "string") continue;
        const file = zip.file(path);
        if (!file) continue;
        try {
            const bytes = await file.async("uint8array");
            const parsed = parseCursorPreview(bytes, path);
            if (parsed) entries.push({ role, ...parsed });
        } catch {
            // Skip unreadable roles while keeping the remaining previews usable.
        }
    }
    return entries;
}

export function revokeCursorPreviews(previews) {
    for (const item of previews || []) {
        if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
    }
}
