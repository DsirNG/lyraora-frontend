import React, { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, CheckCircle2, ChevronDown, Download, Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import FileArtifactIcon, { FileArtifactIconStack } from "./FileArtifactIcon";
import CodeBlock from "@shared/ui/data-display/CodeBlock";
import StorybookPlayer from "./storybook/StorybookPlayer";
import AgentCodePreview from "./AgentCodePreview";
import { useAgentImagePreview } from "./AgentImagePreview";
import { agentConversationService } from "../services/agentConversationService";
import {
    artifactBytes,
    artifactFilename,
    isDocumentArtifact,
} from "./fileArtifact";

/**
 * 紧凑交付卡：对话流内仅展示摘要卡片（图标 + 标题 + 元信息 + 预览/下载），
 * 点击后在右侧分栏抽屉中展开完整预览与源码，避免在对话流中堆叠多层工具栏。
 */
const PREVIEWABLE = new Set(["html", "htm", "svg", "abc", "sculta", "lyraform"]);

/** 用文件后缀兜底高亮语言：后端认不出的扩展名会给空串。 */
const languageOf = (file) => {
    if (file.language) return String(file.language).toLowerCase();
    const dot = file.path.lastIndexOf(".");
    return dot > 0 ? file.path.slice(dot + 1).toLowerCase() : "text";
};

const artifactSignature = (artifact) => {
    if (!artifact) return "";
    const files = Array.isArray(artifact.files) ? artifact.files : [];
    return JSON.stringify([
        artifact.id ?? "",
        artifact.name ?? "",
        artifact.entry ?? "",
        artifact.format ?? "",
        artifact.framework ?? "",
        artifact.runHint ?? "",
        files.map((file) => [
            file?.path ?? "",
            file?.language ?? "",
            file?.content ?? "",
            file?.url ?? "",
            Boolean(file?.truncated),
        ]),
    ]);
};

const positiveAttachmentId = (file) => {
    const id = Number(file?.attachmentId);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
};

const inferMimeType = (file, filename) => {
    if (typeof file?.contentType === "string" && file.contentType.trim()) {
        return file.contentType.trim();
    }
    const lower = String(filename || "").toLowerCase();
    if (lower.endsWith(".pdf")) return "application/pdf";
    if (lower.endsWith(".docx")) {
        return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    }
    if (lower.endsWith(".png")) return "image/png";
    if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
    if (lower.endsWith(".webp")) return "image/webp";
    return "application/octet-stream";
};

export const ArtifactCard = ({ payload }) => {
    const { t } = useTranslation();
    const previewContext = useAgentImagePreview();
    const openArtifact = previewContext?.openArtifact;
    const openFile = previewContext?.openFile;
    const currentPanelArtifact = previewContext?.artifact;
    const currentPanelFile = previewContext?.file;

    const files = useMemo(
        () => (Array.isArray(payload?.files) ? payload.files : []),
        [payload],
    );
    const entry = useMemo(() => {
        const requested = files.find((file) => file.path === payload?.entry);
        return (requested || files[0])?.path;
    }, [files, payload?.entry]);
    const [selected, setSelected] = useState(entry);
    const [inlineExpanded, setInlineExpanded] = useState(false);
    const [downloadError, setDownloadError] = useState(null);
    const [downloading, setDownloading] = useState(false);

    const isOpenInPanel = Boolean(
        currentPanelArtifact &&
            payload &&
            (currentPanelArtifact === payload ||
                (payload.id && currentPanelArtifact.id === payload.id)),
    );

    // 模型在同一轮更新交付物时，仅当内容实质变化才同步刷新已打开的右侧预览面板，避免新对象引用触发死循环。
    useEffect(() => {
        if (
            openArtifact &&
            payload?.id &&
            currentPanelArtifact?.id === payload.id &&
            artifactSignature(currentPanelArtifact) !==
                artifactSignature(payload)
        ) {
            openArtifact(payload);
        }
    }, [openArtifact, payload, currentPanelArtifact]);

    if (!files.length) return null;

    // 负载可能在同一轮里被替换（模型改了一版），选中的文件不一定还在。
    const active = files.find((file) => file.path === selected) || files[0];
    const language = languageOf(active);
    const title = payload?.name?.trim() || t("blog.agentChat.artifactTitle");
    const downloadFormat = files.length === 1 ? payload?.format : undefined;
    const documentArtifact =
        files.length === 1 && isDocumentArtifact(files[0], payload);
    const activeFilename = artifactFilename(active, downloadFormat);
    const canPreview = PREVIEWABLE.has(language);

    const errorNotice = downloadError ? (
        <div role="alert" className="mt-2 text-caption text-danger-fg">
            {t(downloadError)}
        </div>
    ) : null;

    const openStoredAttachmentPreview = (file) => {
        const attachmentId = positiveAttachmentId(file);
        if (!attachmentId || !openFile) return false;
        const filename = artifactFilename(file, downloadFormat);
        openFile({
            id: attachmentId,
            name: filename,
            contentType: inferMimeType(file, filename),
            url: `attachment:${attachmentId}`,
        });
        return true;
    };

    const download = async (file) => {
        setDownloadError(null);
        const attachmentId = positiveAttachmentId(file);
        const remoteUrl = typeof file.url === "string" ? file.url.trim() : "";
        if (!attachmentId && !remoteUrl && isDocumentArtifact(file, payload)) {
            setDownloadError("blog.agentChat.artifactDocumentUnavailable");
            return;
        }
        const filename = artifactFilename(file, downloadFormat);
        if (attachmentId) {
            if (downloading) return;
            setDownloading(true);
            let objectUrl;
            let anchor;
            try {
                const bytes = await agentConversationService.readAttachment(
                    attachmentId,
                    { timeout: 120_000, _skipRetry: true },
                );
                objectUrl = URL.createObjectURL(
                    new Blob([bytes], { type: inferMimeType(file, filename) }),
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
                    window.setTimeout(URL.revokeObjectURL.bind(URL, urlToRevoke), 1000);
                }
                setDownloading(false);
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

    if (payload?.framework === "AI Storybook" && active?.contentType === "video/mp4" && positiveAttachmentId(active)) {
        return <StorybookPlayer key={active.attachmentId} id={positiveAttachmentId(active)} title={title} />;
    }

    if (documentArtifact && files.length === 1) {
        const file = files[0];
        const filename = artifactFilename(file, downloadFormat);
        const summary = payload?.summary?.trim();
        const attachmentId = positiveAttachmentId(file);
        const canOpenDocumentPreview = Boolean(attachmentId && openFile);
        const isViewingDocument = Boolean(
            canOpenDocumentPreview &&
                currentPanelFile &&
                Number(currentPanelFile.id) === attachmentId,
        );
        const fileIdentity = (
            <>
                <FileArtifactIcon filename={filename} format={downloadFormat} />
                <div className="min-w-0 flex-1">
                    <div className="truncate text-body font-medium text-ink">
                        {filename}
                    </div>
                    <div className="mt-0.5 text-caption text-ink-muted">
                        {/\.(docx|pdf|xlsx)$/i.test(filename)
                            ? filename.split(".").pop().toUpperCase()
                            : t("blog.agentChat.artifactDocument")}
                    </div>
                </div>
            </>
        );
        return (
            <section
                className={`my-2.5 w-full max-w-xl rounded-card border p-3 transition ${
                    isViewingDocument
                        ? "border-accent/60 bg-surface shadow-subtle"
                        : "border-border bg-surface/60"
                }`}
                aria-label={title}
            >
                <div className="flex items-center gap-2 text-caption text-ink-muted">
                    <CheckCircle2
                        className="h-4 w-4 text-success-fg"
                        aria-hidden="true"
                    />
                    <span>{t("blog.agentChat.artifactReady")}</span>
                </div>
                <div className="mt-2 flex items-center gap-3 rounded-control border border-border-subtle bg-canvas px-3 py-2.5">
                    {canOpenDocumentPreview ? (
                        <button
                            type="button"
                            onClick={() => openStoredAttachmentPreview(file)}
                            className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none"
                        >
                            {fileIdentity}
                        </button>
                    ) : (
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                            {fileIdentity}
                        </div>
                    )}
                    <div className="flex shrink-0 items-center gap-1.5">
                        {canOpenDocumentPreview ? (
                            <button
                                type="button"
                                onClick={() => openStoredAttachmentPreview(file)}
                                className={`inline-flex min-h-8 shrink-0 items-center gap-1 rounded-control border px-2.5 text-caption transition ${
                                    isViewingDocument
                                        ? "border-border-strong bg-surface text-ink font-medium"
                                        : "border-border text-ink-secondary hover:border-border-strong hover:bg-surface-muted hover:text-ink"
                                }`}
                            >
                                <span>
                                    {isViewingDocument
                                        ? t("blog.agentChat.artifactViewing")
                                        : t("blog.agentChat.artifactOpenPreview")}
                                </span>
                                <ArrowUpRight
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                />
                            </button>
                        ) : null}
                        <button
                            type="button"
                            disabled={downloading}
                            className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-control border border-border px-2.5 text-caption text-ink-secondary transition hover:border-border-strong hover:bg-surface-muted hover:text-ink disabled:opacity-60"
                            onClick={() => void download(file)}
                            aria-label={t("blog.agentChat.artifactDownloadFile", {
                                name: filename,
                            })}
                        >
                            {downloading ? (
                                <Loader2
                                    className="h-3.5 w-3.5 animate-spin"
                                    aria-hidden="true"
                                />
                            ) : (
                                <Download
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                />
                            )}
                            {t("blog.agentChat.artifactDownload")}
                        </button>
                    </div>
                </div>
                {errorNotice}
                {summary ? (
                    <p className="mt-2 text-caption leading-5 text-ink-muted">
                        {summary}
                    </p>
                ) : null}
            </section>
        );
    }

    const activeAttachmentId =
        files.length === 1 && !active.content
            ? positiveAttachmentId(active)
            : null;
    const isViewingStoredActive = Boolean(
        activeAttachmentId &&
            openFile &&
            currentPanelFile &&
            Number(currentPanelFile.id) === activeAttachmentId,
    );

    const handleOpen = () => {
        if (activeAttachmentId && openStoredAttachmentPreview(active)) {
            return;
        }
        if (openArtifact) {
            openArtifact(payload);
            return;
        }
        setInlineExpanded((current) => !current);
    };

    const isExpanded = activeAttachmentId && openFile
        ? isViewingStoredActive
        : openArtifact
          ? isOpenInPanel
          : inlineExpanded;

    return (
        <section
            className={`my-2.5 w-full max-w-xl overflow-hidden rounded-card border transition ${
                isExpanded
                    ? "border-accent/60 bg-surface shadow-subtle"
                    : "border-border bg-surface/60 hover:border-border-strong hover:bg-surface"
            }`}
            aria-label={title}
        >
            <div className="flex items-center gap-3 p-3.5">
                <button
                    type="button"
                    onClick={handleOpen}
                    aria-expanded={openArtifact ? undefined : inlineExpanded}
                    className="group flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none"
                >
                    <FileArtifactIconStack
                        files={files}
                        activePath={active.path}
                        format={downloadFormat}
                        className="h-10 w-10 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                        <div className="truncate text-body font-semibold text-ink">
                            {title}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-caption text-ink-muted">
                            <span className="max-w-[14rem] truncate">
                                {files.length === 1
                                    ? activeFilename
                                    : t("blog.agentChat.artifactFileCount", {
                                          count: files.length,
                                      })}
                            </span>
                            {payload?.framework ? (
                                <span className="rounded bg-surface-muted px-1.5 py-0.5 text-micro font-medium text-ink-secondary">
                                    {payload.framework}
                                </span>
                            ) : null}
                            {canPreview ? (
                                <span className="text-ink-muted">
                                    · {t("blog.agentChat.artifactPreviewHint")}
                                </span>
                            ) : null}
                        </div>
                    </div>
                </button>

                <div className="flex shrink-0 items-center gap-1.5">
                    <button
                        type="button"
                        onClick={handleOpen}
                        className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-caption font-medium transition ${
                            isExpanded
                                ? "border-border-strong bg-canvas text-ink"
                                : "border-border bg-canvas text-ink-secondary hover:border-border-strong hover:bg-surface-hover hover:text-ink"
                        }`}
                    >
                        <span>
                            {isOpenInPanel || isViewingStoredActive
                                ? t("blog.agentChat.artifactViewing")
                                : t("blog.agentChat.artifactOpenPreview")}
                        </span>
                        {openArtifact ? (
                            <ArrowUpRight
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                            />
                        ) : (
                            <ChevronDown
                                className={`h-3.5 w-3.5 transition-transform ${
                                    inlineExpanded ? "rotate-180" : ""
                                }`}
                                aria-hidden="true"
                            />
                        )}
                    </button>

                    <button
                        type="button"
                        onClick={() => download(active)}
                        aria-label={t("blog.agentChat.artifactDownloadFile", {
                            name: activeFilename,
                        })}
                        title={t("blog.agentChat.artifactDownload")}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-canvas text-ink-secondary transition hover:border-border-strong hover:bg-surface-hover hover:text-ink"
                    >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                </div>
            </div>

            {errorNotice ? <div className="px-3.5 pb-3">{errorNotice}</div> : null}

            {!openArtifact && inlineExpanded ? (
                <div className="border-t border-border bg-canvas p-3">
                    {files.length > 1 ? (
                        <div
                            role="tablist"
                            aria-label={t("blog.agentChat.artifactFiles")}
                            aria-orientation="horizontal"
                            className="mb-2 flex gap-1.5 overflow-x-auto pb-1"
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
                                                ? "border-accent bg-accent-soft font-semibold text-accent-fg"
                                                : "border-border bg-canvas text-ink-secondary hover:border-border-strong hover:bg-surface-muted"
                                        }`}
                                    >
                                        <FileArtifactIcon
                                            filename={file.path}
                                            format={downloadFormat}
                                            className="h-4 w-4"
                                        />
                                        <span className="max-w-[12rem] truncate">
                                            {file.path}
                                        </span>
                                        {file.path === entry ? (
                                            <span className="rounded bg-surface px-1 text-micro font-semibold text-ink-muted">
                                                {t("blog.agentChat.artifactEntry")}
                                            </span>
                                        ) : null}
                                    </button>
                                );
                            })}
                        </div>
                    ) : null}

                    <div role="tabpanel" aria-label={active.path}>
                        <CodeBlock
                            key={active.path}
                            code={active.content}
                            language={language}
                            defaultMode={canPreview ? "preview" : "code"}
                            appearance="conversation"
                            previewComponent={AgentCodePreview}
                        />
                    </div>

                    {active.truncated ? (
                        <div className="mt-2 rounded-lg bg-warning-soft px-3 py-2 text-caption text-warning-fg">
                            {t("blog.agentChat.artifactTruncated")}
                        </div>
                    ) : null}

                    {payload?.runHint ? (
                        <div className="mt-2 rounded-xl border border-border bg-surface-muted px-3 py-2">
                            <div className="text-micro font-semibold uppercase tracking-wide text-ink-muted">
                                {t("blog.agentChat.artifactRunHint")}
                            </div>
                            <div className="mt-0.5 break-words font-mono text-caption text-ink-secondary">
                                {payload.runHint}
                            </div>
                        </div>
                    ) : null}
                </div>
            ) : null}
        </section>
    );
};

export default ArtifactCard;
