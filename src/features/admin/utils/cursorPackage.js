import { CURSOR_ROLES } from "./cursorParser.js";

const aliases = {
    Arrow: ["arrow", "normal", "default", "正常选择", "普通选择"],
    Help: ["help", "帮助选择", "帮助"],
    AppStarting: ["appstarting", "working", "后台运行"],
    Wait: ["wait", "busy", "忙碌", "忙"],
    Crosshair: ["crosshair", "precision", "精确选择", "精准选择"],
    IBeam: ["ibeam", "text", "文本选择", "文字选择"],
    NWPen: ["nwpen", "handwriting", "pen", "手写"],
    No: ["no", "unavailable", "unavail", "禁止", "不可用"],
    SizeNS: ["sizens", "垂直调整", "纵向调整"],
    SizeWE: ["sizewe", "水平调整", "横向调整"],
    SizeNWSE: ["sizenwse", "对角线调整1", "斜向调整1"],
    SizeNESW: ["sizenesw", "对角线调整2", "斜向调整2"],
    SizeAll: ["sizeall", "move", "移动"],
    UpArrow: ["uparrow", "alternate", "候选选择", "备用选择"],
    Hand: ["hand", "link", "linkpointer", "链接选择", "链接"],
    Pin: ["pin", "位置选择"],
    Person: ["person", "人员选择"],
};
const cursorExtension = /[.](cur|ani)$/i;
const imageExtension = /[.](png|jpg|jpeg)$/i;
const basename = (path) => path.split("/").pop();
const stem = (path) => basename(path).replace(/[.][^.]+$/, "");
const extension = (path) => path.slice(path.lastIndexOf(".")).toLowerCase();
const directory = (path) => path.slice(0, -basename(path).length);

export class CursorPackageError extends Error {
    constructor(code, values = {}) {
        super(code);
        this.code = code;
        this.values = values;
    }
}
const fail = (code, values) => { throw new CursorPackageError(code, values); };
const chooseTheme = (themes) => {
    const error = new CursorPackageError("packageMultipleThemes");
    error.themes = themes;
    throw error;
};

function safePath(path) {
    return typeof path === "string" && path.length > 0 && !/[\\<>:"|?*]/.test(path) &&
        !Array.from(path).some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127) &&
        path.split("/").every((part) => part && part !== "." && part !== "..");
}

function guessRole(path) {
    const name = stem(path).toLowerCase().replace(/[^a-z0-9一-龥]/g, "");
    const entries = Object.entries(aliases);
    const exact = entries.find(([, names]) => names.includes(name));
    if (exact) return exact[0];
    return entries.flatMap(([role, names]) => names
        .filter((alias) => alias.length > 2 && name.includes(alias))
        .map((alias) => ({ role, length: alias.length })))
        .sort((a, b) => b.length - a.length)[0]?.role;
}

function validIcon(bytes, allowIco = false) {
    if (bytes.length < 22) return false;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const type = view.getUint16(2, true);
    const count = view.getUint16(4, true);
    if (view.getUint16(0, true) !== 0 || (type !== 2 && !(allowIco && type === 1)) || !count || 6 + count * 16 > bytes.length) return false;
    for (let i = 0; i < count; i += 1) {
        const offset = 6 + i * 16;
        const size = view.getUint32(offset + 8, true);
        const start = view.getUint32(offset + 12, true);
        if (!size || start < 6 + count * 16 || start + size > bytes.length) return false;
        if (type === 2 && (view.getUint16(offset + 4, true) >= (bytes[offset] || 256) || view.getUint16(offset + 6, true) >= (bytes[offset + 1] || 256))) return false;
    }
    return true;
}

function validCursor(bytes, path) {
    if (extension(path) === ".cur") return validIcon(bytes);
    if (bytes.length < 48) return false;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const tag = (offset) => String.fromCharCode(...bytes.subarray(offset, offset + 4));
    if (tag(0) !== "RIFF" || tag(8) !== "ACON" || view.getUint32(4, true) !== bytes.length - 8) return false;
    let frames = 0;
    let header = false;
    const chunks = (start, end, inFrames = false) => {
        let offset = start;
        while (offset + 8 <= end) {
            const length = view.getUint32(offset + 4, true);
            const data = offset + 8;
            if (length > end - data) return false;
            if (tag(offset) === "anih" && !inFrames) header = length >= 36;
            if (tag(offset) === "LIST" && !inFrames && length >= 4 && tag(data) === "fram") {
                if (!chunks(data + 4, data + length, true)) return false;
            } else if (tag(offset) === "icon" && inFrames) {
                if (!validIcon(bytes.subarray(data, data + length), true)) return false;
                frames += 1;
            }
            offset = data + length + (length % 2);
        }
        return offset === end;
    };
    return chunks(12, bytes.length) && header && frames > 0;
}

