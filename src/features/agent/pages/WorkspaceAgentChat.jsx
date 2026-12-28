import Button from "@shared/ui/primitives/Button";
import { GallerySources } from "../components/gallerySources";
import ConfirmModal from "@shared/ui/overlays/ConfirmModal";
import React, {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import {
    useNavigate,
    useOutletContext,
    useParams,
    useSearchParams,
} from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowDown, FileText } from "lucide-react";
import CustomSelect from "@shared/ui/forms/CustomSelect";
import { workspaceOutputs } from "../utils/workspaceOutputs";
import useAgentArtifact from "../hooks/useAgentArtifact";
import AgentApprovalCard from "../components/AgentApprovalCard";
import AgentArtifactPanel from "../components/AgentArtifactPanel";
import { isRequestCancelled } from "@api";
import { useToast } from "@shared/hooks/useToast";
import Modal from "@shared/ui/overlays/Modal";
import { useAuthSession } from "@features/auth";
import useAgentAttachments from "../hooks/useAgentAttachments";
import useAgentQueryBootstrap from "../hooks/useAgentQueryBootstrap";
import AgentContextDialog from "../components/AgentContextDialog";
import AgentComposer from "../components/AgentComposer";
import {
    getCachedAgentConfig,
    prefetchAgentConfig,
    resetAgentConfigCache,
} from "../services/agentConfigCache";
import {
    agentConversationService,
    readSelectedChatModel,
    saveSelectedChatModel,
} from "../services/agentConversationService";
import WorkspaceAgentLibraryView from "../components/WorkspaceAgentLibraryView";
import AgentConversationTimeline from "../components/AgentConversationTimeline";
import WorkspaceAgentConversationMessage, {
    WorkspaceAgentThoughtCard,
} from "../components/WorkspaceAgentConversationMessage";
import WorkspaceAgentSkeleton from "../components/WorkspaceAgentSkeleton";
import WorkspaceAgentWelcome from "../components/WorkspaceAgentWelcome";
import AgentPresentationDialog from "../components/AgentPresentationDialog";
import { normalizePresentationId } from "../components/presentation";
import AgentDocumentPreviewPanel from "../components/AgentDocumentPreviewPanel";
import AgentArtifactPreviewPanel from "../components/AgentArtifactPreviewPanel";
import AgentPostPreviewPanel from "../components/AgentPostPreviewPanel";
import ProjectKnowledgePanel from "../components/ProjectKnowledgePanel";
import { ProjectKnowledgeOpenerContext } from "../components/projectKnowledgeTree";
import { conversationImages } from "../components/conversationImages";
import {
    GalleryEntry,
    AgentImagePreviewProvider,
    AgentImagePreviewPanel,
    useAgentImagePreview,
} from "../components/AgentImagePreview";
import { mergeLiveTraces, mergeToolTraces } from "../components/agentTrace";
import {
    imageUrlsFromMessages,
    imageUrlsFromSteps,
} from "../components/imageResult";
import {
    getActiveImageGeneration,
    hasStreamingAnswer,
} from "../utils/conversationState";

const EMPTY_ITEMS = [];
const SIDE_PANEL_WIDTH_STORAGE_KEY = "dinqor.agent.sidePanelWidthPct";
const MIN_SPLIT_PANE_PX = 320;
const MIN_SIDE_PANEL_PCT = 25;
const MAX_SIDE_PANEL_PCT = 78;

const readStoredSidePanelWidth = () => {
    try {
        const raw = window.localStorage.getItem(SIDE_PANEL_WIDTH_STORAGE_KEY);
        if (!raw) return null;
        const parsed = Number(raw);
        if (!Number.isFinite(parsed)) return null;
        return Math.min(
            MAX_SIDE_PANEL_PCT,
            Math.max(MIN_SIDE_PANEL_PCT, parsed),
        );
    } catch {
        return null;
    }
};

const clampSidePanelWidth = (pct, containerWidth) => {
    let minPct = MIN_SIDE_PANEL_PCT;
    let maxPct = MAX_SIDE_PANEL_PCT;
    if (Number.isFinite(containerWidth) && containerWidth > 0) {
        const minFromPx = (MIN_SPLIT_PANE_PX / containerWidth) * 100;
        if (minFromPx < 50) {
            minPct = Math.max(minPct, minFromPx);
            maxPct = Math.min(maxPct, 100 - minFromPx);
        }
    }
    if (minPct > maxPct) return 50;
    return Math.round(Math.min(maxPct, Math.max(minPct, pct)) * 10) / 10;
};

