import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { FileArchive, MousePointer2, Plus, Upload } from "lucide-react";
import { isRequestCancelled } from "@api";
import { useToast } from "@shared/hooks/useToast";
import Button from "@shared/ui/primitives/Button";
import Modal from "@shared/ui/overlays/Modal";
import FormField from "@shared/ui/forms/FormField";
import { formInputCls } from "@shared/ui/forms/formStyles";
import DataTable from "@shared/ui/data-display/DataTable";
import LoadingSpinner from "@shared/ui/feedback/LoadingSpinner";
import { useAdminResource } from "../hooks/useAdminResource";
import { useCursorCollectionImport } from "../hooks/useCursorCollectionImport";
import { cursorThemeService } from "../services/cursorThemeService";
import CursorHotspotEditor from "../components/CursorHotspotEditor";
import CursorCoverEditor from "../components/CursorCoverEditor";
import CursorPackageSelector from "../components/CursorPackageSelector";
import CursorCollectionImport from "../components/CursorCollectionImport";
import { extractCursorPreviewsFromZip, revokeCursorPreviews } from "../utils/cursorParser";
import { CursorPackageError, inspectCursorPackage, normalizeCursorPackage, readCursorPackage } from "../utils/cursorPackage";
import { CursorCoverError, generateCursorCover, prepareCursorCover } from "../utils/cursorCover";

const params = {};
const empty = { id: "", title: "", description: "", author: "", version: "1.0.0", minRequiredVersion: "", previewUrl: "", packageUrl: "", packageSha256: "", animated: false, enabled: false, sortOrder: 0, requiredTier: "FREE", pricePoints: 0, freeClaimEnabled: false, freeClaimStartAt: null, freeClaimEndAt: null, hotspots: null };

