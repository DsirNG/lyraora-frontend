import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
    BookOpen,
    CheckCircle2,
    ChevronDown,
    ChevronRight,
    Copy,
    Download,
    ExternalLink,
    Eye,
    FileText,
    Folder,
    FolderOpen,
    Images,
    Lock,
    Maximize2,
    MessageSquarePlus,
    PanelLeft,
    Pencil,
    Plus,
    RefreshCw,
    Search,
    Unlock,
    X,
} from "lucide-react";
import { isRequestCancelled } from "@api";
import Button from "@shared/ui/primitives/Button";
import CustomSelect from "@shared/ui/forms/CustomSelect";
import FormField from "@shared/ui/forms/FormField";
import { formInputCls, formInputSmCls } from "@shared/ui/forms/formStyles";
import ConfirmModal from "@shared/ui/overlays/ConfirmModal";
import Modal from "@shared/ui/overlays/Modal";
import LoadingSpinner from "@shared/ui/feedback/LoadingSpinner";
import { useToast } from "@shared/hooks/useToast";
import { agentConversationService } from "../services/agentConversationService";
import AgentMarkdown from "./AgentMarkdown";
import FileArtifactIcon from "./FileArtifactIcon";
import {
    buildProjectDocumentTree,
    collectAllFolderPaths,
    computeKnowledgeStats,
    createClientRequestId,
} from "./projectKnowledgeTree";

const EMPTY_ARRAY = [];

const STATE_BADGE_STYLES = {
    proposal: "bg-warning-soft text-warning-fg",
    confirmed: "bg-success-soft text-success-fg",
    locked: "bg-accent-soft text-accent-fg",
};

const STATE_DOT_STYLES = {
    proposal: "bg-warning",
    confirmed: "bg-success",
    locked: "bg-accent",
};

function formatShortTime(value) {
    if (!value) return "";
    const parsed = new Date(
        typeof value === "string" && !value.includes("T")
            ? `${value.replace(" ", "T")}Z`
            : value,
    );
    if (Number.isNaN(parsed.getTime())) return String(value);
    return parsed.toLocaleString([], {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
    });
}