const WorkspaceAgentChatContent = () => {
    const {
        image,
        file,
        artifact: previewArtifact,
        post: previewPost,
        openPost,
        openFile,
        openImage,
        openArtifact,
    } = useAgentImagePreview();
    const { t } = useTranslation();
    const navigate = useNavigate();
    const agent = useOutletContext();
    const {
        plugins = [],
        projectKnowledge = null,
        openProjectKnowledge,
        closeProjectKnowledge,
    } = agent;
    const handleOpenProjectKnowledgeFromChat = useCallback(
        (target) => {
            if (!openProjectKnowledge) return;
            openImage(null);
            openFile(null);
            openArtifact(null);
            openPost(null);
            openProjectKnowledge(target);
        },
        [openArtifact, openFile, openImage, openPost, openProjectKnowledge],
    );
    const { conversationId } = useParams();
    const [searchParams, setSearchParams] = useSearchParams();
    const requestedBlogTaskId = searchParams.get("blogTaskId");
    const workspaceView = ["writing", "documents", "memory"].includes(
        searchParams.get("view"),
    )
        ? searchParams.get("view")
        : "chat";
    const reduceMotion = useReducedMotion();
    const toast = useToast();
    const queryParam = searchParams.get("q");
    const draftParam = searchParams.get("draft");
    const pluginParam = searchParams.get("plugin");
    const { userInfo } = useAuthSession();

    const displayName =
        userInfo?.nickname || userInfo?.username || "XanderDING";

    const [input, setInput] = useState("");
    const [previewPlugin, setPreviewPlugin] = useState(null);
    const [articleEditing, setArticleEditing] = useState(false);
    const [memoryOpen, setMemoryOpen] = useState(false);
    const [publishOpen, setPublishOpen] = useState(false);
    const [publishPlatform, setPublishPlatform] = useState("csdn");
    const [contextOpen, setContextOpen] = useState(false);
    const [filePreview, setFilePreview] = useState(null);
    const [draggingFile, setDraggingFile] = useState(false);
    const [editingMessageId, setEditingMessageId] = useState(null);
    const [confirmEdit, setConfirmEdit] = useState(false);
    const editVersion = useRef(null);
    const [editPending, setEditPending] = useState(false);
    const [editingText, setEditingText] = useState("");
    const [sidePanelWidth, setSidePanelWidth] = useState(
        readStoredSidePanelWidth,
    );
    const [resizingSplit, setResizingSplit] = useState(false);

    const splitContainerRef = useRef(null);

    const {
        attachments,
        attachmentItems,
        uploadingAttachments,
        handleFilesSelected,
        handleRemoveAttachment,
        handleRetryAttachment,
        clearAttachments,
        restoreAttachments,
    } = useAgentAttachments({ t, toast });

    const fileInputRef = useRef(null);
    const textareaRef = useRef(null);
    const chatEndRef = useRef(null);
    const chatScrollRef = useRef(null);
    const stickToBottomRef = useRef(true);
    const routeConversationRef = useRef(conversationId);
    const [showScrollToBottom, setShowScrollToBottom] = useState(false);

    const handleScrollPositionChange = useCallback((nearBottom) => {
        setShowScrollToBottom((prev) =>
            prev === !nearBottom ? prev : !nearBottom,
        );
    }, []);

    const handleScrollToBottom = useCallback(() => {
        stickToBottomRef.current = true;
        setShowScrollToBottom(false);
        chatEndRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "end",
        });
    }, []);

    const {
        conversation,
        messages,
        workspaceResults = [],
        loading,
        creating,
        running,
        cancelling,
        approvals,
        decidingApprovalId,
        reconnecting,
        errorMessage,
        failedSubmission,
        liveSteps,
        thoughtDurations,
        thinkingStartedAt,
        sendMessage,
        steerMessage,
        steering,
        cancelTurn,
        decideApproval,
        createConversation,
    } = agent;

    const [approvalMode, setApprovalMode] = useState(
        () => getCachedAgentConfig()?.approvalMode || "ask",
    );
    const [availableModels, setAvailableModels] = useState(
        () => getCachedAgentConfig()?.availableModels || [],
    );
    const [selectedModel, setSelectedModel] = useState(() => {
        const cached = getCachedAgentConfig();
        const stored = readSelectedChatModel();
        if (stored && cached?.availableModels?.some((m) => m.model === stored)) {
            return stored;
        }
        return cached?.defaultModel || stored || "";
    });

    useEffect(() => {
        let active = true;
        prefetchAgentConfig().then((config) => {
            if (!active || !config) return;
            if (config.approvalMode) {
                setApprovalMode(config.approvalMode);
            }
            if (Array.isArray(config.availableModels)) {
                setAvailableModels(config.availableModels);
                const stored = readSelectedChatModel();
                const validStored = config.availableModels.find(
                    (m) => m.model === stored,
                )?.model;
                const fallback =
                    config.defaultModel ||
                    config.availableModels.find((m) => m.isDefault)?.model ||
                    config.availableModels[0]?.model ||
                    "";
                const next = validStored || fallback;
                setSelectedModel(next);
                saveSelectedChatModel(next);
            }
        });
        return () => {
            active = false;
        };
    }, []);

    const handleChangeModel = useCallback((nextModel) => {
        setSelectedModel(nextModel);
        saveSelectedChatModel(nextModel);
    }, []);

    const handleChangeApprovalMode = useCallback(
        async (nextMode) => {
            const previous = approvalMode;
            setApprovalMode(nextMode);
            try {
                const updated =
                    await agentConversationService.updateConfigPreferences({
                        approvalMode: nextMode,
                    });
                resetAgentConfigCache();
                if (updated?.approvalMode) {
                    setApprovalMode(updated.approvalMode);
                }
            } catch (error) {
                setApprovalMode(previous);
                toast.error(
                    error?.message || t("blog.agentChat.approvalModeSaveFailed"),
                );
            }
        },
        [approvalMode, t, toast],
    );

    useEffect(() => {
        setArticleEditing(false);
        setMemoryOpen(false);
        setPublishOpen(false);
        setFilePreview(null);
        openPost(null);
    }, [conversationId, openPost]);

    const conversationMatchesRoute = conversationId
        ? String(conversation?.id ?? "") === String(conversationId)
        : !conversation?.id;
    const visibleMessages = conversationMatchesRoute ? messages : EMPTY_ITEMS;
    const visibleWorkspaceResults = conversationMatchesRoute
        ? workspaceResults
        : EMPTY_ITEMS;
    const visibleLiveSteps = conversationMatchesRoute ? liveSteps : EMPTY_ITEMS;
    const visibleApprovals = conversationMatchesRoute ? approvals : EMPTY_ITEMS;
    const pageLoading = loading || !conversationMatchesRoute;
    const visibleThoughtDurations = conversationMatchesRoute
        ? thoughtDurations
        : EMPTY_ITEMS;
    const visibleThinkingStartedAt = conversationMatchesRoute
        ? thinkingStartedAt
        : null;
    const visibleReconnecting = conversationMatchesRoute && reconnecting;
    const restoredFailure = useRef(null);
    useEffect(() => {
        if (
            !failedSubmission ||
            failedSubmission.id !== String(conversationId) ||
            restoredFailure.current === failedSubmission
        )
            return;
        restoredFailure.current = failedSubmission;
        if (input || attachmentItems.length) return;
        setInput(failedSubmission.content);
        restoreAttachments(failedSubmission.attachments);
    }, [
        failedSubmission,
        conversationId,
        input,
        attachmentItems,
        restoreAttachments,
    ]);

    const visibleErrorMessage = conversationMatchesRoute ? errorMessage : null;
    const visibleCancelling = conversationMatchesRoute && cancelling;
    const isActive =
        conversationMatchesRoute &&
        (running || conversation?.status === "running");
    const awaitingApproval =
        conversationMatchesRoute &&
        conversation?.status === "awaiting_approval";
    const locked =
        isActive ||
        awaitingApproval ||
        creating ||
        pageLoading ||
        conversation?.status === "load_failed";
    const outputs = useMemo(
        () =>
            workspaceOutputs(
                visibleMessages,
                visibleWorkspaceResults,
                visibleLiveSteps,
            ),
        [visibleMessages, visibleWorkspaceResults, visibleLiveSteps],
    );
    const blogTaskId =
        conversationMatchesRoute &&
        outputs.article?.taskId === requestedBlogTaskId
            ? requestedBlogTaskId
            : null;
    const artifact = useAgentArtifact({
        stayInWorkspace: true,
        blogTaskId,
        navigate,
        searchParams,
        setSearchParams,
        t,
        toast,
    });

    useEffect(() => {
        if (routeConversationRef.current === conversationId) return;
        routeConversationRef.current = conversationId;
        setConfirmEdit(false);
        setEditPending(false);
        setEditingMessageId(null);
        setEditingText("");
        setSearchParams(
            (current) => {
                if (
                    !current.has("blogTaskId") &&
                    !current.has("closedTaskId") &&
                    !current.has("draftPostId") &&
                    !current.has("presentation")
                )
                    return current;
                const next = new URLSearchParams(current);
                next.delete("blogTaskId");
                next.delete("closedTaskId");
                next.delete("draftPostId");
                next.delete("presentation");
                return next;
            },
            { replace: true },
        );
    }, [conversationId, setSearchParams]);
    const contextFiles = useMemo(() => {
        const files = new Map();
        for (const file of [
            ...visibleMessages.flatMap((message) => message.attachments || []),
            ...attachments,
        ]) {
            if (file?.url) files.set(file.url, file);
        }
        return [...files.values()];
    }, [visibleMessages, attachments]);

    useEffect(() => {
        const taskId = outputs.article?.taskId;
        if (
            !taskId ||
            articleEditing ||
            blogTaskId === taskId ||
            searchParams.get("closedTaskId") === taskId
        )
            return;
        const next = new URLSearchParams(searchParams);
        next.set("blogTaskId", taskId);
        if (searchParams.get("closedTaskId") !== taskId)
            next.delete("draftPostId");
        next.delete("closedTaskId");
        setSearchParams(next, { replace: true });
    }, [
        articleEditing,
        blogTaskId,
        outputs.article?.taskId,
        searchParams,
        setSearchParams,
    ]);

    const reopenArticle = () => {
        if (!outputs.article?.taskId) return;
        const next = new URLSearchParams(searchParams);
        next.delete("presentation");
        next.set("blogTaskId", outputs.article.taskId);
        next.delete("closedTaskId");
        setSearchParams(next, { replace: true });
    };

    const usePreviewPlugin = () => {
        if (!previewPlugin) return;
        setInput(
            `${input}${input && !input.endsWith(" ") ? " " : ""}@${previewPlugin.key} `,
        );
        setPreviewPlugin(null);
        requestAnimationFrame(() => textareaRef.current?.focus());
    };

    // 同一次工具调用的 start/progress/delta/end 先合成一条轨迹，收口后仍能展开回看。
    const steps = useMemo(
        () => mergeLiveTraces(visibleLiveSteps),
        [visibleLiveSteps],
    );

    /** 持久化消息同样先归并 tool_call / tool_result，刷新后细节不丢。 */
    const timeline = useMemo(
        () =>
            mergeToolTraces(visibleMessages, {
                settled: !isActive && !awaitingApproval && !pageLoading,
            }),
        [visibleMessages, isActive, awaitingApproval, pageLoading],
    );

    const gallery = useMemo(
        () => conversationImages(timeline, steps),
        [timeline, steps],
    );
    const streamingAnswer = useMemo(() => hasStreamingAnswer(steps), [steps]);
    const activeImageGeneration = useMemo(
        () => getActiveImageGeneration(steps),
        [steps],
    );

    const historicalImageUrls = useMemo(
        () => imageUrlsFromMessages(visibleMessages),
        [visibleMessages],
    );

    const liveImageUrls = useMemo(() => imageUrlsFromSteps(steps), [steps]);

    useEffect(() => {
        stickToBottomRef.current = true;
        setShowScrollToBottom(false);
    }, [conversationId]);

    useEffect(() => {
        if (stickToBottomRef.current)
            chatEndRef.current?.scrollIntoView({
                behavior: "auto",
                block: "end",
            });
    }, [visibleApprovals, visibleMessages, steps]);

    const showingTimeline =
        pageLoading ||
        Boolean(
            visibleMessages.length ||
            steps.length ||
            visibleApprovals.length ||
            visibleErrorMessage,
        );
    // Images and file previews can resize after the message commit.
    useEffect(() => {
        const content = chatEndRef.current?.parentElement;
        if (!content || typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver(() => {
            if (stickToBottomRef.current)
                chatEndRef.current?.scrollIntoView({
                    block: "end",
                    behavior: "auto",
                });
        });
        observer.observe(content);
        return () => observer.disconnect();
    }, [conversationId, pageLoading, showingTimeline]);

    const submitText = useCallback(
        async (text, selectedAttachments = [], draft = text) => {
            const trimmed =
                text.trim() || t("blog.agentChat.analyzeAttachments");
            if (!trimmed && selectedAttachments.length === 0) return;
            stickToBottomRef.current = true;
            setShowScrollToBottom(false);

            if (!conversationId) {
                try {
                    const detail = await createConversation(
                        trimmed,
                        selectedAttachments,
                    );
                    if (!detail?.conversation?.id) return;
                    navigate(`/app/${detail.conversation.id}`, {
                        replace: true,
                    });
                    setInput((current) => (current === draft ? "" : current));
                    clearAttachments(selectedAttachments);
                } catch (error) {
                    toast.error(
                        error.message || t("blog.agentChat.sendFailed"),
                    );
                }
                return;
            }
            setInput((current) => (current === draft ? "" : current));
            clearAttachments(selectedAttachments);
            // A new user turn owns a new result surface. Do not keep the previous
            // generated-article panel visible while this turn is running.
            setSearchParams(
                (current) => {
                    if (
                        !current.has("blogTaskId") &&
                        !current.has("draftPostId") &&
                        !current.has("closedTaskId")
                    ) {
                        return current;
                    }
                    const next = new URLSearchParams(current);
                    next.delete("blogTaskId");
                    next.delete("draftPostId");
                    next.delete("closedTaskId");
                    return next;
                },
                { replace: true },
            );
            await sendMessage(trimmed, { attachments: selectedAttachments });
        },
        [
            clearAttachments,
            conversationId,
            createConversation,
            navigate,
            sendMessage,
            setSearchParams,
            t,
            toast,
        ],
    );

    const handleEditMessage = useCallback(
        (id, content) => {
            editVersion.current = conversation?.runVersion;
            setEditingMessageId(id);
            setEditingText(content || "");
        },
        [conversation?.runVersion],
    );

    const handleSubmitEdit = useCallback(
        async (confirmed = false) => {
            const text = editingText.trim();
            if (!text || locked || editPending) return;
            const index = visibleMessages.findIndex(
                (message) => String(message.id) === String(editingMessageId),
            );
            const original = visibleMessages[index];
            const version = editVersion.current;
            if (
                !original ||
                !Number.isSafeInteger(version) ||
                version !== conversation?.runVersion
            ) {
                setConfirmEdit(false);
                toast.error(t("blog.agentChat.editStale"));
                return;
            }
            const hasLaterMessages = visibleMessages
                .slice(index + 1)
                .some((message) => message.kind !== "compaction");
            if (
                confirmed !== true &&
                (hasLaterMessages ||
                    visibleWorkspaceResults.some(
                        (item) => item.runVersion >= original.runVersion,
                    ))
            ) {
                setConfirmEdit(true);
                return;
            }
            setConfirmEdit(false);
            setEditPending(true);
            const accepted = () => {
                if (routeConversationRef.current !== conversationId) return;
                stickToBottomRef.current = true;
                setEditingMessageId(null);
                setEditingText("");
                setEditPending(false);
            };
            try {
                await sendMessage(text, {
                    edit: {
                        messageId: Number(original.id),
                        version,
                        anchorVersion: original.runVersion,
                    },
                    attachments: original.attachments || [],
                    onEditAccepted: accepted,
                });
            } catch (error) {
                toast.error(error.message || t("blog.agentChat.sendFailed"));
            } finally {
                if (routeConversationRef.current === conversationId)
                    setEditPending(false);
            }
        },
        [
            conversationId,
            conversation?.runVersion,
            editPending,
            editingText,
            editingMessageId,
            visibleMessages,
            visibleWorkspaceResults,
            locked,
            sendMessage,
            t,
            toast,
        ],
    );

    const handleCancelEdit = useCallback(() => {
        setEditingMessageId(null);
        setEditingText("");
    }, []);

    const handleRegenerateMessage = useCallback(
        (answerId) => {
            if (locked) return;
            const index =
                answerId == null
                    ? visibleMessages.length
                    : visibleMessages.findIndex(
                          (message) => message.id === answerId,
                      );
            if (index < 0) return;
            const retry =
                answerId == null &&
                failedSubmission?.id === String(conversationId)
                    ? failedSubmission
                    : null;
            const question =
                retry ||
                visibleMessages
                    .slice(0, index)
                    .findLast((message) => message.role === "user");
            if (!question?.content) return;
            // Only an unaccepted submission needs a new user message.
            if (retry) {
                if (
                    input === retry.content &&
                    attachments.length === retry.attachments.length &&
                    attachments.every(
                        (file, i) => file.url === retry.attachments[i].url,
                    )
                ) {
                    void submitText(input, attachments);
                } else {
                    void sendMessage(retry.content, {
                        attachments: retry.attachments,
                    });
                }
                return;
            }
            const version = conversation?.runVersion;
            const messageId = Number(question.id);
            if (
                !Number.isSafeInteger(version) ||
                !Number.isSafeInteger(messageId) ||
                messageId <= 0 ||
                !Number.isSafeInteger(question.runVersion)
            ) {
                toast.error(t("blog.agentChat.editStale"));
                return;
            }
            // Replacing an older turn also removes its descendants.
            if (question !== visibleMessages.findLast((m) => m.role === "user")) {
                handleEditMessage(question.id, question.content);
                setConfirmEdit(true);
                return;
            }
            void sendMessage(question.content, {
                edit: { messageId, version, anchorVersion: question.runVersion },
                attachments: question.attachments || [],
            });
        },
        [
            conversation?.runVersion,
            handleEditMessage,
            t,
            toast,
            locked,
            visibleMessages,
            failedSubmission,
            conversationId,
            input,
            attachments,
            submitText,
            sendMessage,
        ],
    );

    const handleSubmit = async (mode) => {
        if (isActive) {
            const instruction = input.trim();
            if (visibleCancelling || steering || pageLoading || creating) return;
            if (attachmentItems.length || uploadingAttachments || attachments.length) {
                toast.warning(t("blog.agentChat.steerTextOnly"));
                return;
            }
            if (!instruction) return;
            if (instruction.length > 2000) {
                toast.warning(t("blog.agentChat.steerTooLong"));
                return;
            }
            try {
                if (await steerMessage(instruction)) {
                    setInput((draft) => draft === input ? "" : draft);
                }
            } catch (error) {
                if (isRequestCancelled(error)) return;
                toast.error(error?.status === 409
                    ? t("blog.agentChat.steerUnavailable")
                    : t("blog.agentChat.steerFailed"));
            }
            return;
        }
        if (locked || uploadingAttachments) return;
        if (mode === "storybook") {
            const topic = input.trim() || t(attachments.length ? "storybook.fromFiles" : "storybook.surprise");
            await submitText("@create_storybook " + t("storybook.prompt") + " " + topic, attachments, input);
            return;
        }
        if (!input.trim() && attachments.length === 0) {
            toast.warning(t("blog.agentChat.inputRequired"));
            return;
        }
        await submitText(input, attachments);
    };

    const chooseWorkspacePrompt = (prompt) => {
        setInput(prompt);
        requestAnimationFrame(() => textareaRef.current?.focus());
    };

    const askAboutFile = (file) => {
        chooseWorkspacePrompt(
            t("workspace.agent.fileQuestionPrompt", { name: file.name }),
        );
        setSearchParams((current) => {
            const next = new URLSearchParams(current);
            next.delete("view");
            return next;
        });
    };

    const deleteMemory = async (memory) => {
        setSearchParams((current) => {
            const next = new URLSearchParams(current);
            next.delete("view");
            return next;
        });
        await submitText(
            t("workspace.agent.deleteMemoryPrompt", {
                key: memory.memoryKey,
            }),
        );
    };

    const handleQuizSubmit = useCallback(
        async (payload) => {
            if (!conversationId || locked) return false;
            // 答题卡提交是内部协议；服务端会持久化为可读的 quiz_answer，不能先把 JSON 当作用户消息显示。
            // 把结果原样回给卡片：返回 false 时卡片要退回可编辑，不能锁死在"已提交"。
            return sendMessage(JSON.stringify(payload), {
                displayUserMessage: false,
            });
        },
        [conversationId, locked, sendMessage],
    );

    const handleApprovalDecision = useCallback(
        async (approvalId, approved, reason, location, localPublishResult) => {
            try {
                await decideApproval(
                    approvalId,
                    approved,
                    reason,
                    location,
                    localPublishResult,
                );
            } catch (error) {
                toast.error(error.message || t("blog.agentChat.sendFailed"));
            }
        },
        [decideApproval, t, toast],
    );

    useAgentQueryBootstrap({
        conversationId,
        creating,
        draftParam,
        pluginParam,
        plugins,
        queryParam,
        searchParams,
        setInput,
        setSearchParams,
        submitText,
        t,
        toast,
    });

    const canSend =
        Boolean(input.trim() || attachments.length) && !uploadingAttachments;

    const hasPresentationPanel = Boolean(
        normalizePresentationId(searchParams.get("presentation")),
    );
    const hasProjectKnowledgePanel = Boolean(
        projectKnowledge &&
        !image &&
        !file &&
        !previewArtifact &&
        !previewPost &&
        !hasPresentationPanel,
    );
    const hasArticlePanel = Boolean(
        blogTaskId &&
        !image &&
        !file &&
        !previewArtifact &&
        !previewPost &&
        !hasProjectKnowledgePanel &&
        !searchParams.has("presentation"),
    );
    const hasSidePanel = Boolean(
        previewArtifact ||
        previewPost ||
        file ||
        image ||
        hasPresentationPanel ||
        hasProjectKnowledgePanel ||
        hasArticlePanel,
    );

    const persistSidePanelWidth = useCallback((nextWidth) => {
        try {
            if (nextWidth == null) {
                window.localStorage.removeItem(SIDE_PANEL_WIDTH_STORAGE_KEY);
            } else {
                window.localStorage.setItem(
                    SIDE_PANEL_WIDTH_STORAGE_KEY,
                    String(nextWidth),
                );
            }
        } catch {
            // ignore storage errors
        }
    }, []);

    const updateSidePanelWidthFromClientX = useCallback((clientX) => {
        const container = splitContainerRef.current;
        if (!container) return;
        const rect = container.getBoundingClientRect();
        if (!rect.width) return;
        const rawPct = ((rect.right - clientX) / rect.width) * 100;
        const nextWidth = clampSidePanelWidth(rawPct, rect.width);
        setSidePanelWidth(nextWidth);
    }, []);

    useEffect(() => {
        if (!resizingSplit) return undefined;
        const previousCursor = document.body.style.cursor;
        const previousSelect = document.body.style.userSelect;
        document.body.style.cursor = "col-resize";
        document.body.style.userSelect = "none";
        const handleMove = (event) => {
            updateSidePanelWidthFromClientX(event.clientX);
        };
        const handleUp = () => {
            setResizingSplit(false);
        };
        window.addEventListener("pointermove", handleMove);
        window.addEventListener("pointerup", handleUp);
        window.addEventListener("pointercancel", handleUp);
        return () => {
            document.body.style.cursor = previousCursor;
            document.body.style.userSelect = previousSelect;
            window.removeEventListener("pointermove", handleMove);
            window.removeEventListener("pointerup", handleUp);
            window.removeEventListener("pointercancel", handleUp);
        };
    }, [resizingSplit, updateSidePanelWidthFromClientX]);

    useEffect(() => {
        if (!resizingSplit) {
            persistSidePanelWidth(sidePanelWidth);
        }
    }, [resizingSplit, sidePanelWidth, persistSidePanelWidth]);

    const handleSplitPointerDown = useCallback(
        (event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            setResizingSplit(true);
            updateSidePanelWidthFromClientX(event.clientX);
        },
        [updateSidePanelWidthFromClientX],
    );

    const handleSplitReset = useCallback(() => {
        setSidePanelWidth(null);
        persistSidePanelWidth(null);
    }, [persistSidePanelWidth]);

    const handleSplitKeyDown = useCallback(
        (event) => {
            const containerWidth =
                splitContainerRef.current?.getBoundingClientRect().width || 0;
            const current = sidePanelWidth ?? (hasArticlePanel ? 48 : 60);
            if (event.key === "ArrowLeft") {
                event.preventDefault();
                setSidePanelWidth(
                    clampSidePanelWidth(current + 2, containerWidth),
                );
            } else if (event.key === "ArrowRight") {
                event.preventDefault();
                setSidePanelWidth(
                    clampSidePanelWidth(current - 2, containerWidth),
                );
            } else if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                handleSplitReset();
            }
        },
        [sidePanelWidth, hasArticlePanel, handleSplitReset],
    );

    const splitContainerStyle =
        sidePanelWidth != null
            ? { "--agent-side-panel-width": `${sidePanelWidth}%` }
            : undefined;

    return (
        <div
            ref={splitContainerRef}
            style={splitContainerStyle}
            className="relative flex h-full w-full min-w-0 overflow-hidden bg-surface"
            onDragOver={(event) => {
                if (!event.dataTransfer.types.includes("Files")) return;
                event.preventDefault();
                setDraggingFile(true);
            }}
            onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget))
                    setDraggingFile(false);
            }}
            onDrop={(event) => {
                event.preventDefault();
                setDraggingFile(false);
                handleFilesSelected(Array.from(event.dataTransfer.files));
            }}
        >
            <ConfirmModal
                isOpen={confirmEdit}
                onClose={() => setConfirmEdit(false)}
                onConfirm={() => handleSubmitEdit(true)}
                title={t("blog.agentChat.editConfirmTitle")}
                message={t("blog.agentChat.editConfirmMessage")}
                confirmText={t("blog.agentChat.editConfirmSend")}
            />
            {/* Main Chat Content Area */}
            <ProjectKnowledgeOpenerContext.Provider
                value={
                    openProjectKnowledge
                        ? handleOpenProjectKnowledgeFromChat
                        : null
                }
            >
                <GallerySources.Provider value={gallery.images}>
                    <main className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-canvas">
                        {workspaceView === "chat" &&
                            gallery.images.length > 0 && (
                                <GalleryEntry images={gallery.images} />
                            )}
                        {workspaceView !== "chat" ? (
                            <header className="flex h-12 shrink-0 items-center justify-between border-b border-border-subtle px-5 sm:px-8">
                                <span className="text-caption font-medium text-ink-muted">
                                    {workspaceView === "writing"
                                        ? t("workspace.agent.nav.writing")
                                        : workspaceView === "documents"
                                          ? t("workspace.agent.nav.documents")
                                          : workspaceView === "memory"
                                            ? t("workspace.agent.nav.memory")
                                            : t(
                                                  "workspace.agent.workspaceTitle",
                                              )}
                                </span>
                            </header>
                        ) : null}

                        {["writing", "documents", "memory"].includes(
                            workspaceView,
                        ) ? (
                            <>
                                <WorkspaceAgentLibraryView
                                    view={workspaceView}
                                    files={contextFiles}
                                    memories={outputs.memories}
                                    locked={locked}
                                    fileInputRef={fileInputRef}
                                    onChoosePrompt={chooseWorkspacePrompt}
                                    onOpenFile={setFilePreview}
                                    onAskFile={askAboutFile}
                                    onCorrectMemory={(memory) =>
                                        chooseWorkspacePrompt(
                                            t(
                                                "workspace.agent.correctMemoryPrompt",
                                                {
                                                    key: memory.memoryKey,
                                                    content: memory.content,
                                                },
                                            ),
                                        )
                                    }
                                    onDeleteMemory={deleteMemory}
                                    onRecallMemory={() =>
                                        chooseWorkspacePrompt(
                                            t(
                                                "workspace.agent.nav.recallMemoryPrompt",
                                            ),
                                        )
                                    }
                                />
                                <div className="shrink-0 bg-gradient-to-t from-canvas via-canvas/95 to-transparent px-4 pb-3 pt-4">
                                    <div className="mx-auto w-full max-w-3xl 2xl:max-w-4xl 3xl:max-w-[960px]">
                                        <AgentComposer
                                            onOpenContext={
                                                conversationId &&
                                                conversationMatchesRoute
                                                    ? () => setContextOpen(true)
                                                    : undefined
                                            }
                                            input={input}
                                            attachments={attachments}
                                            attachmentItems={attachmentItems}
                                            locked={locked}
                                            uploadingAttachments={
                                                uploadingAttachments
                                            }
                                            canSend={canSend}
                                            isActive={isActive}
                                            canSteer={isActive && !visibleCancelling && !creating && !pageLoading}
                                            isSending={creating || steering}
                                            isCancelling={visibleCancelling}
                                            fileInputRef={fileInputRef}
                                            textareaRef={textareaRef}
                                            onInputChange={setInput}
                                            onFilesSelected={
                                                handleFilesSelected
                                            }
                                            onRemoveAttachment={
                                                handleRemoveAttachment
                                            }
                                            onRetryAttachment={
                                                handleRetryAttachment
                                            }
                                            onSubmit={handleSubmit}
                                            onCancel={cancelTurn}
                                            approvalMode={approvalMode}
                                            onChangeApprovalMode={
                                                handleChangeApprovalMode
                                            }
                                            availableModels={availableModels}
                                            selectedModel={selectedModel}
                                            onChangeModel={handleChangeModel}
                                            plugins={plugins}
                                            t={t}
                                        />
                                        <div className="mt-2 text-center text-micro text-ink-faint/75">
                                            {t("blog.agentChat.multiTurnHint")}
                                        </div>
                                    </div>
                                </div>
                            </>
                        ) : !showingTimeline ? (
                            <WorkspaceAgentWelcome
                                displayName={displayName}
                                input={input}
                                attachments={attachments}
                                attachmentItems={attachmentItems}
                                locked={locked}
                                uploadingAttachments={uploadingAttachments}
                                canSend={canSend}
                                isActive={isActive}
                                canSteer={isActive && !visibleCancelling && !creating && !pageLoading}
                                isSending={creating || steering}
                                isCancelling={visibleCancelling}
                                fileInputRef={fileInputRef}
                                textareaRef={textareaRef}
                                onInputChange={setInput}
                                onFilesSelected={handleFilesSelected}
                                onRemoveAttachment={handleRemoveAttachment}
                                onRetryAttachment={handleRetryAttachment}
                                onSubmit={handleSubmit}
                                onCancel={cancelTurn}
                                approvalMode={approvalMode}
                                onChangeApprovalMode={handleChangeApprovalMode}
                                availableModels={availableModels}
                                selectedModel={selectedModel}
                                onChangeModel={handleChangeModel}
                                plugins={plugins}
                                onPluginPreview={setPreviewPlugin}
                            />
                        ) : (
                            /* Active Chat Stream State */
                            <>
                                <AgentConversationTimeline
                                    onCardPrompt={(text) =>
                                        locked ? false : sendMessage(text)
                                    }
                                    cardsDisabled={locked}
                                    chatScrollRef={chatScrollRef}
                                    stickToBottomRef={stickToBottomRef}
                                    chatEndRef={chatEndRef}
                                    onScrollPositionChange={
                                        handleScrollPositionChange
                                    }
                                    loading={pageLoading}
                                    creating={creating}
                                    running={isActive}
                                    steps={gallery.steps}
                                    messages={visibleMessages}
                                    timeline={gallery.timeline}
                                    approvals={visibleApprovals}
                                    decidingApprovalId={decidingApprovalId}
                                    handleApprovalDecision={
                                        handleApprovalDecision
                                    }
                                    handleQuizSubmit={handleQuizSubmit}
                                    historicalImageUrls={historicalImageUrls}
                                    liveImageUrls={liveImageUrls}
                                    activeImageGeneration={
                                        activeImageGeneration
                                    }
                                    isActive={isActive}
                                    cancelling={visibleCancelling}
                                    streamingAnswer={streamingAnswer}
                                    articleOutput={outputs.article}
                                    onOpenArticle={reopenArticle}
                                    thoughtDurations={visibleThoughtDurations}
                                    thinkingStartedAt={visibleThinkingStartedAt}
                                    reconnecting={visibleReconnecting}
                                    errorMessage={visibleErrorMessage}
                                    onEditMessage={handleEditMessage}
                                    editPending={editPending}
                                    editingMessageId={editingMessageId}
                                    editingText={editingText}
                                    onEditingTextChange={setEditingText}
                                    onCancelEdit={handleCancelEdit}
                                    onSubmitEdit={handleSubmitEdit}
                                    onRegenerateMessage={
                                        handleRegenerateMessage
                                    }
                                    statusLine={t(
                                        "blog.agentChat.reconnecting",
                                    )}
                                    t={t}
                                    messageComponent={
                                        WorkspaceAgentConversationMessage
                                    }
                                    thoughtComponent={WorkspaceAgentThoughtCard}
                                    loadingContent={<WorkspaceAgentSkeleton />}
                                    scrollClassName="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-6 pt-4 sm:px-8"
                                />

                                {conversation?.status === "load_failed" && (
                                    <Button
                                        className="mx-auto"
                                        onClick={agent.retryOpen}
                                        loading={loading}
                                    >
                                        {t("blog.agentImages.retry")}
                                    </Button>
                                )}
                                {/* Bottom Input Bar for Active Chat */}
                                <div className="relative shrink-0 bg-gradient-to-t from-canvas via-canvas/95 to-transparent px-4 pb-3 pt-4">
                                    {showScrollToBottom ? (
                                        <button
                                            type="button"
                                            onClick={handleScrollToBottom}
                                            aria-label={t(
                                                "blog.agentChat.scrollToBottom",
                                            )}
                                            title={t(
                                                "blog.agentChat.scrollToBottom",
                                            )}
                                            className="absolute -top-9 left-1/2 z-20 flex h-9 w-9 -translate-x-1/2 cursor-pointer items-center justify-center rounded-full border border-border bg-canvas text-ink-secondary shadow-subtle transition-colors duration-150 hover:bg-surface-hover hover:text-ink"
                                        >
                                            <ArrowDown className="h-4 w-4" />
                                        </button>
                                    ) : null}
                                    <div className="mx-auto w-full max-w-3xl 2xl:max-w-4xl 3xl:max-w-[960px]">
                                        <AgentComposer
                                            onOpenContext={
                                                conversationId &&
                                                conversationMatchesRoute
                                                    ? () => setContextOpen(true)
                                                    : undefined
                                            }
                                            input={input}
                                            attachments={attachments}
                                            attachmentItems={attachmentItems}
                                            locked={locked}
                                            uploadingAttachments={
                                                uploadingAttachments
                                            }
                                            canSend={canSend}
                                            isActive={isActive}
                                            canSteer={isActive && !visibleCancelling && !creating && !pageLoading}
                                            isSending={creating || steering}
                                            isCancelling={visibleCancelling}
                                            fileInputRef={fileInputRef}
                                            textareaRef={textareaRef}
                                            onInputChange={setInput}
                                            onFilesSelected={
                                                handleFilesSelected
                                            }
                                            onRemoveAttachment={
                                                handleRemoveAttachment
                                            }
                                            onRetryAttachment={
                                                handleRetryAttachment
                                            }
                                            onSubmit={handleSubmit}
                                            onCancel={cancelTurn}
                                            approvalMode={approvalMode}
                                            onChangeApprovalMode={
                                                handleChangeApprovalMode
                                            }
                                            availableModels={availableModels}
                                            selectedModel={selectedModel}
                                            onChangeModel={handleChangeModel}
                                            plugins={plugins}
                                            t={t}
                                        />
                                        <div className="mt-2 text-center text-micro text-ink-faint/75">
                                            {t("blog.agentChat.multiTurnHint")}
                                        </div>
                                    </div>
                                </div>
                            </>
                        )}
                    </main>
                </GallerySources.Provider>
                {hasSidePanel ? (
                    <div
                        role="separator"
                        aria-orientation="vertical"
                        aria-label={t("workspace.agent.resizePreviewPanel")}
                        aria-valuemin={MIN_SIDE_PANEL_PCT}
                        aria-valuemax={MAX_SIDE_PANEL_PCT}
                        aria-valuenow={Math.round(
                            sidePanelWidth ?? (hasArticlePanel ? 48 : 60),
                        )}
                        tabIndex={0}
                        title={t("workspace.agent.resizePreviewPanelHint")}
                        onPointerDown={handleSplitPointerDown}
                        onDoubleClick={handleSplitReset}
                        onKeyDown={handleSplitKeyDown}
                        className="group relative z-30 -mx-[5px] hidden w-2.5 shrink-0 cursor-col-resize select-none items-center justify-center focus-visible:outline-none lg:flex"
                    >
                        <span
                            className={`h-full w-[2px] transition-colors duration-150 ${
                                resizingSplit
                                    ? "bg-accent"
                                    : "bg-transparent group-hover:bg-border-strong group-focus-visible:bg-accent"
                            }`}
                        />
                        <span
                            className={`pointer-events-none absolute h-8 w-1 rounded-full transition-colors duration-150 ${
                                resizingSplit
                                    ? "bg-accent"
                                    : "bg-border-strong/0 group-hover:bg-border-strong group-focus-visible:bg-accent"
                            }`}
                        />
                    </div>
                ) : null}
                {resizingSplit ? (
                    <div
                        aria-hidden="true"
                        className="fixed inset-0 z-50 cursor-col-resize"
                    />
                ) : null}
                {previewArtifact ? (
                    <AgentArtifactPreviewPanel
                        key={
                            previewArtifact.id ||
                            previewArtifact.name ||
                            "artifact"
                        }
                        artifact={previewArtifact}
                    />
                ) : previewPost ? (
                    <AgentPostPreviewPanel
                        key={previewPost.id}
                        post={previewPost}
                    />
                ) : file ? (
                    <AgentDocumentPreviewPanel
                        key={file.id || file.url}
                        file={file}
                    />
                ) : image ? (
                    <AgentImagePreviewPanel
                        images={gallery.images}
                        chatRef={chatScrollRef}
                    />
                ) : (
                    <AgentPresentationDialog />
                )}
                <AnimatePresence>
                    {hasProjectKnowledgePanel ? (
                        <motion.aside
                            key={`pkb-${projectKnowledge.projectId}`}
                            initial={{ opacity: 0, x: reduceMotion ? 0 : 16 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: reduceMotion ? 0 : 16 }}
                            transition={{ duration: reduceMotion ? 0 : 0.22 }}
                            aria-label={t("workspace.projects.kb.panelTitle")}
                            className="absolute inset-0 z-20 min-h-0 border-l border-border bg-canvas lg:relative lg:inset-auto lg:w-[var(--agent-side-panel-width,52%)] lg:shrink-0"
                        >
                            <ProjectKnowledgePanel
                                projectId={projectKnowledge.projectId}
                                projectName={projectKnowledge.projectName}
                                initialPath={projectKnowledge.path}
                                initialVersion={projectKnowledge.version}
                                conversationId={conversationId}
                                refreshToken={visibleWorkspaceResults.length}
                                onClose={closeProjectKnowledge}
                                onPreviewFile={openFile}
                                onOpenConversation={(cid) =>
                                    navigate(`/app/${cid}`)
                                }
                                onInsertAssetRef={(tag) => {
                                    setInput((prev) =>
                                        prev ? `${prev.trimEnd()} ${tag}` : tag,
                                    );
                                    requestAnimationFrame(() =>
                                        textareaRef.current?.focus(),
                                    );
                                }}
                            />
                        </motion.aside>
                    ) : hasArticlePanel ? (
                        <motion.aside
                            key={blogTaskId}
                            initial={{ opacity: 0, x: reduceMotion ? 0 : 16 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: reduceMotion ? 0 : 16 }}
                            transition={{ duration: reduceMotion ? 0 : 0.22 }}
                            aria-label={t("blog.agent.article")}
                            className="absolute inset-0 z-20 min-h-0 border-l border-border bg-canvas lg:relative lg:inset-auto lg:w-[var(--agent-side-panel-width,48%)] lg:shrink-0"
                        >
                            <AgentArtifactPanel
                                editable
                                onEditingChange={setArticleEditing}
                                loading={artifact.artifactLoading}
                                error={artifact.artifactError}
                                taskData={artifact.artifactData}
                                selectedVersionId={artifact.selectedVersionId}
                                isPublishing={locked}
                                isSavingDraft={artifact.isSavingDraft}
                                onPublish={() => setPublishOpen(true)}
                                onCreateDraft={
                                    artifact.handleCreateArtifactDraft
                                }
                                onViewPublished={() => setPublishOpen(true)}
                                onSelectVersion={artifact.setSelectedVersionId}
                                onClose={artifact.handleCloseArtifact}
                            />
                        </motion.aside>
                    ) : null}
                </AnimatePresence>
                {draggingFile ? (
                    <div className="pointer-events-none absolute inset-3 z-40 grid place-items-center rounded-2xl border-2 border-dashed border-border-strong bg-canvas/95 text-title text-ink">
                        {t("workspace.agent.dropFile")}
                    </div>
                ) : null}
                <Modal
                    isOpen={memoryOpen}
                    onClose={() => setMemoryOpen(false)}
                    title={t("workspace.agent.memoryReferenced")}
                    width="max-w-xl"
                >
                    <div className="space-y-4">
                        <div className="text-caption leading-6 text-ink-muted">
                            {t("workspace.agent.memorySourceHint")}
                        </div>
                        {outputs.memories.map((memory) => (
                            <div
                                key={memory.memoryKey}
                                className="border-b border-border pb-4"
                            >
                                <div className="text-caption font-semibold text-ink">
                                    {memory.memoryKey}
                                </div>
                                <div className="mt-2 whitespace-pre-wrap text-body text-ink-secondary">
                                    {memory.content}
                                </div>
                                <div className="mt-2 text-micro text-ink-muted">
                                    {memory.updatedAt}
                                </div>
                                <div className="mt-3 flex gap-2">
                                    <button
                                        type="button"
                                        disabled={locked}
                                        onClick={() => {
                                            setInput(
                                                t(
                                                    "workspace.agent.correctMemoryPrompt",
                                                    {
                                                        key: memory.memoryKey,
                                                        content: memory.content,
                                                    },
                                                ),
                                            );
                                            setMemoryOpen(false);
                                            requestAnimationFrame(() =>
                                                textareaRef.current?.focus(),
                                            );
                                        }}
                                        className="rounded-lg border border-border px-3 py-1.5 text-caption text-ink"
                                    >
                                        {t("blog.edit")}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={locked}
                                        onClick={async () => {
                                            setMemoryOpen(false);
                                            await submitText(
                                                t(
                                                    "workspace.agent.deleteMemoryPrompt",
                                                    { key: memory.memoryKey },
                                                ),
                                            );
                                        }}
                                        className="rounded-lg px-3 py-1.5 text-caption text-ink-muted"
                                    >
                                        {t("common.delete")}
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </Modal>
                <Modal
                    isOpen={publishOpen}
                    onClose={() => setPublishOpen(false)}
                    title={t("workspace.agent.publishChannels")}
                    width="max-w-lg"
                >
                    <div className="space-y-4">
                        <div className="text-body text-ink">
                            {artifact.artifactData?.task?.title}
                        </div>
                        <div className="text-caption leading-6 text-ink-muted">
                            {t("workspace.agent.publishApprovalHint")}
                        </div>
                        <CustomSelect
                            value={publishPlatform}
                            onChange={setPublishPlatform}
                            options={[
                                { value: "csdn", label: "CSDN" },
                                {
                                    value: "juejin",
                                    label: t("workspace.agent.juejinPlatform"),
                                },
                            ]}
                        />
                        <button
                            type="button"
                            disabled={locked || !artifact.draftPostId}
                            onClick={async () => {
                                const postId = artifact.draftPostId;
                                setPublishOpen(false);
                                await submitText(
                                    t("workspace.agent.publishPrompt", {
                                        postId,
                                        title:
                                            artifact.artifactData?.task
                                                ?.title || "",
                                        platform:
                                            publishPlatform === "juejin"
                                                ? t(
                                                      "workspace.agent.juejinPlatform",
                                                  )
                                                : "CSDN",
                                    }),
                                );
                            }}
                            className="rounded-lg bg-ink px-4 py-2 text-caption font-semibold text-white disabled:opacity-50"
                        >
                            {t("workspace.agent.requestPublish")}
                        </button>
                        {visibleApprovals
                            .filter(
                                (approval) =>
                                    approval.toolName === "publish_post",
                            )
                            .map((approval) => (
                                <AgentApprovalCard
                                    key={approval.id}
                                    approval={approval}
                                    deciding={
                                        decidingApprovalId === approval.id
                                    }
                                    onDecision={handleApprovalDecision}
                                />
                            ))}
                        {outputs.publications.map((result, index) => (
                            <div
                                key={index}
                                className="border-t border-border pt-3 text-caption text-ink-secondary"
                            >
                                <div>
                                    {result.platform ||
                                        t(
                                            "workspace.agent.publishChannels",
                                        )}{" "}
                                    ·{" "}
                                    {result.ok
                                        ? t(
                                              "workspace.agent.publicationSucceeded",
                                          )
                                        : result.outcomeUnknown
                                          ? t("blog.publishStatusUnknown")
                                          : t("blog.agent.failed")}
                                </div>
                                {result.error ? (
                                    <div className="mt-2 text-caption leading-6 text-ink-muted">
                                        {result.error}
                                    </div>
                                ) : null}
                                {typeof result.url === "string" &&
                                /^https?:\/\//.test(result.url) ? (
                                    <a
                                        className="mt-2 inline-block underline"
                                        href={result.url}
                                        target="_blank"
                                        rel="noreferrer"
                                    >
                                        {t("blog.agent.viewArticle")}
                                    </a>
                                ) : null}
                            </div>
                        ))}
                    </div>
                </Modal>
                {contextOpen && conversationId && conversationMatchesRoute ? (
                    <AgentContextDialog
                        key={conversationId}
                        conversationId={conversationId}
                        locked={locked}
                        onCompacted={() =>
                            agent.refreshMessages?.(conversationId, {
                                dedupe: false,
                            })
                        }
                        onClose={() => setContextOpen(false)}
                    />
                ) : null}
                <Modal
                    isOpen={Boolean(filePreview)}
                    onClose={() => setFilePreview(null)}
                    title={
                        filePreview?.name ||
                        t("workspace.agent.actions.analyzeDocument")
                    }
                    width="max-w-3xl"
                >
                    {filePreview ? (
                        <div className="space-y-4">
                            <div className="text-caption leading-6 text-ink-muted">
                                {t("workspace.agent.fileContextHint")}
                            </div>
                            {filePreview.contentType?.startsWith("image/") ? (
                                <img
                                    src={filePreview.url}
                                    alt={filePreview.name}
                                    className="max-h-80 w-full object-contain"
                                />
                            ) : (
                                <div className="flex items-center gap-3 rounded-xl border border-border p-5">
                                    <FileText className="h-6 w-6 text-ink-muted" />
                                    <span className="text-body text-ink">
                                        {filePreview.name}
                                    </span>
                                </div>
                            )}
                            <div className="flex flex-wrap gap-3">
                                <a
                                    href={filePreview.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="rounded-lg border border-border px-3 py-2 text-caption text-ink"
                                >
                                    {t("workspace.agent.openFile")}
                                </a>
                                <button
                                    type="button"
                                    disabled={locked}
                                    onClick={() => {
                                        setInput(
                                            t(
                                                "workspace.agent.fileQuestionPrompt",
                                                { name: filePreview.name },
                                            ),
                                        );
                                        setFilePreview(null);
                                        requestAnimationFrame(() =>
                                            textareaRef.current?.focus(),
                                        );
                                    }}
                                    className="rounded-lg bg-ink px-3 py-2 text-caption text-white"
                                >
                                    {t("workspace.agent.askFile")}
                                </button>
                            </div>
                        </div>
                    ) : null}
                </Modal>
                <Modal
                    isOpen={Boolean(previewPlugin)}
                    onClose={() => setPreviewPlugin(null)}
                    title={
                        previewPlugin?.name ||
                        t("workspace.pluginsPage.preview")
                    }
                    width="max-w-xl"
                    footer={
                        <button
                            type="button"
                            onClick={usePreviewPlugin}
                            className="rounded-lg bg-ink px-4 py-2 text-caption font-semibold text-white"
                        >
                            {t("workspace.pluginsPage.usePlugin")}
                        </button>
                    }
                >
                    <div className="space-y-4">
                        <div className="text-micro font-semibold uppercase tracking-[0.12em] text-accent">
                            {previewPlugin?.type === "mcp" ? "MCP" : "Skill"}
                            {previewPlugin?.key ? ` @${previewPlugin.key}` : ""}
                        </div>
                        <p className="text-body leading-6 text-ink">
                            {previewPlugin?.description ||
                                t("workspace.pluginsPage.emptyHint")}
                        </p>
                        {previewPlugin?.instructions ? (
                            <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-xl border border-border bg-surface-muted p-4 text-caption leading-6 text-ink-secondary">
                                {previewPlugin.instructions}
                            </pre>
                        ) : null}
                    </div>
                </Modal>
            </ProjectKnowledgeOpenerContext.Provider>
        </div>
    );
};

const WorkspaceAgentChat = () => {
    const { conversationId } = useParams();
    return (
        <AgentImagePreviewProvider key={conversationId}>
            <WorkspaceAgentChatContent />
        </AgentImagePreviewProvider>
    );
};

export default WorkspaceAgentChat;
