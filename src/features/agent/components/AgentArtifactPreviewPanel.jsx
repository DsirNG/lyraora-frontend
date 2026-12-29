import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Check, Code2, Copy, Download, Eye, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import SyntaxHighlighter from "@shared/ui/data-display/SyntaxHighlighter";
import {
    oneLight,
    vscDarkPlus,
} from "react-syntax-highlighter/dist/esm/styles/prism";
import Button from "@shared/ui/primitives/Button";
import FileArtifactIcon from "./FileArtifactIcon";
import AgentCodePreview from "./AgentCodePreview";
import {
    artifactBytes,
    artifactFilename,
    isDocumentArtifact,
} from "./fileArtifact";
import { useAgentImagePreview } from "./AgentImagePreview";
import { agentConversationService } from "../services/agentConversationService";
import { renderWordHtml } from "./wordHtmlPreview";
import styles from "./AgentPresentationPanel.module.css";

const SpreadsheetPreview = lazy(() => import("./SpreadsheetPreview"));
const PREVIEWABLE = new Set(["html", "htm", "svg", "abc", "sculta", "lyraform", "csv", "tsv"]);
const XLSX_MIME =
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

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

const IMAGE_MIME_BY_EXT = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
    gif: "image/gif",
    svg: "image/svg+xml",
};

const positiveAttachmentId = (file) => {
    const id = Number(file?.attachmentId);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
};

const attachmentKind = (file, filename) => {
    const name = String(filename || file?.path || "");
    const contentType = String(file?.contentType || "").toLowerCase();
    if (
        /\.docx$/i.test(name) ||
        contentType ===
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ) {
        return "word";
    }
    if (/\.xlsx$/i.test(name) || contentType === XLSX_MIME) {
        return "spreadsheet";
    }
    if (/\.pdf$/i.test(name) || contentType === "application/pdf") return "pdf";
    if (
        /\.(png|jpe?g|webp|gif|svg)$/i.test(name) ||
        contentType.startsWith("image/")
    ) {
        return "image";
    }
    if (
        /\.(mp3|m4a|wav|aac|ogg|opus|flac|webm)$/i.test(name) ||
        contentType.startsWith("audio/")
    ) {
        return "audio";
    }
    if (
        /\.(txt|md|json|html|htm|xml|musicxml|abc|csv|tsv|java|js|jsx|ts|tsx|py|css)$/i.test(
            name,
        ) ||
        contentType.startsWith("text/")
    ) {
        return "text";
    }
    return "unsupported";
};

const PDF_VIEWER_HASH = "#toolbar=0&navpanes=0&view=FitH";

const resolveBlobType = (filename, contentType, kind) => {
    const ext = String(filename || "").split(".").pop()?.toLowerCase() || "";
    if (kind === "pdf") return "application/pdf";
    if (kind === "word") {
        return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    }
    if (kind === "spreadsheet") {
        return XLSX_MIME;
    }
    if (kind === "image") {
        if (contentType?.startsWith("image/")) return contentType;
        return IMAGE_MIME_BY_EXT[ext] || "image/png";
    }
    if (kind === "audio") {
        if (contentType?.startsWith("audio/")) return contentType;
        return AUDIO_MIME_BY_EXT[ext] || "audio/mpeg";
    }
    return contentType || "application/octet-stream";
};

const languageOf = (file) => {
    if (file?.language) return String(file.language).toLowerCase();
    const path = String(file?.path || "");
    const dot = path.lastIndexOf(".");
    return dot > 0 ? path.slice(dot + 1).toLowerCase() : "text";
};