async function readFile(entry) {
    try { return await entry.async("uint8array"); }
    catch { return fail("packageFileUnreadable", { file: entry.name }); }
}

function detectRoles(files) {
    const roles = {};
    for (const entry of files) {
        const role = guessRole(entry.name) || (files.length === 1 ? "Arrow" : null);
        if (!role) continue;
        (roles[role] ||= []).push(entry.name);
    }
    for (const [role, paths] of Object.entries(roles)) {
        // A CUR beside the identically named ANI is its static fallback, not a separate variant.
        roles[role] = paths.filter((path) => extension(path) === ".ani" || !paths.some((other) => other.toLowerCase() === path.replace(/[.]cur$/i, ".ani").toLowerCase())).sort();
    }
    return roles;
}

function detectThemes(manifests, cursorFiles) {
    const themes = manifests.map((entry) => ({ id: entry.name, title: directory(entry.name).replace(/\/$/, ""), manifestPath: entry.name, roles: {} }));
    const loose = cursorFiles.filter((entry) => !manifests.some((manifest) => entry.name.startsWith(directory(manifest.name))));
    if (!loose.length) return themes;
    const arrowRoots = [...new Set(loose.filter((entry) => guessRole(entry.name) === "Arrow").map((entry) => directory(entry.name)))];
    // Arrow directories anchor independent themes. Other role subfolders remain part of that theme.
    const roots = arrowRoots.length > 1 ? arrowRoots : [""];
    for (const root of roots) {
        const files = loose.filter((entry) => entry.name.startsWith(root) && !roots.some((other) => other !== root && other.startsWith(root) && entry.name.startsWith(other)));
        const outerFolder = files[0]?.name.split("/")[0];
        const title = root.replace(/\/$/, "") || (files.every((entry) => entry.name.startsWith(`${outerFolder}/`)) ? outerFolder : "");
        themes.push({ id: `folder:${root}`, title, roles: detectRoles(files), files: files.map((entry) => entry.name) });
    }
    return themes;
}

