import React, { useState, useCallback, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
    CloudUpload,
    Columns2,
    Edit3,
    Eye,
    Save,
    Send,
    SlidersHorizontal,
    X,
} from "lucide-react";
import Button from "@shared/ui/primitives/Button";
import SegmentedTabs from "@shared/ui/navigation/SegmentedTabs";
import PublishHeader from "../components/PublishHeader";
import PublishSettings from "../components/PublishSettings";
import PublishEditor from "../components/PublishEditor";
import ArticleSyncModal from "../components/manage/ArticleSyncModal";
import usePublishData from "../hooks/usePublishData";
import usePublishForm from "../hooks/usePublishForm";
import usePublishSubmit from "../hooks/usePublishSubmit";
import { useToast } from "@shared/hooks/useToast";
import useIsMobile from "@shared/hooks/useIsMobile";
import PageSkeleton from "@shared/ui/feedback/PageSkeleton";
import ConfirmModal from "@shared/ui/overlays/ConfirmModal";

/**
 * 博客发布 / 编辑页面：空间化沉浸式写作工作室（支持专注编辑 / 双栏对照 / 阅读预览）
 */
const BlogPublish = ({
    islandExpanded = false,
    onToggleIslandExpanded,
    filterSlotEl = null,
    actionSlotEl = null,
}) => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const toast = useToast();
    const hasIslandShell = Boolean(onToggleIslandExpanded && actionSlotEl);
    const [searchParams] = useSearchParams();
    const editId = searchParams.get("id");
    const isEditMode = Boolean(editId);

    const isMobile = useIsMobile();
    const [editorMode, setEditorMode] = useState("split");
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
    const [syncModalOpen, setSyncModalOpen] = useState(false);
    const [syncedFlags, setSyncedFlags] = useState({});
    const toggleSettings = () => setIsSettingsOpen((prev) => !prev);
    const editorRef = useRef(null);
    const dirtyRef = useRef(false);

    const {
        formData,
        setField,
        resetFromPost,
        draftStatus,
        isDraftStatusVisible,
        consumeDraft,
    } = usePublishForm({ isEditMode });

    const onDataReady = useCallback(
        ({ post, error }) => {
            if (error) {
                if (isEditMode) {
                    toast.error(error.message || t("blog.articleNotFound"));
                    navigate("/app?view=articles", { replace: true });
                }
                return;
            }
            if (post) {
                resetFromPost(post);
                setSyncedFlags({
                    status: post.status,
                    postType: post.postType,
                    platformSync: post.platformSync || [],
                    wechatMpSynced: post.wechatMpSynced,
                    juejinSynced: post.juejinSynced,
                    csdnSynced: post.csdnSynced,
                });
            }
        },
        [isEditMode, toast, navigate, t, resetFromPost],
    );

    const { pageLoading, categories, availableTags } = usePublishData({
        editId,
        isEditMode,
        onDataReady,
    });

    const { loading, handlePublish, handleSaveDraft } = usePublishSubmit({
        onMissingCategory: () => setIsSettingsOpen(true),
        formData,
        isEditMode,
        editId,
        toast,
        consumeDraft,
    });

    useEffect(() => {
        if (isMobile && editorMode === "split") {
            setEditorMode("write");
        }
    }, [editorMode, isMobile]);

    const markDirty = useCallback(
        (field, value) => {
            if (isEditMode) dirtyRef.current = true;
            setField(field, value);
        },
        [isEditMode, setField],
    );

    useEffect(() => {
        if (!isEditMode) return undefined;
        const warnBeforeUnload = (event) => {
            if (!dirtyRef.current) return;
            event.preventDefault();
            event.returnValue = "";
        };
        window.addEventListener("beforeunload", warnBeforeUnload);
        return () =>
            window.removeEventListener("beforeunload", warnBeforeUnload);
    }, [isEditMode]);

    const leavePage = () => {
        navigate("/app?view=articles");
    };

    const handleBack = () => {
        if (isEditMode && dirtyRef.current) {
            setConfirmLeaveOpen(true);
            return;
        }
        leavePage();
    };

    const handleConfirmLeave = () => {
        dirtyRef.current = false;
        setConfirmLeaveOpen(false);
        leavePage();
    };

    const handleEditorModeChange = useCallback((nextMode) => {
        setEditorMode(nextMode);
        if (nextMode !== "preview") {
            setTimeout(() => editorRef.current?.focus(), 10);
        }
    }, []);

    if (pageLoading) {
        return <PageSkeleton variant="editor" text={t("blog.loading")} />;
    }

    const modeItems = [
        {
            value: "write",
            icon: Edit3,
            label: t("blog.edit", "编辑"),
        },
        ...(!isMobile
            ? [
                  {
                      value: "split",
                      icon: Columns2,
                      label: t("blog.splitMode", "分栏"),
                  },
              ]
            : []),
        {
            value: "preview",
            icon: Eye,
            label: t("blog.preview", "预览"),
        },
    ];

    const renderIslandFilterControls = () => (
        <>
            <SegmentedTabs
                size="sm"
                layoutId="creator-publish-mode-island"
                value={editorMode}
                onChange={handleEditorModeChange}
                items={modeItems}
                className="!border-0 !bg-transparent !p-0"
            />
            <button
                type="button"
                onClick={() => onToggleIslandExpanded(false)}
                aria-label={t("common.close")}
                title={t("common.close")}
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
            >
                <X className="h-3.5 w-3.5" />
            </button>
        </>
    );

    const renderIslandHeaderActions = () => (
        <>
            {isEditMode && editId ? (
                <Button
                    variant="outline"
                    size="sm"
                    icon={CloudUpload}
                    onClick={() => setSyncModalOpen(true)}
                    disabled={loading}
                    title={t("articleSync.multiPlatformSync")}
                    aria-label={t("articleSync.multiPlatformSync")}
                    className="h-8 w-8 shrink-0 rounded-full p-0"
                />
            ) : null}
            <Button
                variant="outline"
                size="sm"
                icon={Save}
                onClick={handleSaveDraft}
                disabled={loading}
                title={t("contentLibrary.saveToLibrary")}
                aria-label={t("contentLibrary.saveToLibrary")}
                className="h-8 w-8 shrink-0 rounded-full p-0"
            />
            <Button
                variant="outline"
                size="sm"
                icon={SlidersHorizontal}
                onClick={toggleSettings}
                aria-pressed={isSettingsOpen}
                aria-label={t("blog.publishSettings", "Document Settings")}
                title={t("blog.publishSettings", "Document Settings")}
                className={`h-8 w-8 shrink-0 rounded-full p-0 ${
                    isSettingsOpen ? "border-border-strong bg-surface-muted text-ink" : ""
                }`}
            />
            <Button
                variant="ink"
                size="sm"
                icon={Send}
                loading={loading}
                onClick={handlePublish}
                className="h-8 shrink-0 rounded-full px-3.5 font-medium"
            >
                {loading ? t("blog.publishing") : t("blog.publishNow")}
            </Button>
        </>
    );

    return (
        <div className="flex h-full min-h-0 flex-col overflow-hidden bg-canvas font-sans">
            {hasIslandShell && actionSlotEl
                ? createPortal(renderIslandHeaderActions(), actionSlotEl)
                : null}
            {hasIslandShell && islandExpanded && filterSlotEl
                ? createPortal(renderIslandFilterControls(), filterSlotEl)
                : null}

            <div className={hasIslandShell ? "md:hidden" : ""}>
                <PublishHeader
                    t={t}
                    isEditMode={isEditMode}
                    isMobile={isMobile}
                    editorMode={editorMode}
                    onEditorModeChange={handleEditorModeChange}
                    loading={loading}
                    isSettingsOpen={isSettingsOpen}
                    draftStatus={draftStatus}
                    showDraftStatus={isDraftStatusVisible && !isEditMode}
                    onBack={handleBack}
                    onSaveDraft={handleSaveDraft}
                    onOpenSync={
                        isEditMode && editId
                            ? () => setSyncModalOpen(true)
                            : undefined
                    }
                    onToggleSettings={toggleSettings}
                    onPublish={handlePublish}
                />
            </div>

            <div className="relative min-h-0 flex-1 overflow-hidden">
                <main className="h-full min-w-0 overflow-hidden">
                    <PublishEditor
                        ref={editorRef}
                        editorMode={
                            isMobile && editorMode === "split"
                                ? "write"
                                : editorMode
                        }
                        title={formData.title}
                        onTitleChange={(title) => markDirty("title", title)}
                        content={formData.content}
                        onContentChange={(content) =>
                            markDirty("content", content)
                        }
                        coverImage={formData.coverImage}
                        disabled={loading}
                    />
                </main>

                <PublishSettings
                    t={t}
                    isSettingsOpen={isSettingsOpen}
                    categories={categories}
                    availableTags={availableTags}
                    values={formData}
                    content={formData.content}
                    onChange={markDirty}
                    onToggleSettings={toggleSettings}
                />
            </div>

            <ConfirmModal
                isOpen={confirmLeaveOpen}
                onClose={() => setConfirmLeaveOpen(false)}
                onConfirm={handleConfirmLeave}
                title={t("blog.unsavedLeaveTitle")}
                message={t("blog.unsavedLeaveMessage")}
                confirmText={t("common.confirm")}
                cancelText={t("common.cancel")}
            />

            {syncModalOpen && isEditMode && editId ? (
                <ArticleSyncModal
                    post={{
                        id: Number(editId) || editId,
                        title:
                            formData.title || t("profile.blogManage.untitled"),
                        content: formData.content,
                        summary: formData.summary,
                        ...syncedFlags,
                    }}
                    onClose={() => setSyncModalOpen(false)}
                    onWechatReceipt={(receipt) => setSyncedFlags((prev) => ({
                        ...prev,
                        platformSync: [
                            ...(prev.platformSync || []).filter((item) => item.platform !== "wechat_mp"),
                            receipt,
                        ],
                    }))}
                    onSynced={(platformId) =>
                        setSyncedFlags((prev) => ({
                            ...prev,
                            [`${platformId}Synced`]: true,
                        }))
                    }
                />
            ) : null}
        </div>
    );
};

export default BlogPublish;