export default function AgentArtifactPreviewPanel({ artifact }) {
    const { t } = useTranslation();
    const previewContext = useAgentImagePreview();
    const openArtifact = previewContext?.openArtifact;
    const files = useMemo(
        () => (Array.isArray(artifact?.files) ? artifact.files : []),
        [artifact],
    );
    const entry = useMemo(() => {
        const requested = files.find((file) => file.path === artifact?.entry);
        return (requested || files[0])?.path;
    }, [files, artifact?.entry]);

    const [selected, setSelected] = useState(entry);
    const [visitedPaths, setVisitedPaths] = useState(() =>
        entry ? [entry] : [],
    );
    const [copied, setCopied] = useState(false);
    const [downloadError, setDownloadError] = useState(null);
    const [retryByKey, setRetryByKey] = useState({});
    const [previewsByKey, setPreviewsByKey] = useState({});
    const createdUrlsRef = useRef([]);
    const loadedKeysRef = useRef(new Set());
    const [isDarkTheme, setIsDarkTheme] = useState(
        () =>
            typeof document !== "undefined" &&
            document.documentElement.dataset.theme === "dark",
    );

    const active = files.find((file) => file.path === selected) || files[0];
    const downloadFormat = files.length === 1 ? artifact?.format : undefined;

    const describeFile = (file) => {
        const filename = file ? artifactFilename(file, downloadFormat) : "";
        const language = languageOf(file);
        const hasInlineContent =
            typeof file?.content === "string" && file.content.length > 0;
        const attachmentId = positiveAttachmentId(file);
        const remoteUrl = typeof file?.url === "string" ? file.url.trim() : "";
        const kind = file ? attachmentKind(file, filename) : "unsupported";
        const isBinaryKind =
            kind === "pdf" ||
            kind === "word" ||
            kind === "spreadsheet" ||
            kind === "image" ||
            kind === "audio";
        const isBinaryResource =
            (isBinaryKind && language !== "svg") || !hasInlineContent;
        const shouldLoadAttachment = Boolean(attachmentId && isBinaryResource);
        const shouldUseRemotePreview = Boolean(
            !attachmentId && remoteUrl && isBinaryResource,
        );
        const canPreview =
            PREVIEWABLE.has(language) &&
            !shouldUseRemotePreview &&
            (hasInlineContent || (shouldLoadAttachment && kind === "text"));
        const cacheKey = attachmentId ? `${file.path}:${attachmentId}` : "";
        return {
            filename,
            language,
            hasInlineContent,
            attachmentId,
            remoteUrl,
            kind,
            shouldLoadAttachment,
            shouldUseRemotePreview,
            canPreview,
            cacheKey,
        };
    };

    const activeMeta = describeFile(active);
    const activeFilename = activeMeta.filename;
    const canPreview = activeMeta.canPreview;
    const [modeByPath, setModeByPath] = useState({});
    const activeMode = canPreview
        ? modeByPath[active?.path] || "preview"
        : "code";
    const activeRetry = activeMeta.cacheKey
        ? retryByKey[activeMeta.cacheKey] || 0
        : 0;
    const activePreviewState = activeMeta.cacheKey
        ? previewsByKey[activeMeta.cacheKey]
        : null;

    useEffect(() => {
        return () => {
            createdUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
            createdUrlsRef.current = [];
        };
    }, []);

    useEffect(() => {
        if (!active?.path) return;
        setVisitedPaths((current) =>
            current.includes(active.path) ? current : [...current, active.path],
        );
    }, [active?.path]);

    const { shouldLoadAttachment, attachmentId, cacheKey, filename, kind } = activeMeta;
    useEffect(() => {
        if (
            !shouldLoadAttachment ||
            !attachmentId ||
            !cacheKey
        ) {
            return undefined;
        }
        const loadToken = `${cacheKey}#${activeRetry}`;
        if (loadedKeysRef.current.has(loadToken)) {
            return undefined;
        }
        loadedKeysRef.current.add(loadToken);
        const controller = new AbortController();
        const load = async () => {
            await Promise.resolve();
            if (controller.signal.aborted) {
                loadedKeysRef.current.delete(loadToken);
                return;
            }
            setPreviewsByKey((current) => ({
                ...current,
                [cacheKey]: {
                    status: "loading",
                    text: "",
                    html: "",
                    url: null,
                },
            }));
            try {
                const bytes = await agentConversationService.readAttachment(
                    attachmentId,
                    { signal: controller.signal },
                );
                if (controller.signal.aborted) {
                    loadedKeysRef.current.delete(loadToken);
                    return;
                }
                const url = URL.createObjectURL(
                    new Blob([bytes], {
                        type: resolveBlobType(
                            filename,
                            active?.contentType,
                            kind,
                        ),
                    }),
                );
                createdUrlsRef.current.push(url);
                const html = kind === "word" ? await renderWordHtml(bytes) : "";
                let spreadsheet = null;
                let text = "";
                if (kind === "spreadsheet") {
                    const { parseSpreadsheet } = await import("./spreadsheetParser");
                    spreadsheet = await parseSpreadsheet(bytes, filename);
                } else if (kind === "text") {
                    text = new TextDecoder().decode(bytes);
                    if (/\.(csv|tsv)$/i.test(filename)) {
                        const { parseDelimitedSheet } = await import("./spreadsheetParser");
                        spreadsheet = parseDelimitedSheet(text, filename);
                    }
                }
                if (controller.signal.aborted) {
                    loadedKeysRef.current.delete(loadToken);
                    return;
                }
                setPreviewsByKey((current) => ({
                    ...current,
                    [cacheKey]: {
                        status: "ready",
                        url,
                        html,
                        spreadsheet,
                        text,
                    },
                }));
            } catch {
                if (!controller.signal.aborted) {
                    loadedKeysRef.current.delete(loadToken);
                    setPreviewsByKey((current) => ({
                        ...current,
                        [cacheKey]: {
                            status: "failed",
                            text: "",
                            html: "",
                            url: null,
                        },
                    }));
                } else {
                    loadedKeysRef.current.delete(loadToken);
                }
            }
        };
        load();
        return () => {
            controller.abort();
        };
    }, [
        shouldLoadAttachment, attachmentId, cacheKey, filename, kind,
        active?.contentType,
        activeRetry,
    ]);

    useEffect(() => {
        const root = document.documentElement;
        const syncTheme = () => setIsDarkTheme(root.dataset.theme === "dark");
        const observer = new MutationObserver(syncTheme);
        syncTheme();
        observer.observe(root, {
            attributes: true,
            attributeFilter: ["data-theme"],
        });
        return () => observer.disconnect();
    }, []);

    if (!files.length || !active) return null;

    const title = artifact?.name?.trim() || t("blog.agentChat.artifactTitle");
    const effectiveTextContent = activeMeta.hasInlineContent
        ? active.content
        : activeMeta.shouldLoadAttachment &&
            activeMeta.kind === "text" &&
            activePreviewState?.status === "ready"
          ? activePreviewState.text
          : "";

    const setMode = (nextMode) => {
        setModeByPath((current) => ({ ...current, [active.path]: nextMode }));
    };

    const handleCopy = async () => {
        if (!effectiveTextContent) return;
        try {
            await navigator.clipboard.writeText(effectiveTextContent);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
        } catch {
            // clipboard may be unavailable
        }
    };

    const handleDownload = async (file) => {
        setDownloadError(null);
        const attachmentId = positiveAttachmentId(file);
        const remoteUrl = typeof file.url === "string" ? file.url.trim() : "";
        if (!attachmentId && !remoteUrl && isDocumentArtifact(file, artifact)) {
            setDownloadError("blog.agentChat.artifactDocumentUnavailable");
            return;
        }
        const filename = artifactFilename(file, downloadFormat);
        const fileKind = attachmentKind(file, filename);
        if (attachmentId) {
            let objectUrl;
            let anchor;
            try {
                const bytes =
                    await agentConversationService.readAttachment(attachmentId);
                objectUrl = URL.createObjectURL(
                    new Blob([bytes], {
                        type: resolveBlobType(
                            filename,
                            file.contentType,
                            fileKind,
                        ),
                    }),
                );
                anchor = document.createElement("a");
                anchor.href = objectUrl;
                anchor.download = filename;
                document.body.appendChild(anchor);
                anchor.click();
            } catch {
                setDownloadError("blog.agentChat.artifactDownloadFailed");
            } finally {
                anchor?.remove();
                if (objectUrl) {
                    const urlToRevoke = objectUrl;
                    window.setTimeout(() => URL.revokeObjectURL(urlToRevoke), 1000);
                }
            }
            return;
        }
        let objectUrl;
        let anchor;
        try {
            if (!remoteUrl) {
                const generated = artifactBytes(file);
                objectUrl = URL.createObjectURL(
                    new Blob([generated.bytes], { type: generated.type }),
                );
            }
            anchor = document.createElement("a");
            anchor.href = remoteUrl || objectUrl;
            anchor.download = filename;
            if (remoteUrl) {
                anchor.target = "_blank";
                anchor.rel = "noopener noreferrer";
            }
            document.body.appendChild(anchor);
            anchor.click();
        } catch {
            setDownloadError("blog.agentChat.artifactDownloadFailed");
        } finally {
            anchor?.remove();
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        }
    };

    return (
        <aside
            aria-label={title}
            className={`${styles.panel} bg-canvas text-ink`}
            onKeyDown={(event) => {
                if (event.key === "Escape") {
                    event.stopPropagation();
                    openArtifact?.(null);
                }
            }}
        >
            <header className="flex min-w-0 shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <FileArtifactIcon
                        filename={active.path}
                        format={downloadFormat}
                        className="h-8 w-8 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                        <div className="truncate text-body font-semibold text-ink">
                            {title}
                        </div>
                        <div className="flex items-center gap-1.5 truncate text-caption text-ink-muted">
                            <span className="truncate">{activeFilename}</span>
                            {artifact?.framework ? (
                                <span className="shrink-0 rounded bg-surface-muted px-1.5 py-0.5 text-micro font-medium text-ink-secondary">
                                    {artifact.framework}
                                </span>
                            ) : null}
                        </div>
                    </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                    {canPreview ? (
                        <div
                            role="group"
                            aria-label={t("blog.preview")}
                            className="inline-flex items-center rounded-lg border border-border bg-surface p-0.5 text-caption"
                        >
                            <button
                                type="button"
                                onClick={() => setMode("preview")}
                                aria-pressed={activeMode === "preview"}
                                className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 transition ${
                                    activeMode === "preview"
                                        ? "bg-canvas font-medium text-ink shadow-subtle"
                                        : "text-ink-muted hover:text-ink"
                                }`}
                            >
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                <span className="hidden sm:inline">
                                    {t("blog.agentChat.artifactViewPreview")}
                                </span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setMode("code")}
                                aria-pressed={activeMode === "code"}
                                className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 transition ${
                                    activeMode === "code"
                                        ? "bg-canvas font-medium text-ink shadow-subtle"
                                        : "text-ink-muted hover:text-ink"
                                }`}
                            >
                                <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span className="hidden sm:inline">
                                    {t("blog.agentChat.artifactViewCode")}
                                </span>
                            </button>
                        </div>
                    ) : null}

                    {effectiveTextContent ? (
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={handleCopy}
                            aria-label={
                                copied
                                    ? t("common.codeBlock.copied")
                                    : t("common.codeBlock.copy")
                            }
                            title={
                                copied
                                    ? t("common.codeBlock.copied")
                                    : t("common.codeBlock.copy")
                            }
                            className={copied ? "text-success" : ""}
                        >
                            {copied ? <Check size={16} /> : <Copy size={16} />}
                        </Button>
                    ) : null}

                    <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleDownload(active)}
                        aria-label={t("blog.agentChat.artifactDownloadFile", {
                            name: activeFilename,
                        })}
                        title={t("blog.agentChat.artifactDownload")}
                    >
                        <Download size={16} />
                    </Button>

                    <Button
                        size="sm"
                        variant="ghost"
                        aria-label={t("presentation.close")}
                        onClick={() => openArtifact?.(null)}
                        autoFocus
                    >
                        <X size={18} />
                    </Button>
                </div>
            </header>

            {files.length > 1 ? (
                <div
                    role="tablist"
                    aria-label={t("blog.agentChat.artifactFiles")}
                    aria-orientation="horizontal"
                    className="flex shrink-0 gap-1.5 overflow-x-auto border-b border-border bg-surface/40 px-4 py-2"
                >
                    {files.map((file) => {
                        const current = file.path === active.path;
                        return (
                            <button
                                key={file.path}
                                type="button"
                                role="tab"
                                aria-selected={current}
                                title={file.path}
                                onClick={() => setSelected(file.path)}
                                className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-caption transition ${
                                    current
                                        ? "border-border-strong bg-canvas font-medium text-ink shadow-subtle"
                                        : "border-transparent text-ink-muted hover:bg-surface-hover hover:text-ink"
                                }`}
                            >
                                <FileArtifactIcon
                                    filename={file.path}
                                    format={downloadFormat}
                                    className="h-4 w-4"
                                />
                                <span className="max-w-[14rem] truncate">
                                    {file.path}
                                </span>
                                {file.path === entry ? (
                                    <span className="rounded bg-surface-muted px-1 text-micro font-medium text-ink-muted">
                                        {t("blog.agentChat.artifactEntry")}
                                    </span>
                                ) : null}
                            </button>
                        );
                    })}
                </div>
            ) : null}

            {downloadError ? (
                <div
                    role="alert"
                    className="shrink-0 border-b border-border bg-danger-soft px-4 py-2 text-caption text-danger-fg"
                >
                    {t(downloadError)}
                </div>
            ) : null}

            <div className="relative min-h-0 min-w-0 flex-1">
                {files.map((file) => {
                    const isActive = file.path === active.path;
                    if (!isActive && !visitedPaths.includes(file.path)) {
                        return null;
                    }
                    const meta = describeFile(file);
                    const fileMode = meta.canPreview
                        ? modeByPath[file.path] || "preview"
                        : "code";
                    const previewState = meta.cacheKey
                        ? previewsByKey[meta.cacheKey] || {
                              status: "idle",
                              text: "",
                              html: "",
                              url: null,
                          }
                        : null;
                    return (
                        <div
                            key={file.path}
                            role="tabpanel"
                            aria-label={file.path}
                            hidden={!isActive}
                            className="h-full min-h-0 w-full min-w-0 overflow-auto"
                        >
                            {meta.shouldLoadAttachment ? (
                                !previewState ||
                                previewState.status === "loading" ||
                                previewState.status === "idle" ? (
                                    <div
                                        role="status"
                                        className="p-4 text-body text-ink-muted"
                                    >
                                        {t(
                                            meta.kind === "word"
                                                ? "attachmentPreview.converting"
                                                : meta.kind === "spreadsheet"
                                                  ? "attachmentPreview.spreadsheet.loading"
                                                : meta.kind === "audio"
                                                  ? "attachmentPreview.loadingAudio"
                                                  : "attachmentPreview.loading",
                                        )}
                                    </div>
                                ) : previewState.status === "failed" ? (
                                    <div className="p-4">
                                        <div
                                            role="alert"
                                            className="mb-3 text-body text-danger-fg"
                                        >
                                            {t("attachmentPreview.failed")}
                                        </div>
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            onClick={() =>
                                                setRetryByKey((current) => ({
                                                    ...current,
                                                    [meta.cacheKey]:
                                                        (current[
                                                            meta.cacheKey
                                                        ] || 0) + 1,
                                                }))
                                            }
                                        >
                                            {t("attachmentPreview.retry")}
                                        </Button>
                                    </div>
                                ) : meta.kind === "word" ? (
                                    <iframe
                                        title={meta.filename}
                                        srcDoc={previewState.html}
                                        sandbox=""
                                        referrerPolicy="no-referrer"
                                        className="h-full w-full border-0"
                                    />
                                ) : meta.kind === "spreadsheet" ? (
                                    <Suspense
                                        fallback={
                                            <div
                                                role="status"
                                                className="p-4 text-body text-ink-muted"
                                            >
                                                {t("attachmentPreview.spreadsheet.loading")}
                                            </div>
                                        }
                                    >
                                        <SpreadsheetPreview
                                            data={previewState.spreadsheet}
                                        />
                                    </Suspense>
                                ) : meta.kind === "pdf" ? (
                                    <iframe
                                        title={meta.filename}
                                        src={`${previewState.url}${PDF_VIEWER_HASH}`}
                                        referrerPolicy="no-referrer"
                                        className="h-full w-full border-0 bg-surface-muted"
                                    />
                                ) : meta.kind === "image" ? (
                                    <div className="flex h-full min-h-0 w-full items-center justify-center bg-surface-muted p-4 sm:p-6">
                                        <img
                                            src={previewState.url}
                                            alt={meta.filename}
                                            className="max-h-full max-w-full rounded-control object-contain"
                                        />
                                    </div>
                                ) : meta.kind === "audio" ? (
                                    <div className="p-4 sm:p-6">
                                        <div className="flex flex-col gap-3 rounded-panel border border-border bg-surface p-4">
                                            <audio
                                                controls
                                                src={previewState.url}
                                                aria-label={meta.filename}
                                                className="w-full"
                                            />
                                        </div>
                                    </div>
                                ) : meta.kind === "text" ? (
                                    fileMode === "preview" && meta.canPreview ? (
                                        /\.(csv|tsv)$/i.test(meta.filename) && previewState.spreadsheet ? (
                                            <Suspense
                                                fallback={
                                                    <div
                                                        role="status"
                                                        className="p-4 text-body text-ink-muted"
                                                    >
                                                        {t("attachmentPreview.spreadsheet.loading")}
                                                    </div>
                                                }
                                            >
                                                <SpreadsheetPreview
                                                    data={previewState.spreadsheet}
                                                />
                                            </Suspense>
                                        ) : (
                                            <AgentCodePreview
                                                code={previewState.text}
                                                language={meta.language}
                                                title={file.path}
                                                fullHeight
                                                minHeight={520}
                                                maxHeight={960}
                                            />
                                        )
                                    ) : (
                                        <div
                                            className="min-h-full"
                                            style={{
                                                backgroundColor:
                                                    "var(--color-code-block-conversation)",
                                            }}
                                        >
                                            <SyntaxHighlighter
                                                codeTagProps={{
                                                    style: {
                                                        background:
                                                            "transparent",
                                                        padding: 0,
                                                    },
                                                }}
                                                language={
                                                    meta.language === "htm"
                                                        ? "html"
                                                        : meta.language
                                                }
                                                style={
                                                    isDarkTheme
                                                        ? vscDarkPlus
                                                        : oneLight
                                                }
                                                customStyle={{
                                                    margin: 0,
                                                    padding: "1rem 1.25rem",
                                                    fontSize: "0.875rem",
                                                    background: "transparent",
                                                    lineHeight: "1.6",
                                                }}
                                                showLineNumbers
                                                wrapLongLines
                                            >
                                                {previewState.text}
                                            </SyntaxHighlighter>
                                        </div>
                                    )
                                ) : (
                                    <div className="p-4 text-body text-ink-muted">
                                        {t("attachmentPreview.unsupported")}
                                    </div>
                                )
                            ) : meta.shouldUseRemotePreview ? (
                                meta.kind === "pdf" ? (
                                    <iframe
                                        title={meta.filename}
                                        src={`${meta.remoteUrl}${PDF_VIEWER_HASH}`}
                                        referrerPolicy="no-referrer"
                                        className="h-full w-full border-0 bg-surface-muted"
                                    />
                                ) : meta.kind === "image" ? (
                                    <div className="flex h-full min-h-0 w-full items-center justify-center bg-surface-muted p-4 sm:p-6">
                                        <img
                                            src={meta.remoteUrl}
                                            alt={meta.filename}
                                            className="max-h-full max-w-full rounded-control object-contain"
                                        />
                                    </div>
                                ) : meta.kind === "audio" ? (
                                    <div className="p-4 sm:p-6">
                                        <div className="flex flex-col gap-3 rounded-panel border border-border bg-surface p-4">
                                            <audio
                                                controls
                                                src={meta.remoteUrl}
                                                aria-label={meta.filename}
                                                className="w-full"
                                            />
                                        </div>
                                    </div>
                                ) : (
                                    <div className="p-4 text-body text-ink-muted">
                                        {t("attachmentPreview.unsupported")}
                                    </div>
                                )
                            ) : fileMode === "preview" && meta.canPreview ? (
                                <AgentCodePreview
                                    code={file.content}
                                    language={meta.language}
                                    title={file.path}
                                    fullHeight
                                    minHeight={520}
                                    maxHeight={960}
                                />
                            ) : (
                                <div
                                    className="min-h-full"
                                    style={{
                                        backgroundColor:
                                            "var(--color-code-block-conversation)",
                                    }}
                                >
                                    <SyntaxHighlighter
                                        codeTagProps={{
                                            style: {
                                                background: "transparent",
                                                padding: 0,
                                            },
                                        }}
                                        language={
                                            meta.language === "htm"
                                                ? "html"
                                                : meta.language
                                        }
                                        style={
                                            isDarkTheme ? vscDarkPlus : oneLight
                                        }
                                        customStyle={{
                                            margin: 0,
                                            padding: "1rem 1.25rem",
                                            fontSize: "0.875rem",
                                            background: "transparent",
                                            lineHeight: "1.6",
                                        }}
                                        showLineNumbers
                                        wrapLongLines
                                    >
                                        {file.content || ""}
                                    </SyntaxHighlighter>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {active.truncated || artifact?.runHint ? (
                <footer className="shrink-0 space-y-2 border-t border-border bg-surface/50 px-4 py-2.5">
                    {active.truncated ? (
                        <div className="rounded-lg bg-warning-soft px-3 py-1.5 text-caption text-warning-fg">
                            {t("blog.agentChat.artifactTruncated")}
                        </div>
                    ) : null}
                    {artifact?.runHint ? (
                        <div>
                            <div className="text-micro font-semibold uppercase tracking-wide text-ink-muted">
                                {t("blog.agentChat.artifactRunHint")}
                            </div>
                            <div className="mt-0.5 break-words font-mono text-caption text-ink-secondary">
                                {artifact.runHint}
                            </div>
                        </div>
                    ) : null}
                </footer>
            ) : null}
        </aside>
    );
}