export async function cursorPackageSha256(bytes) {
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

// Open and inspect once; a collection can normalize each theme without repeatedly opening the source ZIP.
export async function inspectCursorPackage(bytes) {
    const { default: JSZip } = await import("jszip");
    let source;
    try { source = await JSZip.loadAsync(bytes); }
    catch { return fail("packageZipUnreadable"); }
    const files = Object.values(source.files).filter((entry) => !entry.dir && !entry.name.startsWith("__MACOSX/"));
    const supported = files.filter((entry) => cursorExtension.test(entry.name) || imageExtension.test(entry.name) || basename(entry.name).toLowerCase() === "manifest.json");
    const index = new Map();
    for (const entry of supported) {
        if (!safePath(entry.unsafeOriginalName || entry.name) || ((Number(entry.unixPermissions) & 0xf000) === 0xa000)) fail("packageUnsafePath", { file: entry.name });
        const key = entry.name.toLowerCase();
        if (index.has(key)) fail("packageDuplicateFile", { file: entry.name });
        index.set(key, entry);
    }
    const manifests = supported.filter((entry) => basename(entry.name).toLowerCase() === "manifest.json");
    const cursorFiles = supported.filter((entry) => cursorExtension.test(entry.name));
    if (!cursorFiles.length) fail("packageNoCursors");
    const themes = detectThemes(manifests, cursorFiles);
    return { supported, index, themes, sourceHash: await cursorPackageSha256(bytes) };
}

// Normalize paths and the manifest; cursor payloads (all resolutions, frames and hotspots) stay byte-for-byte intact.
export async function readCursorPackage(bytes, options = {}) {
    const { default: JSZip } = await import("jszip");
    const { supported, index, themes, sourceHash } = options.archive || await inspectCursorPackage(bytes);
    let metadata = {};
    const mapping = {};
    const theme = options.themeId !== undefined ? themes.find((item) => item.id === options.themeId) : themes.length === 1 ? themes[0] : null;
    if (!theme) chooseTheme(themes);
    const manifestFile = theme.manifestPath ? index.get(theme.manifestPath.toLowerCase()) : null;
    if (manifestFile) {
        try { metadata = JSON.parse(new TextDecoder().decode(await readFile(manifestFile)).replace(/^\uFEFF/, "")); }
        catch (error) {
            if (error instanceof CursorPackageError) throw error;
            fail("packageManifestInvalid");
        }
        if (!metadata || metadata.schemaVersion !== 1 || !metadata.cursors || Array.isArray(metadata.cursors) || typeof metadata.cursors !== "object") fail("packageManifestInvalid");
        const root = manifestFile.name.slice(0, -basename(manifestFile.name).length);
        for (const [role, path] of Object.entries(metadata.cursors)) {
            if (!CURSOR_ROLES.includes(role) || !safePath(path) || !cursorExtension.test(path)) fail("packageManifestInvalid");
            const entry = index.get((root + path).toLowerCase());
            if (!entry) fail("packageFileMissing", { file: path });
            mapping[role] = entry;
        }
        if (metadata.preview) {
            if (!safePath(metadata.preview) || !imageExtension.test(metadata.preview)) fail("packageManifestInvalid");
            metadata = { ...metadata, preview: root + metadata.preview };
            if (!index.has(metadata.preview.toLowerCase())) fail("packageFileMissing", { file: metadata.preview });
        }
    } else {
        for (const role of Object.keys(options.cursorFiles || {})) {
            if (!Object.hasOwn(theme.roles, role)) fail("packageManifestInvalid");
        }
        for (const [role, paths] of Object.entries(theme.roles)) {
            const selected = Object.hasOwn(options.cursorFiles || {}, role) ? options.cursorFiles[role] : paths.length === 1 ? paths[0] : undefined;
            if (selected === undefined) chooseTheme(themes);
            if (selected === null && role !== "Arrow") continue;
            if (!paths.includes(selected)) fail("packageManifestInvalid");
            mapping[role] = index.get(selected.toLowerCase());
        }
    }
    if (!mapping.Arrow) fail("packageArrowMissing");
    const zip = new JSZip();
    const cursors = {};
    for (const role of CURSOR_ROLES) {
        const entry = mapping[role];
        if (!entry) continue;
        const data = await readFile(entry);
        if (!validCursor(data, entry.name)) fail("packageCursorInvalid", { file: entry.name });
        const path = `cursors/${role}${extension(entry.name)}`;
        zip.file(path, data, { date: new Date(1980, 0, 1), createFolders: false });
        cursors[role] = path;
    }
    const fallbackTitle = options.title || theme.title || stem(options.filename || "cursor-theme.zip");
    const hasChoices = themes.length > 1 || Object.values(theme.roles).some((paths) => paths.length > 1);
    const identity = hasChoices ? await cursorPackageSha256(new TextEncoder().encode(JSON.stringify([sourceHash, theme.id, Object.entries(mapping).sort().map(([role, entry]) => [role, entry.name])]))) : sourceHash;
    const id = options.id || (!options.collection && metadata.id) || `theme-${identity.slice(0, 24)}`;
    const version = metadata.version || options.version || "1.0.0";
    if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(id) || typeof version !== "string" || version.length > 32 || !/^[0-9]+[.][0-9]+[.][0-9]+(?:-[a-zA-Z0-9.-]+)?$/.test(version)) fail("packageManifestInvalid");
    const manifest = {
        schemaVersion: 1, id, title: metadata.title || fallbackTitle.slice(0, 80),
        description: metadata.description || "", author: metadata.author || "", version,
        animated: Object.values(cursors).some((path) => extension(path) === ".ani"), cursors,
    };
    for (const [field, max] of [["title", 80], ["description", 2000], ["author", 80]]) {
        if (typeof manifest[field] !== "string" || manifest[field].length > max || (field === "title" && !manifest[field].trim())) fail("packageManifestInvalid");
    }
    const previewRoot = manifestFile ? directory(manifestFile.name) : theme.id.slice("folder:".length);
    const nestedThemeRoots = themes.filter((item) => item !== theme).map((item) => item.manifestPath ? directory(item.manifestPath) : item.id.slice("folder:".length)).filter((root) => root && root.startsWith(previewRoot));
    const preview = metadata.preview ? index.get(metadata.preview.toLowerCase()) : supported.find((entry) => entry.name.startsWith(previewRoot) && !nestedThemeRoots.some((root) => entry.name.startsWith(root)) && imageExtension.test(entry.name) && /^(preview|cover|预览|封面)$/i.test(stem(entry.name)));
    if (preview) {
        manifest.preview = `preview${extension(preview.name)}`;
        zip.file(manifest.preview, await readFile(preview), { date: new Date(1980, 0, 1), createFolders: false });
    }
    zip.file("manifest.json", JSON.stringify(manifest, null, 2), { date: new Date(1980, 0, 1) });
    return { zip, manifest };
}

export async function normalizeCursorPackage(bytes, options) {
    const { zip, manifest } = await readCursorPackage(bytes, options);
    const normalizedBytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
    return { zip, manifest, bytes: normalizedBytes, sha256: await cursorPackageSha256(normalizedBytes), filename: `${manifest.id}-${manifest.version}.zip` };
}