function StateBadge({ state, t }) {
    const key =
        state === "locked"
            ? "workspace.projects.kb.stateLocked"
            : state === "confirmed"
              ? "workspace.projects.kb.stateConfirmed"
              : "workspace.projects.kb.stateProposal";
    const style = STATE_BADGE_STYLES[state] || STATE_BADGE_STYLES.proposal;
    return (
        <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-micro font-semibold ${style}`}
        >
            {state === "locked" ? <Lock size={11} /> : null}
            <span>{t(key)}</span>
        </span>
    );
}

function DocumentTreeNodes({
    nodes,
    depth = 0,
    collapsedFolders,
    onToggleFolder,
    selectedPath,
    onSelectPath,
    t,
}) {
    return nodes.map((node) => {
        if (node.kind === "folder") {
            const collapsed = collapsedFolders.has(node.path);
            const Chevron = collapsed ? ChevronRight : ChevronDown;
            const FolderIcon = collapsed ? Folder : FolderOpen;
            return (
                <div key={`folder:${node.path}`}>
                    <button
                        type="button"
                        onClick={() => onToggleFolder(node.path)}
                        aria-expanded={!collapsed}
                        style={{ paddingLeft: `${depth * 12 + 8}px` }}
                        className="flex min-h-8 w-full items-center gap-1.5 rounded-lg pr-2 text-left text-caption font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
                    >
                        <Chevron size={13} className="shrink-0 text-ink-muted" />
                        <FolderIcon size={14} className="shrink-0 text-ink-muted" />
                        <span className="min-w-0 flex-1 truncate">{node.name}</span>
                        <span className="shrink-0 text-micro text-ink-faint">
                            {node.docCount}
                        </span>
                    </button>
                    {!collapsed ? (
                        <div>
                            <DocumentTreeNodes
                                nodes={node.children}
                                depth={depth + 1}
                                collapsedFolders={collapsedFolders}
                                onToggleFolder={onToggleFolder}
                                selectedPath={selectedPath}
                                onSelectPath={onSelectPath}
                                t={t}
                            />
                        </div>
                    ) : null}
                </div>
            );
        }

        const active = selectedPath === node.path;
        const dotCls = STATE_DOT_STYLES[node.doc.state] || STATE_DOT_STYLES.proposal;
        return (
            <button
                key={`file:${node.path}`}
                type="button"
                onClick={() => onSelectPath(node.path)}
                style={{ paddingLeft: `${depth * 12 + 22}px` }}
                className={`flex min-h-8 w-full items-center gap-1.5 rounded-lg pr-2 text-left text-caption transition-colors ${
                    active
                        ? "bg-surface-muted font-medium text-ink"
                        : "font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink"
                }`}
            >
                <FileText size={13} className="shrink-0 text-ink-muted" />
                <span className="min-w-0 flex-1 truncate">{node.name}</span>
                <span className="shrink-0 text-micro text-ink-faint">
                    {`v${node.doc.version}`}
                </span>
                <span
                    aria-label={t(
                        node.doc.state === "locked"
                            ? "workspace.projects.kb.stateLocked"
                            : node.doc.state === "confirmed"
                              ? "workspace.projects.kb.stateConfirmed"
                              : "workspace.projects.kb.stateProposal",
                    )}
                    className={`size-1.5 shrink-0 rounded-full ${dotCls}`}
                />
            </button>
        );
    });
}

export default function ProjectKnowledgePanel({
    projectId,
    projectName = "",
    initialPath = null,
    initialVersion = null,
    conversationId = null,
    refreshToken = 0,
    onClose,
    onEditingChange,
    onPreviewFile,
    onOpenConversation,
    onInsertAssetRef,
}) {
    const { t } = useTranslation();
    const toast = useToast();

    const [overview, setOverview] = useState(null);
    const [loadingTree, setLoadingTree] = useState(true);
    const [treeError, setTreeError] = useState(false);
    const [reloadCounter, setReloadCounter] = useState(0);

    const [selectedPath, setSelectedPath] = useState(initialPath || "");
    const [selectedVersion, setSelectedVersion] = useState(
        initialVersion ? Number(initialVersion) : null,
    );
    const [docDetail, setDocDetail] = useState(null);
    const [loadingDoc, setLoadingDoc] = useState(false);

    const [searchQuery, setSearchQuery] = useState("");
    const [collapsedFolders, setCollapsedFolders] = useState(() => new Set());
    const [materialsOpen, setMaterialsOpen] = useState(true);
    const [treeMobileOpen, setTreeMobileOpen] = useState(!initialPath);

    const [editorMode, setEditorMode] = useState(null); // null | "create" | "edit"
    const [draftPath, setDraftPath] = useState("");
    const [draftContent, setDraftContent] = useState("");
    const [draftVersion, setDraftVersion] = useState(0);
    const [savingDoc, setSavingDoc] = useState(false);
    const [reviewBusy, setReviewBusy] = useState(null); // null | "confirmed" | "locked" | "unlock"
    const [unlockConfirmOpen, setUnlockConfirmOpen] = useState(false);
    const [downloadingAttachmentId, setDownloadingAttachmentId] = useState(null);
    const [previewAsset, setPreviewAsset] = useState(null);

    const mutationLockRef = useRef(false);

    useEffect(() => {
        onEditingChange?.(Boolean(editorMode));
    }, [editorMode, onEditingChange]);

    // Reconnecting a hidden panel must not replay the original deep link.
    const previousTarget = useRef({ initialPath, initialVersion, projectId });
    useEffect(() => {
        const previous = previousTarget.current;
        if (previous.initialPath === initialPath && previous.initialVersion === initialVersion && previous.projectId === projectId) return;
        if (editorMode) return;
        previousTarget.current = { initialPath, initialVersion, projectId };
        if (initialPath) {
            setSelectedPath(initialPath);
            setSelectedVersion(initialVersion ? Number(initialVersion) : null);
            setTreeMobileOpen(false);
        }
    }, [initialPath, initialVersion, projectId, editorMode]);

    useEffect(() => {
        if (!projectId) return undefined;
        const controller = new AbortController();
        setLoadingTree(true);
        setTreeError(false);

        agentConversationService
            .getProjectKnowledge(projectId, { signal: controller.signal })
            .then((data) => {
                if (controller.signal.aborted) return;
                const docs = Array.isArray(data?.documents) ? data.documents : [];
                setOverview({
                    project: data?.project || { id: projectId, name: projectName },
                    documents: docs,
                    files: Array.isArray(data?.files) ? data.files : [],
                    galleries: Array.isArray(data?.galleries) ? data.galleries : [],
                });
                setSelectedPath((prev) => {
                    if (prev && docs.some((item) => item.path === prev)) return prev;
                    return docs[0]?.path || "";
                });
            })
            .catch((err) => {
                if (controller.signal.aborted || isRequestCancelled(err)) return;
                setTreeError(true);
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoadingTree(false);
            });

        return () => controller.abort();
    }, [projectId, projectName, reloadCounter, refreshToken]);

    useEffect(() => {
        if (!projectId || !selectedPath) {
            setDocDetail(null);
            return undefined;
        }
        const controller = new AbortController();
        setLoadingDoc(true);

        agentConversationService
            .getProjectDocument(projectId, selectedPath, selectedVersion, {
                signal: controller.signal,
            })
            .then((data) => {
                if (controller.signal.aborted) return;
                setDocDetail(data || null);
            })
            .catch((err) => {
                if (controller.signal.aborted || isRequestCancelled(err)) return;
                toast.error(
                    err?.response?.data?.message ||
                        t("workspace.projects.kb.loadFailed"),
                );
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoadingDoc(false);
            });

        return () => controller.abort();
    }, [projectId, selectedPath, selectedVersion, reloadCounter, refreshToken, t, toast]);

    useEffect(() => {
        const handleKeyDown = (event) => {
            if (event.key !== "Escape") return;
            if (previewAsset || unlockConfirmOpen) return;
            if (editorMode) return;
            onClose?.();
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [editorMode, onClose, previewAsset, unlockConfirmOpen]);

    const documents = overview?.documents ?? EMPTY_ARRAY;
    const files = overview?.files ?? EMPTY_ARRAY;
    const galleries = overview?.galleries ?? EMPTY_ARRAY;

    const stats = useMemo(() => computeKnowledgeStats(documents), [documents]);
    const treeNodes = useMemo(
        () => buildProjectDocumentTree(documents, searchQuery),
        [documents, searchQuery],
    );

    const filteredFiles = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return files;
        return files.filter(
            (item) =>
                String(item.name || "").toLowerCase().includes(q) ||
                String(item.conversationTitle || "").toLowerCase().includes(q),
        );
    }, [files, searchQuery]);

    const filteredGalleries = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return galleries;
        return galleries.filter(
            (item) =>
                String(item.title || "").toLowerCase().includes(q) ||
                String(item.conversationTitle || "").toLowerCase().includes(q),
        );
    }, [galleries, searchQuery]);

    const handleToggleFolder = useCallback((folderPath) => {
        setCollapsedFolders((prev) => {
            const next = new Set(prev);
            if (next.has(folderPath)) next.delete(folderPath);
            else next.add(folderPath);
            return next;
        });
    }, []);

    const handleSelectPath = useCallback((path) => {
        setSelectedPath(path);
        setSelectedVersion(null);
        setEditorMode(null);
        setTreeMobileOpen(false);
    }, []);

    const handleStartCreate = useCallback(() => {
        const defaultPrefix =
            selectedPath && selectedPath.includes("/")
                ? `${selectedPath.slice(0, selectedPath.lastIndexOf("/") + 1)}`
                : "";
        setDraftPath(defaultPrefix);
        setDraftContent("");
        setEditorMode("create");
        setTreeMobileOpen(false);
    }, [selectedPath]);

    const handleStartEdit = useCallback(() => {
        if (!docDetail?.document) return;
        setDraftPath(docDetail.document.path);
        setDraftContent(docDetail.document.content || "");
        setDraftVersion(Number(docDetail.document.version || 1));
        setEditorMode("edit");
    }, [docDetail]);

    const versions = docDetail?.versions ?? EMPTY_ARRAY;
    const latestVersion = versions[0]?.version ?? docDetail?.document?.version ?? 1;
    const latestState = versions[0]?.state ?? docDetail?.document?.state ?? "proposal";
    const activeDoc = docDetail?.document ?? null;
    const referencedAssets = docDetail?.referencedAssets ?? EMPTY_ARRAY;
    const viewingHistorical =
        Boolean(activeDoc) && activeDoc.version !== latestVersion;

    const versionOptions = useMemo(
        () =>
            versions.map((ver) => ({
                value: String(ver.version),
                label: t("workspace.projects.kb.versionOption", {
                    version: ver.version,
                    state: t(
                        ver.state === "locked"
                            ? "workspace.projects.kb.stateLocked"
                            : ver.state === "confirmed"
                              ? "workspace.projects.kb.stateConfirmed"
                              : "workspace.projects.kb.stateProposal",
                    ),
                }),
            })),
        [t, versions],
    );

    const handleSaveDocument = async (event) => {
        event.preventDefault();
        if (mutationLockRef.current || !projectId) return;
        const cleanPath = draftPath.trim().replace(/^\/+|\/+$/g, "");
        const cleanContent = draftContent.trim();
        if (!cleanPath || !cleanContent) return;

        mutationLockRef.current = true;
        setSavingDoc(true);
        try {
            const expectedVersion =
                editorMode === "create" ? 0 : draftVersion;
            const result = await agentConversationService.saveProjectDocument(
                projectId,
                {
                    path: cleanPath,
                    expectedVersion,
                    content: cleanContent,
                    conversationId: conversationId ? Number(conversationId) : undefined,
                    requestId: createClientRequestId("save"),
                },
            );
            const newRevision = result?.revision;
            setEditorMode(null);
            setSelectedPath(newRevision?.path || cleanPath);
            setSelectedVersion(null);
            setCollapsedFolders((prev) => {
                if (prev.size === 0) return prev;
                const next = new Set(prev);
                const parts = (newRevision?.path || cleanPath).split("/");
                for (let idx = 1; idx < parts.length; idx += 1) {
                    next.delete(parts.slice(0, idx).join("/"));
                }
                return next;
            });
            setReloadCounter((value) => value + 1);
            toast.success(
                t("workspace.projects.kb.savedToast", {
                    version: newRevision?.version ?? expectedVersion + 1,
                }),
            );
        } catch (err) {
            if (!isRequestCancelled(err)) {
                toast.error(
                    err?.response?.data?.message ||
                        t("workspace.projects.failed"),
                );
            }
        } finally {
            mutationLockRef.current = false;
            setSavingDoc(false);
        }
    };

    const performReview = async (targetState, busyKey) => {
        if (mutationLockRef.current || !projectId || !activeDoc) return;
        mutationLockRef.current = true;
        setReviewBusy(busyKey);
        try {
            const result = await agentConversationService.reviewProjectDocument(
                projectId,
                {
                    path: activeDoc.path,
                    expectedVersion: latestVersion,
                    state: targetState,
                    conversationId: conversationId ? Number(conversationId) : undefined,
                    requestId: createClientRequestId("rev"),
                },
            );
            const newVersion = result?.revision?.version ?? latestVersion + 1;
            setUnlockConfirmOpen(false);
            setSelectedVersion(null);
            setReloadCounter((value) => value + 1);
            const toastKey =
                busyKey === "unlock"
                    ? "workspace.projects.kb.unlockedToast"
                    : targetState === "locked"
                      ? "workspace.projects.kb.lockedToast"
                      : "workspace.projects.kb.confirmedToast";
            toast.success(t(toastKey, { version: newVersion }));
        } catch (err) {
            if (!isRequestCancelled(err)) {
                toast.error(
                    err?.response?.data?.message ||
                        t("workspace.projects.failed"),
                );
            }
        } finally {
            mutationLockRef.current = false;
            setReviewBusy(null);
        }
    };

    const handleDownloadAttachment = async (fileItem) => {
        if (downloadingAttachmentId !== null) return;
        setDownloadingAttachmentId(fileItem.attachmentId);
        try {
            const bytes = await agentConversationService.readAttachment(
                fileItem.attachmentId,
            );
            const blob = new Blob([bytes], {
                type: fileItem.contentType || "application/octet-stream",
            });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = fileItem.name || `attachment-${fileItem.attachmentId}`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (err) {
            if (!isRequestCancelled(err)) {
                toast.error(
                    err?.response?.data?.message ||
                        t("workspace.projects.kb.loadFailed"),
                );
            }
        } finally {
            setDownloadingAttachmentId(null);
        }
    };

    const handleCopyAssetId = async (assetId) => {
        try {
            await navigator.clipboard.writeText(String(assetId));
            toast.success(t("workspace.projects.kb.copiedAssetId", { id: assetId }));
        } catch {
            toast.info(`#${assetId}`);
        }
    };

    const handleInsertAsset = (asset) => {
        if (!onInsertAssetRef) {
            void handleCopyAssetId(asset.assetId);
            return;
        }
        const tag = asset.label
            ? `${asset.label}（素材ID=${asset.assetId}）`
            : `素材ID=${asset.assetId}`;
        onInsertAssetRef(tag);
        setPreviewAsset(null);
        toast.success(t("workspace.projects.kb.insertedAssetRef"));
    };

    const resolvedName = overview?.project?.name || projectName;
    const allExpanded =
        collapsedFolders.size === 0 &&
        collectAllFolderPaths(treeNodes).length > 0;

    return (
        <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-canvas">
            <ConfirmModal
                isOpen={unlockConfirmOpen}
                onClose={() => {
                    if (!reviewBusy) setUnlockConfirmOpen(false);
                }}
                onConfirm={() => performReview("confirmed", "unlock")}
                confirming={reviewBusy === "unlock"}
                danger={false}
                title={t("workspace.projects.kb.unlockConfirmTitle")}
                message={t("workspace.projects.kb.unlockConfirmMessage")}
                confirmText={t("workspace.projects.kb.unlockAction")}
            />

            <Modal
                isOpen={Boolean(previewAsset)}
                onClose={() => setPreviewAsset(null)}
                title={
                    previewAsset
                        ? `${previewAsset.label || previewAsset.title} · ${t("workspace.projects.kb.assetBadge", { id: previewAsset.assetId })}`
                        : ""
                }
                width="max-w-2xl"
                footer={
                    previewAsset ? (
                        <div className="flex flex-wrap items-center justify-end gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => handleCopyAssetId(previewAsset.assetId)}
                            >
                                <Copy size={14} />
                                <span>{t("workspace.projects.kb.copyAssetId")}</span>
                            </Button>
                            {onInsertAssetRef ? (
                                <Button
                                    type="button"
                                    variant="ink"
                                    size="sm"
                                    onClick={() => handleInsertAsset(previewAsset)}
                                >
                                    <MessageSquarePlus size={14} />
                                    <span>{t("workspace.projects.kb.insertAssetRef")}</span>
                                </Button>
                            ) : null}
                        </div>
                    ) : null
                }
            >
                {previewAsset ? (
                    <div className="flex flex-col items-center gap-3">
                        <img
                            src={previewAsset.url}
                            alt={previewAsset.label || previewAsset.title}
                            className="max-h-[62vh] w-auto rounded-xl border border-border object-contain"
                        />
                        <div className="flex flex-wrap items-center gap-2 text-caption text-ink-muted">
                            <span>
                                {t("workspace.projects.kb.assetBadge", {
                                    id: previewAsset.assetId,
                                })}
                            </span>
                            {previewAsset.width && previewAsset.height ? (
                                <span>{`· ${previewAsset.width}×${previewAsset.height}`}</span>
                            ) : null}
                            {previewAsset.title ? (
                                <span>{`· ${previewAsset.title}`}</span>
                            ) : null}
                        </div>
                    </div>
                ) : null}
            </Modal>

            {/* Panel Header */}
            <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border-subtle px-3 sm:px-4">
                <div className="flex min-w-0 items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setTreeMobileOpen((prev) => !prev)}
                        aria-label={t("workspace.projects.kb.toggleTree")}
                        title={t("workspace.projects.kb.toggleTree")}
                        className="grid size-8 shrink-0 place-items-center rounded-lg text-ink-muted hover:bg-surface-hover hover:text-ink md:hidden"
                    >
                        <PanelLeft size={16} />
                    </button>
                    <BookOpen size={16} className="shrink-0 text-accent" />
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <span className="truncate text-body font-semibold text-ink">
                                {resolvedName || t("workspace.projects.kb.panelTitle")}
                            </span>
                            <span className="hidden shrink-0 rounded-md bg-surface-muted px-2 py-0.5 text-micro text-ink-muted sm:inline-block">
                                {t("workspace.projects.kb.stats", {
                                    total: stats.total,
                                    locked: stats.locked,
                                })}
                            </span>
                        </div>
                    </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={loadingTree || savingDoc}
                        onClick={handleStartCreate}
                    >
                        <Plus size={14} />
                        <span className="hidden sm:inline">
                            {t("workspace.projects.kb.newDoc")}
                        </span>
                    </Button>
                    <button
                        type="button"
                        aria-label={t("workspace.projects.kb.refresh")}
                        title={t("workspace.projects.kb.refresh")}
                        disabled={loadingTree}
                        onClick={() => setReloadCounter((value) => value + 1)}
                        className="grid size-8 place-items-center rounded-lg text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-50"
                    >
                        <RefreshCw
                            size={15}
                            className={loadingTree ? "animate-spin" : ""}
                        />
                    </button>
                    {onClose ? (
                        <button
                            type="button"
                            aria-label={t("workspace.projects.kb.close")}
                            title={t("workspace.projects.kb.close")}
                            onClick={onClose}
                            disabled={Boolean(editorMode)}
                            className="grid size-8 place-items-center rounded-lg text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-50"
                        >
                            <X size={16} />
                        </button>
                    ) : null}
                </div>
            </div>

            {/* Body Split: Left File Tree + Right Document Viewer */}
            <div className="relative flex min-h-0 flex-1 overflow-hidden">
                {/* Left Directory Tree Column */}
                <aside
                    className={`${
                        treeMobileOpen
                            ? "absolute inset-0 z-10 flex w-full"
                            : "hidden"
                    } min-h-0 flex-col border-r border-border-subtle bg-surface md:relative md:inset-auto md:flex md:w-60 md:shrink-0`}
                >
                    <div className="shrink-0 border-b border-border-subtle p-2.5">
                        <div className="relative">
                            <Search
                                size={14}
                                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-faint"
                            />
                            <input
                                type="search"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                aria-label={t("workspace.projects.kb.searchPlaceholder")}
                                placeholder={t("workspace.projects.kb.searchPlaceholder")}
                                className={`${formInputSmCls} rounded-xl pl-8`}
                            />
                        </div>
                    </div>

                    <div className="min-h-0 flex-1 overflow-y-auto p-2">
                        {loadingTree && !overview ? (
                            <div className="py-8">
                                <LoadingSpinner
                                    size="sm"
                                    text={t("workspace.projects.kb.loadingTree")}
                                />
                            </div>
                        ) : treeError ? (
                            <div className="flex flex-col items-center gap-2 px-3 py-8 text-center">
                                <div className="text-caption text-ink-muted">
                                    {t("workspace.projects.kb.loadFailed")}
                                </div>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                        setReloadCounter((value) => value + 1)
                                    }
                                >
                                    {t("workspace.projects.retry")}
                                </Button>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {/* Documents Tree Section */}
                                <div>
                                    <div className="mb-1 flex items-center justify-between px-2">
                                        <span className="text-micro font-semibold text-ink-faint">
                                            {t("workspace.projects.kb.docsSection")}
                                        </span>
                                        {collectAllFolderPaths(treeNodes).length >
                                        0 ? (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setCollapsedFolders(
                                                        allExpanded
                                                            ? new Set(
                                                                  collectAllFolderPaths(
                                                                      treeNodes,
                                                                  ),
                                                              )
                                                            : new Set(),
                                                    )
                                                }
                                                className="text-micro text-ink-muted hover:text-ink"
                                            >
                                                {allExpanded ? "−" : "+"}
                                            </button>
                                        ) : null}
                                    </div>

                                    {documents.length === 0 ? (
                                        <div className="rounded-xl border border-dashed border-border p-3 text-caption text-ink-muted">
                                            <div className="font-medium text-ink-secondary">
                                                {t("workspace.projects.kb.emptyTree")}
                                            </div>
                                            <div className="mt-1 text-micro leading-relaxed">
                                                {t("workspace.projects.kb.emptyTreeHint")}
                                            </div>
                                        </div>
                                    ) : treeNodes.length === 0 ? (
                                        <div className="px-2 py-3 text-caption text-ink-muted">
                                            {t("workspace.projects.kb.noSearchMatch")}
                                        </div>
                                    ) : (
                                        <div className="space-y-0.5">
                                            <DocumentTreeNodes
                                                nodes={treeNodes}
                                                collapsedFolders={collapsedFolders}
                                                onToggleFolder={handleToggleFolder}
                                                selectedPath={selectedPath}
                                                onSelectPath={handleSelectPath}
                                                t={t}
                                            />
                                        </div>
                                    )}
                                </div>

                                {/* Project Attachments & Galleries Section */}
                                {filteredFiles.length > 0 ||
                                filteredGalleries.length > 0 ? (
                                    <div className="border-t border-border-subtle pt-2">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setMaterialsOpen((prev) => !prev)
                                            }
                                            aria-expanded={materialsOpen}
                                            className="flex min-h-7 w-full items-center justify-between px-2 text-micro font-semibold text-ink-faint hover:text-ink"
                                        >
                                            <span>
                                                {t(
                                                    "workspace.projects.kb.materialsSection",
                                                )}
                                            </span>
                                            {materialsOpen ? (
                                                <ChevronDown size={13} />
                                            ) : (
                                                <ChevronRight size={13} />
                                            )}
                                        </button>

                                        {materialsOpen ? (
                                            <div className="mt-1 space-y-2">
                                                {filteredFiles.length > 0 ? (
                                                    <div className="space-y-0.5">
                                                        <div className="px-2 text-micro text-ink-faint">
                                                            {t(
                                                                "workspace.projects.kb.filesGroup",
                                                                {
                                                                    count: filteredFiles.length,
                                                                },
                                                            )}
                                                        </div>
                                                        {filteredFiles.map((fileItem) => (
                                                            <div
                                                                key={`att:${fileItem.messageId}:${fileItem.attachmentId}`}
                                                                className="group flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-caption text-ink-secondary hover:bg-surface-hover"
                                                            >
                                                                <FileArtifactIcon
                                                                    filename={fileItem.name}
                                                                    className="h-4 w-4"
                                                                />
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        if (onPreviewFile) {
                                                                            onPreviewFile({
                                                                                id: fileItem.attachmentId,
                                                                                name: fileItem.name,
                                                                                contentType:
                                                                                    fileItem.contentType,
                                                                            });
                                                                        } else {
                                                                            void handleDownloadAttachment(
                                                                                fileItem,
                                                                            );
                                                                        }
                                                                    }}
                                                                    title={fileItem.name}
                                                                    className="min-w-0 flex-1 truncate text-left hover:text-ink"
                                                                >
                                                                    {fileItem.name}
                                                                </button>
                                                                {onPreviewFile ? (
                                                                    <button
                                                                        type="button"
                                                                        aria-label={t(
                                                                            "workspace.projects.kb.previewFile",
                                                                        )}
                                                                        title={t(
                                                                            "workspace.projects.kb.previewFile",
                                                                        )}
                                                                        onClick={() =>
                                                                            onPreviewFile({
                                                                                id: fileItem.attachmentId,
                                                                                name: fileItem.name,
                                                                                contentType:
                                                                                    fileItem.contentType,
                                                                            })
                                                                        }
                                                                        className="grid size-6 shrink-0 place-items-center rounded text-ink-muted hover:text-ink"
                                                                    >
                                                                        <Eye size={13} />
                                                                    </button>
                                                                ) : null}
                                                                <button
                                                                    type="button"
                                                                    aria-label={t(
                                                                        "workspace.projects.kb.downloadFile",
                                                                    )}
                                                                    title={t(
                                                                        "workspace.projects.kb.downloadFile",
                                                                    )}
                                                                    disabled={
                                                                        downloadingAttachmentId ===
                                                                        fileItem.attachmentId
                                                                    }
                                                                    onClick={() =>
                                                                        handleDownloadAttachment(
                                                                            fileItem,
                                                                        )
                                                                    }
                                                                    className="grid size-6 shrink-0 place-items-center rounded text-ink-muted hover:text-ink disabled:opacity-50"
                                                                >
                                                                    <Download size={13} />
                                                                </button>
                                                            </div>
                                                        ))}
                                                    </div>
                                                ) : null}

                                                {filteredGalleries.length > 0 ? (
                                                    <div className="space-y-0.5">
                                                        <div className="px-2 text-micro text-ink-faint">
                                                            {t(
                                                                "workspace.projects.kb.galleriesGroup",
                                                                {
                                                                    count: filteredGalleries.length,
                                                                },
                                                            )}
                                                        </div>
                                                        {filteredGalleries.map((gal) => (
                                                            <button
                                                                key={`gal:${gal.conversationId}:${gal.messageId}`}
                                                                type="button"
                                                                disabled={!onOpenConversation}
                                                                onClick={() =>
                                                                    onOpenConversation?.(
                                                                        gal.conversationId,
                                                                    )
                                                                }
                                                                className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-caption text-ink-secondary hover:bg-surface-hover hover:text-ink disabled:cursor-default"
                                                            >
                                                                <Images
                                                                    size={14}
                                                                    className="shrink-0 text-ink-muted"
                                                                />
                                                                <span className="min-w-0 flex-1 truncate">
                                                                    {gal.title ||
                                                                        gal.conversationTitle}
                                                                </span>
                                                                <span className="shrink-0 text-micro text-ink-faint">
                                                                    {t(
                                                                        "workspace.projects.kb.galleryPages",
                                                                        {
                                                                            count: gal.itemCount,
                                                                        },
                                                                    )}
                                                                </span>
                                                                {onOpenConversation ? (
                                                                    <ExternalLink
                                                                        size={12}
                                                                        className="shrink-0 text-ink-faint"
                                                                    />
                                                                ) : null}
                                                            </button>
                                                        ))}
                                                    </div>
                                                ) : null}
                                            </div>
                                        ) : null}
                                    </div>
                                ) : null}
                            </div>
                        )}
                    </div>
                </aside>

                {/* Right Document Content / Editor Column */}
                <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-canvas">
                    {editorMode ? (
                        <form
                            onSubmit={handleSaveDocument}
                            className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4 sm:p-5"
                        >
                            <div className="space-y-4">
                                <FormField
                                    label={t("workspace.projects.kb.pathLabel")}
                                    htmlFor="pkb-doc-path"
                                    hint={
                                        editorMode === "create"
                                            ? t("workspace.projects.kb.pathHint")
                                            : undefined
                                    }
                                >
                                    <input
                                        id="pkb-doc-path"
                                        autoFocus={editorMode === "create"}
                                        value={draftPath}
                                        disabled={
                                            savingDoc || editorMode === "edit"
                                        }
                                        maxLength={160}
                                        placeholder={t(
                                            "workspace.projects.kb.pathPlaceholder",
                                        )}
                                        onChange={(e) =>
                                            setDraftPath(e.target.value)
                                        }
                                        className={`${formInputCls} rounded-xl`}
                                    />
                                </FormField>

                                <FormField
                                    label={t("workspace.projects.kb.contentLabel")}
                                    htmlFor="pkb-doc-content"
                                >
                                    <textarea
                                        id="pkb-doc-content"
                                        autoFocus={editorMode === "edit"}
                                        rows={16}
                                        maxLength={8000}
                                        disabled={savingDoc}
                                        value={draftContent}
                                        placeholder={t(
                                            "workspace.projects.kb.contentPlaceholder",
                                        )}
                                        onChange={(e) =>
                                            setDraftContent(e.target.value)
                                        }
                                        className={`${formInputCls} min-h-[280px] resize-y rounded-xl py-2.5 leading-relaxed`}
                                    />
                                </FormField>

                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-micro text-ink-muted">
                                        {t("workspace.projects.kb.charCount", {
                                            count: draftContent.length,
                                        })}
                                    </span>
                                    <div className="flex items-center gap-2">
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            disabled={savingDoc}
                                            onClick={() => setEditorMode(null)}
                                        >
                                            {t("workspace.projects.kb.cancelEdit")}
                                        </Button>
                                        <Button
                                            type="submit"
                                            variant="ink"
                                            size="sm"
                                            loading={savingDoc}
                                            disabled={
                                                !draftPath.trim() ||
                                                !draftContent.trim()
                                            }
                                        >
                                            {t(
                                                editorMode === "create"
                                                    ? "workspace.projects.kb.createProposal"
                                                    : "workspace.projects.kb.saveProposal",
                                            )}
                                        </Button>
                                    </div>
                                </div>
                            </div>
                        </form>
                    ) : !selectedPath ? (
                        <div className="m-auto flex max-w-xs flex-col items-center gap-3 px-6 text-center">
                            <BookOpen size={28} className="text-ink-faint" />
                            <div className="text-body text-ink-secondary">
                                {documents.length === 0
                                    ? t("workspace.projects.kb.emptyTree")
                                    : t("workspace.projects.kb.selectPrompt")}
                            </div>
                            {documents.length === 0 ? (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={handleStartCreate}
                                >
                                    <Plus size={14} />
                                    <span>
                                        {t("workspace.projects.kb.newDoc")}
                                    </span>
                                </Button>
                            ) : null}
                        </div>
                    ) : loadingDoc && !activeDoc ? (
                        <div className="m-auto">
                            <LoadingSpinner
                                size="md"
                                text={t("workspace.projects.kb.loadingDoc")}
                            />
                        </div>
                    ) : activeDoc ? (
                        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                            {/* Document Metadata & Review Action Bar */}
                            <div className="shrink-0 space-y-2.5 border-b border-border-subtle px-4 py-3 sm:px-5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex min-w-0 items-center gap-2">
                                        <span className="truncate text-title text-ink">
                                            {activeDoc.path}
                                        </span>
                                        <StateBadge
                                            state={activeDoc.state}
                                            t={t}
                                        />
                                    </div>

                                    {versionOptions.length > 0 ? (
                                        <div className="w-36 shrink-0">
                                            <CustomSelect
                                                size="xs"
                                                portal
                                                value={String(activeDoc.version)}
                                                options={versionOptions}
                                                onChange={(val) => {
                                                    const num = Number(val);
                                                    setSelectedVersion(
                                                        num === latestVersion
                                                            ? null
                                                            : num,
                                                    );
                                                }}
                                            />
                                        </div>
                                    ) : null}
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-2 text-micro text-ink-muted">
                                        {activeDoc.createdAt ? (
                                            <span>
                                                {t(
                                                    "workspace.projects.kb.updatedAt",
                                                    {
                                                        time: formatShortTime(
                                                            activeDoc.createdAt,
                                                        ),
                                                    },
                                                )}
                                            </span>
                                        ) : null}
                                        {activeDoc.sourceConversation &&
                                        onOpenConversation &&
                                        String(activeDoc.sourceConversation) !==
                                            String(conversationId) ? (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    onOpenConversation(
                                                        activeDoc.sourceConversation,
                                                    )
                                                }
                                                className="inline-flex items-center gap-1 text-accent hover:underline"
                                            >
                                                <span>
                                                    {t(
                                                        "workspace.projects.kb.openSourceChat",
                                                    )}
                                                </span>
                                                <ExternalLink size={11} />
                                            </button>
                                        ) : null}
                                    </div>

                                    {viewingHistorical ? (
                                        <div className="flex items-center gap-2">
                                            <span className="text-micro text-warning-fg">
                                                {t(
                                                    "workspace.projects.kb.historicalNotice",
                                                    {
                                                        version:
                                                            activeDoc.version,
                                                        latest: latestVersion,
                                                    },
                                                )}
                                            </span>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={() =>
                                                    setSelectedVersion(null)
                                                }
                                            >
                                                {t(
                                                    "workspace.projects.kb.backToLatest",
                                                )}
                                            </Button>
                                        </div>
                                    ) : (
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            {latestState === "proposal" ? (
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    disabled={
                                                        reviewBusy !== null
                                                    }
                                                    loading={
                                                        reviewBusy ===
                                                        "confirmed"
                                                    }
                                                    onClick={() =>
                                                        performReview(
                                                            "confirmed",
                                                            "confirmed",
                                                        )
                                                    }
                                                >
                                                    <CheckCircle2 size={14} />
                                                    <span>
                                                        {t(
                                                            "workspace.projects.kb.confirmAction",
                                                        )}
                                                    </span>
                                                </Button>
                                            ) : null}

                                            {latestState !== "locked" ? (
                                                <>
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="sm"
                                                        disabled={
                                                            reviewBusy !== null
                                                        }
                                                        loading={
                                                            reviewBusy ===
                                                            "locked"
                                                        }
                                                        onClick={() =>
                                                            performReview(
                                                                "locked",
                                                                "locked",
                                                            )
                                                        }
                                                    >
                                                        <Lock size={14} />
                                                        <span>
                                                            {t(
                                                                "workspace.projects.kb.lockAction",
                                                            )}
                                                        </span>
                                                    </Button>
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="sm"
                                                        disabled={
                                                            reviewBusy !== null
                                                        }
                                                        onClick={handleStartEdit}
                                                    >
                                                        <Pencil size={14} />
                                                        <span>
                                                            {t(
                                                                "workspace.projects.kb.editAction",
                                                            )}
                                                        </span>
                                                    </Button>
                                                </>
                                            ) : (
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    disabled={
                                                        reviewBusy !== null
                                                    }
                                                    onClick={() =>
                                                        setUnlockConfirmOpen(
                                                            true,
                                                        )
                                                    }
                                                >
                                                    <Unlock size={14} />
                                                    <span>
                                                        {t(
                                                            "workspace.projects.kb.unlockAction",
                                                        )}
                                                    </span>
                                                </Button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Scrollable Referenced Assets + Markdown Content */}
                            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
                                {referencedAssets.length > 0 ? (
                                    <div className="mb-5 rounded-2xl border border-border bg-surface p-3.5">
                                        <div className="mb-2.5 flex items-center justify-between">
                                            <span className="text-caption font-semibold text-ink">
                                                {t(
                                                    "workspace.projects.kb.referencedAssetsTitle",
                                                    {
                                                        count: referencedAssets.length,
                                                    },
                                                )}
                                            </span>
                                        </div>
                                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                                            {referencedAssets.map((asset) => (
                                                <button
                                                    key={asset.assetId}
                                                    type="button"
                                                    onClick={() =>
                                                        setPreviewAsset(asset)
                                                    }
                                                    className="group flex flex-col overflow-hidden rounded-xl border border-border-subtle bg-canvas text-left transition-colors hover:border-border-strong"
                                                >
                                                    <div className="relative aspect-[3/4] w-full overflow-hidden bg-surface-muted">
                                                        <img
                                                            src={asset.url}
                                                            alt={
                                                                asset.label ||
                                                                asset.title
                                                            }
                                                            loading="lazy"
                                                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                                                        />
                                                        <span className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-md bg-canvas/85 text-ink opacity-0 transition-opacity group-hover:opacity-100">
                                                            <Maximize2 size={12} />
                                                        </span>
                                                    </div>
                                                    <div className="space-y-0.5 p-2">
                                                        <div className="truncate text-caption font-medium text-ink">
                                                            {asset.label ||
                                                                asset.title}
                                                        </div>
                                                        <div className="text-micro text-ink-muted">
                                                            {t(
                                                                "workspace.projects.kb.assetBadge",
                                                                {
                                                                    id: asset.assetId,
                                                                },
                                                            )}
                                                        </div>
                                                    </div>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                ) : null}

                                <div className="text-body text-ink">
                                    <AgentMarkdown content={activeDoc.content} />
                                </div>
                            </div>
                        </div>
                    ) : null}
                </div>
            </div>
        </div>
    );
}