function toLocalDateTimeInput(timestamp) {
    if (!timestamp) return "";
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return "";
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
function fromLocalDateTimeInput(value) {
    if (!value) return null;
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : null;
}

export default function AdminCursorThemesPage() {
    const { t } = useTranslation();
    const toast = useToast();
    const resource = useAdminResource(cursorThemeService.list, params);
    const [draft, setDraft] = useState(null);
    const [action, setAction] = useState(null);
    const [uploadProgress, setUploadProgress] = useState(null);
    const [cursorPreviews, setCursorPreviews] = useState([]);
    const [loadingPreviews, setLoadingPreviews] = useState(false);
    const [hotspotsDirty, setHotspotsDirty] = useState(false);
    const [packageSelection, setPackageSelection] = useState(null);
    const lock = useRef(false);
    const lifetime = useRef(null);
    const fileInput = useRef(null);
    const previewsRef = useRef([]);
    const previewOperation = useRef(0);
    const packageErrorMessage = (error, fallback) => error instanceof CursorPackageError || error instanceof CursorCoverError
        ? t(`cursorThemes.${error.code}`, error.values)
        : error.message || t(fallback);
    const collectionImport = useCursorCollectionImport({ lock, lifetime, formatError: packageErrorMessage, onImported: () => { resource.reload(); close(); } });
    const busy = Boolean(action || collectionImport.state?.running);

    const replacePreviews = (next) => {
        revokeCursorPreviews(previewsRef.current);
        previewsRef.current = next;
        setCursorPreviews(next);
    };

    useEffect(() => () => {
        lifetime.current?.abort();
        revokeCursorPreviews(previewsRef.current);
    }, []);

    const open = (row) => {
        if (lock.current) return;
        collectionImport.reset();
        lifetime.current?.abort();
        lifetime.current = new AbortController();
        replacePreviews([]);
        previewOperation.current += 1;
        setLoadingPreviews(false);
        setUploadProgress(null);
        setHotspotsDirty(false);
        setAction(null);
        setPackageSelection(null);
        setDraft({ ...empty, ...row });
    };
    const close = () => {
        if (!lock.current) {
            collectionImport.reset();
            lifetime.current?.abort();
            replacePreviews([]);
            previewOperation.current += 1;
            setLoadingPreviews(false);
            setUploadProgress(null);
            setHotspotsDirty(false);
            setDraft(null);
            setPackageSelection(null);
        }
    };
    const cancelCollection = () => {
        if (!lock.current) { collectionImport.reset(); resource.reload(); }
    };
    const save = async (event) => {
        event.preventDefault();
        if (lock.current || packageSelection || collectionImport.state) return;
        if (!draft.packageUrl || !draft.packageSha256) { toast.error(t("cursorThemes.packageRequired")); return; }
        lock.current = true; setAction("save");
        const signal = lifetime.current.signal;
        try {
            const payload = {
                ...draft,
                sortOrder: Number(draft.sortOrder),
                pricePoints: Number(draft.pricePoints || 0),
                minRequiredVersion: (draft.minRequiredVersion || "").trim(),
                requiredTier: draft.requiredTier || "FREE",
                freeClaimEnabled: Boolean(draft.freeClaimEnabled),
                freeClaimStartAt: draft.freeClaimEnabled ? draft.freeClaimStartAt || null : null,
                freeClaimEndAt: draft.freeClaimEnabled ? draft.freeClaimEndAt || null : null,
            };
            if (!hotspotsDirty && !payload.hotspots) delete payload.hotspots;
            await cursorThemeService.save(payload, { signal, _silent: true });
            if (signal.aborted) return;
            toast.success(t("cursorThemes.saved"));
            lifetime.current.abort();
            previewOperation.current += 1;
            setLoadingPreviews(false);
            replacePreviews([]);
            setUploadProgress(null);
            setHotspotsDirty(false);
            setDraft(null);
            resource.reload();
        } catch (error) {
            if (!signal.aborted && !isRequestCancelled(error)) toast.error(error.message || t("cursorThemes.failed"));
        } finally { lock.current = false; setAction(null); }
    };
    const loadPreviewsFromZipBytes = async (bytes, signal, operation, selection) => {
        const { zip, manifest } = await readCursorPackage(bytes, selection);
        if (signal.aborted || operation !== previewOperation.current) return;
        const previews = await extractCursorPreviewsFromZip(zip, manifest);
        if (signal.aborted || operation !== previewOperation.current) { revokeCursorPreviews(previews); return; }
        replacePreviews(previews);
        setPackageSelection(null);
    };
    const uploadPackage = async (file, selection) => {
        if (lock.current) return;
        lock.current = true; setAction("package"); setUploadProgress(0);
        previewOperation.current += 1;
        setLoadingPreviews(false);
        const signal = lifetime.current.signal;
        let pendingPreviews = null;
        let pendingCollection = null;
        try {
            const input = await file.arrayBuffer();
            if (signal.aborted) return;
            const archive = await inspectCursorPackage(input);
            if (signal.aborted) return;
            if (!selection && archive.themes.length > 1) {
                pendingCollection = { file, input, archive };
                return;
            }
            let parsed;
            try {
                parsed = await normalizeCursorPackage(input, {
                    archive, filename: file.name, id: draft.id || undefined, title: draft.title || undefined, version: draft.version,
                    ...selection,
                });
            } catch (error) {
                if (error instanceof CursorPackageError && error.themes && !signal.aborted) {
                    setPackageSelection({ file, themes: error.themes, purpose: "upload" });
                    return;
                }
                throw error;
            }
            const { zip, manifest, bytes, filename, sha256: sha } = parsed;
            if (signal.aborted) return;
            pendingPreviews = await extractCursorPreviewsFromZip(zip, manifest);
            if (signal.aborted) return;
            const uploaded = await cursorThemeService.uploadMultipart(new File([bytes], filename, { type: "application/zip" }), {
                sha256: sha,
                signal,
                _silent: true,
                onProgress: (percent) => { if (!signal.aborted) setUploadProgress(percent); },
            });
            if (signal.aborted) return;
            const previews = pendingPreviews;
            replacePreviews(previews);
            pendingPreviews = null;
            setDraft((current) => ({ ...current, ...(!current.revision ? { id: manifest.id || current.id } : {}), title: manifest.title || current.title, description: manifest.description || current.description, author: manifest.author || current.author, version: manifest.version || current.version, animated: manifest.animated, packageUrl: uploaded.url, packageSha256: sha }));
            // An existing or manually selected cover takes priority when replacing a package.
            if (!draft.previewUrl) {
                try {
                    const preview = manifest.preview ? zip.file(manifest.preview) : null;
                    const imageFile = preview
                        ? await prepareCursorCover(new File([await preview.async("uint8array")], preview.name), { signal })
                        : await generateCursorCover(previews, { signal });
                    const image = await cursorThemeService.uploadMultipart(imageFile, { signal, _silent: true });
                    if (signal.aborted) return;
                    setDraft((current) => ({ ...current, previewUrl: image.url }));
                } catch (error) {
                    if (!signal.aborted && !isRequestCancelled(error)) toast.error(t("cursorThemes.coverAutoFailed"));
                }
            }
            if (signal.aborted) return;
            setPackageSelection(null);
            toast.success(t("cursorThemes.uploaded"));
        } catch (error) {
            if (!signal.aborted && !isRequestCancelled(error)) toast.error(packageErrorMessage(error, "cursorThemes.failed"));
        } finally {
            if (pendingPreviews) revokeCursorPreviews(pendingPreviews);
            lock.current = false; setAction(null); setUploadProgress(null);
            if (pendingCollection && !signal.aborted) await collectionImport.begin(pendingCollection.file, pendingCollection.input, pendingCollection.archive);
        }
    };
    const upload = (event) => {
        const file = event.target.files?.[0]; event.target.value = "";
        if (file) uploadPackage(file);
    };
    const uploadCover = async (file) => {
        if (lock.current) return;
        lock.current = true; setAction("cover-upload");
        const signal = lifetime.current.signal;
        try {
            const imageFile = await prepareCursorCover(file, { signal });
            if (signal.aborted) return;
            const image = await cursorThemeService.uploadMultipart(imageFile, { signal, _silent: true });
            if (signal.aborted) return;
            setDraft((current) => ({ ...current, previewUrl: image.url }));
            toast.success(t("cursorThemes.coverUpdated"));
        } catch (error) {
            if (!signal.aborted && !isRequestCancelled(error)) toast.error(packageErrorMessage(error, "cursorThemes.coverUploadFailed"));
        } finally { lock.current = false; setAction(null); }
    };
    const generateCover = async () => {
        if (lock.current || (!draft.packageUrl && !previewsRef.current.length)) return;
        lock.current = true; setAction("cover-generate");
        const signal = lifetime.current.signal;
        previewOperation.current += 1;
        setLoadingPreviews(false);
        try {
            let previews = previewsRef.current;
            if (!previews.length) {
                const { zip, manifest } = await readCursorPackage(await cursorThemeService.downloadPackage(draft.packageUrl, { signal, themeId: draft.revision ? draft.id : undefined }));
                if (signal.aborted) return;
                previews = await extractCursorPreviewsFromZip(zip, manifest);
                if (signal.aborted) { revokeCursorPreviews(previews); return; }
                replacePreviews(previews);
            }
            const imageFile = await generateCursorCover(previews, { signal });
            if (signal.aborted) return;
            const image = await cursorThemeService.uploadMultipart(imageFile, { signal, _silent: true });
            if (signal.aborted) return;
            setDraft((current) => ({ ...current, previewUrl: image.url }));
            toast.success(t("cursorThemes.coverUpdated"));
        } catch (error) {
            if (!signal.aborted && !isRequestCancelled(error)) toast.error(packageErrorMessage(error, "cursorThemes.coverGenerationFailed"));
        } finally { lock.current = false; setAction(null); }
    };
    const loadRemotePreviews = async () => {
        if (!draft?.packageUrl || loadingPreviews || lock.current) return;
        const signal = lifetime.current.signal;
        const operation = ++previewOperation.current;
        setLoadingPreviews(true);
        try {
            const bytes = await cursorThemeService.downloadPackage(draft.packageUrl, { signal, themeId: draft.revision ? draft.id : undefined });
            await loadPreviewsFromZipBytes(bytes, signal, operation);
        } catch (error) {
            if (!signal.aborted && operation === previewOperation.current && !isRequestCancelled(error)) toast.error(packageErrorMessage(error, "cursorThemes.hotspotLoadFailed"));
        } finally { if (!signal.aborted && operation === previewOperation.current) setLoadingPreviews(false); }
    };
    const loadLocalPreviews = async (file, selection) => {
        if (!file || loadingPreviews || lock.current) return;
        lock.current = true; setAction("preview");
        const signal = lifetime.current.signal;
        const operation = ++previewOperation.current;
        setLoadingPreviews(true);
        try {
            await loadPreviewsFromZipBytes(await file.arrayBuffer(), signal, operation, selection);
        } catch (error) {
            if (error instanceof CursorPackageError && error.themes && !signal.aborted && operation === previewOperation.current) {
                setPackageSelection({ file, themes: error.themes, purpose: "preview" });
                return;
            }
            if (!signal.aborted && operation === previewOperation.current && !isRequestCancelled(error)) toast.error(packageErrorMessage(error, "cursorThemes.invalidPackage"));
        } finally {
            lock.current = false; setAction(null);
            if (!signal.aborted && operation === previewOperation.current) setLoadingPreviews(false);
        }
    };
    const accessSummary = (row) => {
        const parts = [];
        const tier = row.requiredTier || "FREE";
        if (tier !== "FREE") parts.push(tier);
        if (row.pricePoints > 0) parts.push(t("cursorThemes.pointsBadge", { points: row.pricePoints }));
        if (row.freeClaimEnabled) parts.push(t("cursorThemes.freeClaimShort"));
        return parts.length > 0 ? parts.join(" · ") : t("cursorThemes.tierFree");
    };
    const columns = [
        { key: "title", title: t("cursorThemes.titleField"), render: (row) => <div className="flex min-w-0 items-center gap-3">{row.previewUrl && <img src={row.previewUrl} alt="" className="h-10 w-10 shrink-0 rounded-lg bg-surface-muted object-contain" />}<div className="min-w-0"><div className="break-words font-medium">{row.title}</div><div className="text-caption text-ink-muted">{row.author}</div></div></div> },
        { key: "version", title: t("cursorThemes.version"), render: (row) => <div><div>v{row.version}</div>{row.minRequiredVersion && <div className="text-caption text-ink-muted">{t("cursorThemes.minVersionTag", { version: row.minRequiredVersion })}</div>}</div> },
        { key: "access", title: t("cursorThemes.accessRule"), render: (row) => <span className="text-caption text-ink-muted">{accessSummary(row)}</span> },
        { key: "animated", title: t("cursorThemes.kind"), render: (row) => t(row.animated ? "cursorThemes.animated" : "cursorThemes.static") },
        { key: "enabled", title: t("cursorThemes.status"), render: (row) => t(row.enabled ? "cursorThemes.published" : "cursorThemes.hidden") },
        { key: "actions", title: t("cursorThemes.actions"), render: (row) => <Button variant="outline" size="sm" onClick={() => open(row)}>{t("cursorThemes.edit")}</Button> },
    ];
    if (resource.loading && !resource.data) return <LoadingSpinner fullScreen />;
    return <div className="flex h-full min-h-0 min-w-0 flex-col gap-4 overflow-hidden p-4 md:p-6">
        <div className="flex shrink-0 flex-wrap items-start justify-between gap-3">
            <div><h1 className="text-display font-semibold text-ink">{t("cursorThemes.title")}</h1><p className="mt-1 max-w-2xl text-caption text-ink-muted">{t("cursorThemes.description")}</p></div>
            <Button icon={Plus} onClick={() => open(empty)}>{t("cursorThemes.add")}</Button>
        </div>
        <div className="min-h-0 flex-1"><DataTable columns={columns} rows={resource.data?.records || []} loading={resource.loading} error={resource.error} onRetry={resource.reload} emptyTitle={t("cursorThemes.empty")} /></div>
        <Modal isOpen={Boolean(draft)} onClose={() => { if (collectionImport.state) cancelCollection(); else if (!lock.current && packageSelection) setPackageSelection(null); else close(); }} title={t(collectionImport.state ? "cursorThemes.collectionTitle" : packageSelection ? "cursorThemes.selectionTitle" : "cursorThemes.edit")} width="max-w-3xl" height={760} hideCloseButton={busy} closeOnOutsideClick={!busy} footer={collectionImport.state ? <><Button variant="ghost" disabled={busy} onClick={cancelCollection}>{t("common.cancel")}</Button><Button form="cursor-collection-import" type="submit" disabled={busy || !collectionImport.ready} loading={busy}>{t(collectionImport.state.items.some((item) => item.status === "error") ? "cursorThemes.collectionRetry" : "cursorThemes.collectionImportAll", { count: collectionImport.state.items.length })}</Button></> : packageSelection ? <><Button variant="ghost" disabled={busy} onClick={() => { if (!lock.current) setPackageSelection(null); }}>{t("common.cancel")}</Button><Button form="cursor-package-selection" type="submit" disabled={busy} loading={busy}>{t("cursorThemes.selectionConfirm")}</Button></> : <><Button variant="ghost" disabled={busy} onClick={close}>{t("common.cancel")}</Button><Button form="cursor-theme-form" type="submit" disabled={busy} loading={action === "save"}>{t("common.save")}</Button></>}>
            {collectionImport.state ? <CursorCollectionImport state={collectionImport.state} ready={collectionImport.ready} onChoose={collectionImport.choose} onImport={collectionImport.run} /> : packageSelection ? <CursorPackageSelector themes={packageSelection.themes} filename={packageSelection.file.name} busy={busy} onConfirm={(selection) => packageSelection.purpose === "preview" ? loadLocalPreviews(packageSelection.file, selection) : uploadPackage(packageSelection.file, selection)} /> : draft && <form id="cursor-theme-form" onSubmit={save} className="grid gap-4 sm:grid-cols-2">
                <section aria-label={t("cursorThemes.packageTitle")} className="min-w-0 rounded-xl border border-border p-4 sm:col-span-2">
                    <input ref={fileInput} aria-label={t("cursorThemes.packagePickFile")} className="hidden" type="file" accept=".zip" disabled={busy} onChange={upload} />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3"><FileArchive className="h-6 w-6 shrink-0 text-ink-muted" aria-hidden="true" /><div><h3 className="text-body font-semibold text-ink">{t("cursorThemes.packageTitle")}</h3><p className="text-caption text-ink-muted">{t(draft.packageUrl ? "cursorThemes.packageReady" : "cursorThemes.packageEmpty")}{draft.packageUrl && ` · ${t(draft.animated ? "cursorThemes.animated" : "cursorThemes.static")}`}</p></div></div>
                        <Button type="button" variant="outline" icon={Upload} disabled={busy} loading={action === "package"} onClick={() => fileInput.current.click()}>{t(draft.packageUrl ? "cursorThemes.packageReplace" : "cursorThemes.upload")}</Button>
                    </div>
                    <p className="mt-2 text-caption text-ink-muted">{t("cursorThemes.packageHint")}</p>
                    {uploadProgress !== null && <p className="mt-2 text-caption text-ink-muted">{t("cursorThemes.uploadProgress", { percent: uploadProgress })}</p>}
                </section>
                <CursorCoverEditor previewUrl={draft.previewUrl} disabled={busy} action={action} canGenerate={Boolean(draft.packageUrl || cursorPreviews.length)} onUpload={uploadCover} onGenerate={generateCover} onRemove={() => { if (!lock.current) setDraft((current) => ({ ...current, previewUrl: "" })); }} />
                {["title", "author", "version", "sortOrder"].map((field) => <FormField key={field} label={t(`cursorThemes.${field === "title" ? "titleField" : field}`)} htmlFor={`ct-${field}`}><input id={`ct-${field}`} className={formInputCls} disabled={busy} readOnly={field === "author"} placeholder={field === "author" ? t("cursorThemes.authorAutoHint") : undefined} required={["title", "version"].includes(field)} type={field === "sortOrder" ? "number" : "text"} maxLength={80} value={draft[field]} onChange={(event) => setDraft((current) => ({ ...current, [field]: event.target.value }))} /></FormField>)}
                <section aria-label={t("cursorThemes.accessSection")} className="grid min-w-0 gap-3 rounded-xl border border-border p-4 sm:col-span-2 sm:grid-cols-2">
                    <div className="sm:col-span-2"><h3 className="text-body font-semibold text-ink">{t("cursorThemes.accessSection")}</h3><p className="text-caption text-ink-muted">{t("cursorThemes.accessHint")}</p></div>
                    <FormField label={t("cursorThemes.requiredTier")} htmlFor="ct-requiredTier"><select id="ct-requiredTier" className={formInputCls} disabled={busy} value={draft.requiredTier || "FREE"} onChange={(event) => setDraft((current) => ({ ...current, requiredTier: event.target.value }))}><option value="FREE">{t("cursorThemes.tierFree")}</option><option value="PLUS">PLUS</option><option value="PRO">PRO</option><option value="ULTRA">ULTRA</option></select></FormField>
                    <FormField label={t("cursorThemes.pricePoints")} htmlFor="ct-pricePoints"><input id="ct-pricePoints" className={formInputCls} disabled={busy} type="number" min="0" max="1000000" step="0.01" value={draft.pricePoints ?? 0} onChange={(event) => setDraft((current) => ({ ...current, pricePoints: event.target.value }))} /></FormField>
                    <FormField label={t("cursorThemes.minRequiredVersion")} htmlFor="ct-minRequiredVersion"><input id="ct-minRequiredVersion" className={formInputCls} disabled={busy} type="text" placeholder="1.0.0" maxLength={32} value={draft.minRequiredVersion || ""} onChange={(event) => setDraft((current) => ({ ...current, minRequiredVersion: event.target.value }))} /></FormField>
                    <label className="flex items-center gap-2 self-end pb-2 text-body"><input id="ct-freeClaimEnabled" type="checkbox" disabled={busy} checked={Boolean(draft.freeClaimEnabled)} onChange={(event) => setDraft((current) => ({ ...current, freeClaimEnabled: event.target.checked }))} />{t("cursorThemes.freeClaimEnabled")}</label>
                    {draft.freeClaimEnabled && <>
                        <FormField label={t("cursorThemes.freeClaimStartAt")} htmlFor="ct-freeClaimStartAt"><input id="ct-freeClaimStartAt" className={formInputCls} disabled={busy} type="datetime-local" value={toLocalDateTimeInput(draft.freeClaimStartAt)} onChange={(event) => setDraft((current) => ({ ...current, freeClaimStartAt: fromLocalDateTimeInput(event.target.value) }))} /></FormField>
                        <FormField label={t("cursorThemes.freeClaimEndAt")} htmlFor="ct-freeClaimEndAt"><input id="ct-freeClaimEndAt" className={formInputCls} disabled={busy} type="datetime-local" value={toLocalDateTimeInput(draft.freeClaimEndAt)} onChange={(event) => setDraft((current) => ({ ...current, freeClaimEndAt: fromLocalDateTimeInput(event.target.value) }))} /></FormField>
                    </>}
                </section>
                <FormField label={t("cursorThemes.descriptionField")} className="sm:col-span-2"><textarea className={formInputCls} disabled={busy} rows={3} maxLength={2000} value={draft.description} onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))} /></FormField>
                <CursorHotspotEditor
                    roles={cursorPreviews}
                    hotspots={draft.hotspots}
                    onChange={(nextHotspots) => { setHotspotsDirty(true); setDraft((current) => ({ ...current, hotspots: nextHotspots })); }}
                    onLoadRemote={loadRemotePreviews}
                    onPickLocalZip={loadLocalPreviews}
                    loading={loadingPreviews}
                    hasPackageUrl={Boolean(draft.packageUrl)}
                    disabled={busy}
                />
                <p className="flex items-center text-body text-ink-muted">{t("cursorThemes.detectedKind", { kind: t(draft.animated ? "cursorThemes.animated" : "cursorThemes.static") })}</p>
                <label className="flex items-center gap-2 text-body"><input type="checkbox" disabled={busy} checked={draft.enabled} onChange={(event) => setDraft((current) => ({ ...current, enabled: event.target.checked }))} />{t("cursorThemes.enabled")}</label>
                <details className="min-w-0 rounded-xl border border-border p-4 sm:col-span-2">
                    <summary className="cursor-pointer text-caption font-medium text-ink-muted">{t("cursorThemes.technicalDetails")}</summary>
                    <p className="mt-2 text-caption text-ink-muted">{t("cursorThemes.technicalHint")}</p>
                    <div className="mt-3 grid min-w-0 gap-3">{["id", "packageUrl", "packageSha256", "previewUrl"].map((field) => <FormField key={field} label={t(`cursorThemes.${field}`)} htmlFor={`ct-${field}`}><input id={`ct-${field}`} className={formInputCls} type="text" readOnly value={draft[field]} /></FormField>)}</div>
                </details>
                <div className="flex items-center gap-2 text-caption text-ink-muted sm:col-span-2"><MousePointer2 className="h-4 w-4" />{t("cursorThemes.restoreHint")}</div>
            </form>}
        </Modal>
    </div>;
}
