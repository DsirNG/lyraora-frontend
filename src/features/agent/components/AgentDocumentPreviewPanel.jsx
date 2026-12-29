import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Download, X } from "lucide-react";
import Button from "@shared/ui/primitives/Button";
import { agentConversationService } from "../services/agentConversationService";
import { useAgentImagePreview } from "./AgentImagePreview";
import { renderWordHtml } from "./wordHtmlPreview";
import ZipArtifact from "./ZipArtifact";
import styles from "./AgentPresentationPanel.module.css";

const EmbeddedModel = lazy(() => import("./EmbeddedModel"));
const SpreadsheetPreview = lazy(() => import("./SpreadsheetPreview"));

const AUDIO_MIME_BY_EXT = {
    mp3: "audio/mpeg",
    m4a: "audio/mp4",
    wav: "audio/wav",
    aac: "audio/aac",
    ogg: "audio/ogg",
    opus: "audio/opus",
    flac: "audio/flac",
    webm: "audio/webm",
};

// Keep private attachments local. The frame has an opaque origin, no remote
// resources, and can run the embedded viewer and its user-triggered GLB download.
const offlineHtml = bytes => `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src blob: data:; base-uri 'none'; form-action 'none'">` +
    new TextDecoder().decode(bytes).replace(/^\s*<!doctype html\s*>/i, "");

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const fileKind = (file) => {
    if (/\.html?$/i.test(file.name) || /^text\/html(?:;|$)/i.test(file.contentType)) return "html";
    if (/\.zip$/i.test(file.name) || file.contentType === "application/zip" || file.contentType === "application/x-zip-compressed") return "zip";
    if (/\.docx$/i.test(file.name) || file.contentType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") return "word";
    if (/\.xlsx$/i.test(file.name) || file.contentType === XLSX_MIME) return "spreadsheet";
    if (/\.pdf$/i.test(file.name) || file.contentType === "application/pdf") return "pdf";
    if (/\.(png|jpe?g|webp|gif|svg)$/i.test(file.name) || file.contentType?.startsWith("image/")) return "image";
    if (/\.(mp3|m4a|wav|aac|ogg|opus|flac|webm)$/i.test(file.name) || file.contentType?.startsWith("audio/")) return "audio";
    if (/\.(csv|tsv)$/i.test(file.name) || /^text\/(csv|tab-separated-values)(?:;|$)/i.test(file.contentType || "")) return "delimited";
    if (/\.(txt|md|json|xml|musicxml|abc|java|js|jsx|ts|tsx|py|css)$/i.test(file.name) || file.contentType?.startsWith("text/")) return "text";
    return "unsupported";
};

const resolveBlobType = (fileName, contentType, kind) => {
    if (kind === "pdf") return "application/pdf";
    if (kind === "spreadsheet") return XLSX_MIME;
    if (kind === "audio") {
        if (contentType?.startsWith("audio/")) return contentType;
        const ext = String(fileName || "").split(".").pop()?.toLowerCase() || "";
        return AUDIO_MIME_BY_EXT[ext] || "audio/mpeg";
    }
    return contentType || "application/octet-stream";
};

export default function AgentDocumentPreviewPanel({ file }) {
    const { t } = useTranslation();
    const { openFile } = useAgentImagePreview();
    const kind = fileKind(file);
    const [partsFile, setPartsFile] = useState(null);
    const [delimitedMode, setDelimitedMode] = useState("table");
    const [attempt, setAttempt] = useState(0);
    const [preview, setPreview] = useState({ status: "loading", text: "", html: "", spreadsheet: null, url: null, original: null });
    const handleZipOriginalReady = useCallback((url) => {
        setPreview((current) => ({ ...current, original: url }));
    }, []);
    useEffect(() => {
        if (kind === "zip") {
            setPreview({ status: "ready", text: "", html: "", spreadsheet: null, url: null, original: null });
            return undefined;
        }
        const controller = new AbortController();
        const urls = [];
        const blobUrl = (bytes, type) => {
            const url = URL.createObjectURL(new Blob([bytes], { type }));
            urls.push(url);
            return url;
        };
        const load = async () => {
            // Begin asynchronously so retry clears state without resetting other page state.
            await Promise.resolve();
            if (controller.signal.aborted) return;
            setPreview({ status: "loading", text: "", html: "", spreadsheet: null, url: null, original: null });
            if (!file.id) {
                setPreview(current => ({ ...current, status: "failed" }));
                return;
            }
            const config = { signal: controller.signal, timeout: 120_000, _skipRetry: true };
            try {
                const bytes = await agentConversationService.readAttachment(file.id, config);
                if (controller.signal.aborted) return;
                const url = blobUrl(bytes, resolveBlobType(file.name, file.contentType, kind));
                setPreview(current => ({ ...current, original: url }));
                const html = kind === "word" ? await renderWordHtml(bytes) : kind === "html" ? offlineHtml(bytes) : "";
                let spreadsheet = null;
                let text = "";
                if (kind === "spreadsheet") {
                    const { parseSpreadsheet } = await import("./spreadsheetParser");
                    spreadsheet = await parseSpreadsheet(bytes, file.name);
                } else if (kind === "delimited") {
                    text = new TextDecoder().decode(bytes);
                    const { parseDelimitedSheet } = await import("./spreadsheetParser");
                    spreadsheet = parseDelimitedSheet(text, file.name);
                } else if (kind === "text") {
                    text = new TextDecoder().decode(bytes);
                }
                if (controller.signal.aborted) return;
                setPreview(current => ({ ...current, status: "ready", url, html, spreadsheet, text }));
            } catch {
                if (!controller.signal.aborted) setPreview(current => ({ ...current, status: "failed" }));
            }
        };
        load();
        return () => {
            controller.abort();
            urls.forEach(url => URL.revokeObjectURL(url));
        };
    }, [file.id, file.name, file.contentType, kind, attempt]);

    const fullBleed = kind === "html" || kind === "word" || kind === "pdf" || kind === "spreadsheet" || (kind === "delimited" && delimitedMode === "table");

    return <aside aria-label={t("blog.preview")} className={`${styles.panel} bg-canvas text-ink`} onKeyDown={event => {
        if (event.key === "Escape") { event.stopPropagation(); openFile(null); }
    }}>
        <header className="flex min-w-0 shrink-0 items-center gap-2 border-b border-border px-4 py-3">
            <div className="min-w-0 flex-1 truncate text-title">{file.name}</div>
            {kind === "delimited" && preview.status === "ready" &&
                <Button size="sm" variant="ghost" onClick={() => setDelimitedMode(mode => mode === "table" ? "raw" : "table")}>
                    {t(delimitedMode === "table" ? "attachmentPreview.spreadsheet.rawView" : "attachmentPreview.spreadsheet.tableView")}
                </Button>}
            {kind === "html" && /(?:atob\(\s*["']|id=["']model["']>)Z2xURg[A-Za-z0-9+/=]{48}/.test(preview.html) &&
                <Button size="sm" variant="ghost" onClick={() => setPartsFile(partsFile === file.id ? null : file.id)}>
                    {partsFile === file.id ? t("blog.preview") : t("blog.agentChat.model3d.parts")}
                </Button>}
            <a href={preview.original || undefined} aria-disabled={!preview.original} download={file.name} target="_blank" rel="noopener noreferrer" aria-label={t("attachmentPreview.download")} className="shrink-0 rounded-control p-2 text-ink-muted hover:bg-surface-hover"><Download size={18} /></a>
            <Button size="sm" variant="ghost" aria-label={t("presentation.close")} onClick={() => openFile(null)} autoFocus><X size={18} /></Button>
        </header>
        <div className={`min-h-0 min-w-0 flex-1 overflow-auto ${fullBleed ? "" : "p-4 sm:p-6"}`}>
            {kind === "zip" ? (
                file.id ? (
                    <ZipArtifact
                        file={{
                            attachmentId: file.id,
                            path: file.name,
                            contentType: file.contentType || "application/zip",
                        }}
                        inPanel
                        onOriginalReady={handleZipOriginalReady}
                    />
                ) : (
                    <div role="alert" className="p-4 text-body text-danger-fg">
                        {t("attachmentPreview.failed")}
                    </div>
                )
            )
                : preview.status === "loading" ? <div role="status" className="p-4 text-body text-ink-muted">{t(kind === "word" ? "attachmentPreview.converting" : kind === "spreadsheet" ? "attachmentPreview.spreadsheet.loading" : kind === "audio" ? "attachmentPreview.loadingAudio" : "attachmentPreview.loading")}</div>
                : preview.status === "failed" ? <div className="p-4"><div role="alert" className="mb-3 text-body text-danger-fg">{t("attachmentPreview.failed")}</div><Button size="sm" variant="ghost" onClick={() => setAttempt(value => value + 1)}>{t("attachmentPreview.retry")}</Button></div>
                : kind === "html" && partsFile === file.id ? <Suspense fallback={null}><EmbeddedModel html={preview.html} /></Suspense>
                : kind === "html" ? <iframe title={file.name} srcDoc={preview.html} sandbox="allow-scripts allow-downloads" referrerPolicy="no-referrer" className="block h-full w-full border-0 bg-white" />
                : kind === "word" ? <iframe title={file.name} srcDoc={preview.html} sandbox="" referrerPolicy="no-referrer" className="h-full w-full border-0" />
                : kind === "spreadsheet" || (kind === "delimited" && delimitedMode === "table") ? <Suspense fallback={<div role="status" className="p-4 text-body text-ink-muted">{t("attachmentPreview.spreadsheet.loading")}</div>}><SpreadsheetPreview data={preview.spreadsheet} /></Suspense>
                : kind === "pdf" ? <iframe title={file.name} src={`${preview.url}#toolbar=0&navpanes=0&view=FitH`} referrerPolicy="no-referrer" className="h-full w-full border-0 bg-surface-muted" />
                : kind === "image" ? <img src={preview.url} alt={file.name} className="mx-auto max-h-full max-w-full rounded-control object-contain" />
                : kind === "audio" ? <div className="flex flex-col gap-3 rounded-panel border border-border bg-surface p-4"><audio controls src={preview.url} aria-label={file.name} className="w-full" /></div>
                : kind === "unsupported" ? <div className="text-body text-ink-muted">{t("attachmentPreview.unsupported")}</div>
                : <div className="whitespace-pre-wrap break-words text-body leading-7">{preview.text}</div>}
        </div>
    </aside>;
}
