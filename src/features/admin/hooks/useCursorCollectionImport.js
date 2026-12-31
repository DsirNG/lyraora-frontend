import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { isRequestCancelled } from "@api";
import { useToast } from "@shared/hooks/useToast";
import { cursorThemeService } from "../services/cursorThemeService";
import { normalizeCursorPackage } from "../utils/cursorPackage";
import { generateCursorCover, prepareCursorCover } from "../utils/cursorCover";
import { extractCursorPreviewsFromZip, revokeCursorPreviews } from "../utils/cursorParser";

const resolved = (item) => Object.entries(item.theme.roles).every(([role, paths]) => paths.length === 1 || Object.hasOwn(item.cursorFiles, role));

/** Own the complete import, including retries after individual uploads or saves fail. */
export function useCursorCollectionImport({ lock, lifetime, onImported, formatError }) {
    const { t } = useTranslation();
    const toast = useToast();
    const [state, setState] = useState(null);
    const current = useRef(null);
    const update = (change) => {
        current.current = change(current.current);
        setState(current.current);
    };
    const patchItem = (id, patch) => update((value) => ({ ...value, items: value.items.map((item) => item.theme.id === id ? { ...item, ...patch } : item) }));
    const reset = () => { if (!lock.current) { current.current = null; setState(null); } };

    const run = async () => {
        if (lock.current || !current.current || !current.current.items.every(resolved)) return;
        lock.current = true;
        const signal = lifetime.current.signal;
        update((value) => ({ ...value, running: true }));
        let completed = false;
        let cancelled = false;
        try {
            // Recheck on every retry: a save may have reached the server before its response was lost.
            const latest = await cursorThemeService.list({}, { signal, _silent: true });
            signal.throwIfAborted();
            const existing = new Map((latest.records || []).map((row) => [row.id, row]));
            const { input, archive, filename } = current.current;
            for (const item of current.current.items) {
                if (item.status === "done") continue;
                const key = item.theme.id;
                let previews = [];
                try {
                    patchItem(key, { status: "preparing", error: null });
                    let payload = item.payload;
                    if (!payload) {
                        const parsed = await normalizeCursorPackage(input, { archive, filename, themeId: key, cursorFiles: item.cursorFiles, collection: true });
                        signal.throwIfAborted();
                        const duplicate = existing.get(parsed.manifest.id);
                        if (duplicate) {
                            if (duplicate.packageSha256 !== parsed.sha256) throw new Error(t("cursorThemes.collectionIdConflict"));
                            patchItem(key, { status: "done", skipped: true, title: duplicate.title, percent: 100 });
                            continue;
                        }
                        let packageUrl = item.packageUrl, previewUrl = item.previewUrl;
                        if (!packageUrl) {
                            patchItem(key, { status: "uploading", title: parsed.manifest.title });
                            const uploaded = await cursorThemeService.uploadMultipart(new File([parsed.bytes], parsed.filename, { type: "application/zip" }), { sha256: parsed.sha256, signal, _silent: true, onProgress: (percent) => { if (!signal.aborted) patchItem(key, { percent }); } });
                            signal.throwIfAborted();
                            packageUrl = uploaded.url;
                            patchItem(key, { packageUrl });
                        }
                        if (!previewUrl) {
                            patchItem(key, { status: "cover" });
                            const image = parsed.manifest.preview ? parsed.zip.file(parsed.manifest.preview) : null;
                            let cover;
                            if (image) cover = await prepareCursorCover(new File([await image.async("uint8array")], image.name), { signal });
                            else {
                                previews = await extractCursorPreviewsFromZip(parsed.zip, parsed.manifest);
                                signal.throwIfAborted();
                                cover = await generateCursorCover(previews, { signal });
                            }
                            signal.throwIfAborted();
                            const uploaded = await cursorThemeService.uploadMultipart(cover, { signal, _silent: true });
                            signal.throwIfAborted();
                            previewUrl = uploaded.url;
                            patchItem(key, { previewUrl });
                        }
                        const { manifest } = parsed;
                        payload = { id: manifest.id, title: manifest.title, description: manifest.description, author: manifest.author, version: manifest.version, animated: manifest.animated, enabled: false, sortOrder: 0, packageUrl, previewUrl, packageSha256: parsed.sha256 };
                        patchItem(key, { payload });
                    }
                    const duplicate = existing.get(payload.id);
                    if (duplicate && duplicate.packageSha256 !== payload.packageSha256) throw new Error(t("cursorThemes.collectionIdConflict"));
                    if (!duplicate) {
                        patchItem(key, { status: "saving" });
                        await cursorThemeService.save(payload, { signal, _silent: true });
                        signal.throwIfAborted();
                        existing.set(payload.id, payload);
                    }
                    patchItem(key, { status: "done", skipped: Boolean(duplicate), percent: 100, payload: null });
                } catch (error) {
                    if (signal.aborted) return;
                    if (isRequestCancelled(error)) {
                        cancelled = true;
                        patchItem(key, { status: "ready", error: null });
                    } else patchItem(key, { status: "error", error: formatError(error, "cursorThemes.failed") });
                } finally { revokeCursorPreviews(previews); }
            }
            signal.throwIfAborted();
            const items = current.current.items;
            completed = items.every((item) => item.status === "done");
            if (completed) toast.success(t("cursorThemes.collectionCompleted", { created: items.filter((item) => !item.skipped).length, skipped: items.filter((item) => item.skipped).length }));
            else if (!cancelled) toast.error(t("cursorThemes.collectionPartial", { done: items.filter((item) => item.status === "done").length, total: items.length }));
        } catch (error) {
            if (!signal.aborted && !isRequestCancelled(error)) {
                update((value) => ({ ...value, items: value.items.map((item) => item.status === "done" ? item : { ...item, status: "error" }) }));
                toast.error(formatError(error, "cursorThemes.failed"));
            }
        } finally {
            lock.current = false;
            if (!signal.aborted && current.current) update((value) => ({ ...value, running: false }));
        }
        if (completed && !signal.aborted) onImported();
    };
    const begin = async (file, input, archive) => {
        if (lock.current) return;
        update(() => ({ filename: file.name, input, archive, running: false, items: archive.themes.map((theme) => ({ theme, title: theme.title, cursorFiles: {}, status: "ready", percent: 0 })) }));
        if (current.current.items.every(resolved)) await run();
    };
    const choose = (id, role, path) => {
        if (lock.current) return;
        update((value) => ({ ...value, items: value.items.map((item) => item.theme.id === id && item.status !== "done" ? { ...item, cursorFiles: { ...item.cursorFiles, [role]: path }, status: "ready", payload: null, packageUrl: null, previewUrl: null } : item) }));
    };
    return { state, begin, run, choose, reset, ready: state?.items.every(resolved) };
}
