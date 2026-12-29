import Modal from "@shared/ui/overlays/Modal";
import Button from "@shared/ui/primitives/Button";
import DictationButton from "./DictationButton";
import PresentationReferences from "./PresentationReferences";
import { agentPluginService } from "../services/agentPluginService";
import FileArtifactIcon from "./FileArtifactIcon";
import ApprovalModeMenu from "./ApprovalModeMenu";
import ModelSelectMenu from "./ModelSelectMenu";
import PluginIcon from "./PluginIcon";
import {
    extractActiveMentionQuery,
    filterMentionPlugins,
    insertPluginMention,
    tokenizePluginMentions,
} from "./pluginMention";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { pasteAttachments } from "../utils/pasteAttachments";
import {
    AlertCircle,
    AtSign,
    Blocks,
    BookOpen,
    Check,
    Globe,
    Image as ImageIcon,
    Loader2,
    PenLine,
    Play,
    Plus,
    RotateCcw,
    ArrowUp,
    Square,
    Target,
    X,
} from "lucide-react";

const ACCEPTED_ATTACHMENT_TYPES =
    "image/png,image/jpeg,image/webp,image/gif,.pdf,.txt,.md,.json,.html,.xml,.doc,.docx,.rtf,.odt,.ppt,.pptx,.csv,.xls,.xlsx,.tsv,.java,.js,.jsx,.ts,.tsx,.py,.css,.mp3,.m4a,.wav,.aac,.ogg,.opus,.flac,.webm";

const QUICK_ACTIONS = [
    {
        key: "generateImage",
        icon: ImageIcon,
        iconClassName: "bg-surface-muted text-ink-secondary",
    },
    {
        key: "searchWeb",
        icon: Globe,
        iconClassName: "bg-surface-muted text-ink-secondary",
    },
    {
        key: "generatePractice",
        icon: PenLine,
        iconClassName: "bg-surface-muted text-ink-secondary",
    },
    {
        key: "importKnowledge",
        icon: BookOpen,
        iconClassName: "bg-surface-muted text-ink-secondary",
    },
];

const PastedTextEditor = ({ attachment, onClose, onSave, onRestore, t }) => {
    const [text, setText] = useState(attachment.paste.text);
    return (
        <Modal isOpen title={attachment.name} onClose={onClose} width="max-w-2xl" bodyScrollable={false}
            footer={<>
                <Button variant="ghost" onClick={() => onRestore(text)}>
                    {t("blog.agentChat.restorePaste")}
                </Button>
                <Button disabled={!text.trim()} onClick={() => onSave(text)}>
                    {t("blog.agentChat.savePaste")}
                </Button>
            </>}
        >
            <textarea aria-label={attachment.name} value={text}
                onChange={event => setText(event.target.value)}
                className="h-full w-full resize-none rounded-xl border border-border bg-canvas p-3 text-body leading-6 text-ink focus:border-accent focus:outline-none" />
        </Modal>
    );
};

const AttachmentPreview = ({ attachment, onRemove, onRetry, onPreview, t }) => {
    const status = attachment.status || "ready";
    const identifier = attachment.clientId || attachment.url;
    const isImage = Boolean(attachment.contentType?.startsWith("image/"));
    const imageSrc = attachment.url || attachment.previewUrl;
    const progress = Math.max(0, Math.min(100, Number(attachment.progress) || 0));

    const progressLabel = progress >= 100
        ? t("blog.agentChat.attachmentProcessing")
        : progress > 0 ? `${progress}%` : t("blog.agentChat.attachmentUploading");

    return (
        <div
            className="group relative min-w-0 max-w-full"
            data-attachment-status={status}
        >
            {status === "uploading" ? (
                isImage ? (
                    <div
                        className="relative h-16 w-16 overflow-hidden rounded-xl border border-border bg-surface-muted"
                        role="progressbar"
                        aria-label={attachment.name}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={progress}
                    >
                        {imageSrc ? (
                            <img
                                src={imageSrc}
                                alt={attachment.name}
                                className="h-full w-full object-cover opacity-55"
                            />
                        ) : null}
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-0.5 bg-canvas/45 text-ink">
                            <Loader2 className="h-4 w-4 animate-spin text-accent" />
                            <span className="text-[10px] font-medium tabular-nums">
                                {progressLabel}
                            </span>
                        </div>
                        <div className="absolute inset-x-0 bottom-0 h-1 bg-border-subtle">
                            <div
                                className="h-full bg-accent transition-[width] duration-150"
                                style={{ width: `${progress}%` }}
                            />
                        </div>
                    </div>
                ) : (
                    <div
                        className="relative flex h-10 items-center gap-2 overflow-hidden rounded-xl border border-border bg-surface-muted/50 px-3 text-caption text-ink"
                        role="progressbar"
                        aria-label={attachment.name}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={progress}
                    >
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-accent" />
                        <span className="max-w-36 truncate">
                            {attachment.name}
                        </span>
                        <span className="shrink-0 text-micro font-medium tabular-nums text-ink-muted">
                            {progressLabel}
                        </span>
                        <div className="absolute inset-x-0 bottom-0 h-0.5 bg-border-subtle">
                            <div
                                className="h-full bg-accent transition-[width] duration-150"
                                style={{ width: `${progress}%` }}
                            />
                        </div>
                    </div>
                )
            ) : status === "error" ? (
                <div className="flex h-10 items-center gap-2 rounded-xl border border-danger/45 bg-danger/5 px-3 text-caption text-danger">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {attachment.paste ? (
                        <button type="button" className="max-w-32 truncate text-ink underline" onClick={onPreview}>
                            {attachment.name}
                        </button>
                    ) : <span className="max-w-32 truncate text-ink">{attachment.name}</span>}
                    <span className="max-w-56 truncate text-micro" title={attachment.errorMessage}>
                        {attachment.errorMessage || t("blog.agentChat.attachmentUploadFailedShort")}
                    </span>
                    {onRetry ? (
                        <button
                            type="button"
                            onClick={() => onRetry(identifier)}
                            aria-label={t(
                                "blog.agentChat.retryAttachmentUpload",
                            )}
                            title={t("blog.agentChat.retryAttachmentUpload")}
                            className="grid h-6 w-6 shrink-0 cursor-pointer place-items-center rounded-full text-danger transition-colors hover:bg-danger/10"
                        >
                            <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                    ) : null}
                </div>
            ) : attachment.paste ? (
                <button type="button" onClick={onPreview} title={t("blog.agentChat.editPaste")}
                    className="flex h-12 max-w-full items-center gap-2 rounded-xl border border-border px-3 text-left hover:bg-surface-muted">
                    <FileArtifactIcon filename={attachment.name} className="h-9 w-9 shrink-0" />
                    <span className="min-w-0">
                        <span className="block max-w-40 truncate text-caption text-ink">{attachment.name}</span>
                        <span className="block text-micro text-ink-muted">
                            {t("blog.agentChat.pasteLength", { count: attachment.paste.text.length })}
                        </span>
                    </span>
                </button>
            ) : isImage ? (
                <img
                    src={attachment.url}
                    alt={attachment.name}
                    className="h-16 w-16 rounded-xl border border-border object-cover"
                />
            ) : (
                <div className="flex h-10 items-center gap-2 rounded-xl border border-border px-3 text-caption text-ink">
                    <FileArtifactIcon filename={attachment.name} className="h-10 w-10" />
                    <span className="max-w-40 truncate">{attachment.name}</span>
                </div>
            )}
            <button
                type="button"
                onClick={() => onRemove(identifier)}
                aria-label={
                    status === "uploading"
                        ? t("blog.agentChat.cancelAttachmentUpload")
                        : t("blog.agentChat.removeAttachment")
                }
                title={
                    status === "uploading"
                        ? t("blog.agentChat.cancelAttachmentUpload")
                        : t("blog.agentChat.removeAttachment")
                }
                className="absolute -right-1.5 -top-1.5 grid h-5 w-5 cursor-pointer place-items-center rounded-full bg-accent text-canvas shadow-subtle transition-colors hover:bg-accent-700"
            >
                <X className="h-3 w-3" />
            </button>
        </div>
    );
};

const AgentComposer = ({
    input,
    references = [],
    onRemoveReference,
    attachments,
    attachmentItems,
    locked,
    uploadingAttachments,
    canSend,
    isActive,
    canSteer = false,
    isPaused = false,
    isSending = false,
    isCancelling = false,
    fileInputRef,
    textareaRef,
    showQuickActions = false,
    approvalMode = "ask",
    availableModels = [],
    selectedModel = "",
    onInputChange,
    onFilesSelected,
    textActions,
    onRemoveAttachment,
    onRetryAttachment,
    onSubmit,
    onCancel,
    onChangeApprovalMode,
    onChangeModel,
    onOpenContext,
    plugins = [],
    quickActions = QUICK_ACTIONS,
    t,
}) => {
    const modes = ["geometry", "fine"].map(key => ({
        key, label: t("blog.agentChat.model3d." + key), prefix: t("blog.agentChat.model3d." + key + "Prompt"),
    }));
    const visibleAttachments = attachmentItems ?? attachments ?? [];
    const [editingId, setEditingId] = useState(null);
    const editing = editingId && visibleAttachments.find(item => item.clientId === editingId);
    const hasDraft = Boolean(input.trim() || visibleAttachments.length || uploadingAttachments);
    const pause = isActive && !hasDraft;
    const resume = isPaused && !isActive && !hasDraft;
    const busy = isCancelling || isSending;
    const sendEnabled = hasDraft && canSend && (isActive ? canSteer : !locked) && !busy;
    const actionEnabled = !busy && (pause || (resume && !locked) || sendEnabled);
    const actionLabel = isCancelling ? t("blog.agentChat.stopping")
        : isSending ? t("blog.agentChat.sending")
        : pause ? t("blog.agentChat.pause")
        : resume ? t("blog.agentChat.resume")
        : canSteer ? t("blog.agentChat.steer") : t("blog.agentChat.send");
    const ActionIcon = busy ? Loader2 : pause ? Square : resume ? Play : ArrowUp;
    const runAction = (event) => {
        // A double click must not immediately reverse a pause or a send.
        if (!actionEnabled || event.detail > 1) return;
        if (pause) return onCancel();
        if (resume) return onSubmit("resume");
        return onSubmit();
    };
    const [addMenuOpen, setAddMenuOpen] = useState(false);
    const [mentionTriggered, setMentionTriggered] = useState(false);
    const [mentionDismissed, setMentionDismissed] = useState(false);
    const [mentionIndex, setMentionIndex] = useState(0);
    const [caretPos, setCaretPos] = useState(null);
    const mirrorRef = useRef(null);
    const [recentPluginIds, setRecentPluginIds] = useState(() => {
        try {
            return JSON.parse(
                window.localStorage.getItem("agent.recentPlugins") || "[]",
            );
        } catch {
            return [];
        }
    });
    const menuRef = useRef(null);

    useEffect(() => {
        const handleOutside = (event) => {
            if (!menuRef.current?.contains(event.target)) {
                setAddMenuOpen(false);
                setMentionDismissed(true);
            }
        };
        const handleScroll = (event) => {
            if (
                addList.current?.contains(event.target) ||
                mentionList.current?.contains(event.target) ||
                event.target === textareaRef.current
            ) {
                return;
            }
            setAddMenuOpen(false);
            setMentionDismissed(true);
        };
        document.addEventListener("mousedown", handleOutside);
        window.addEventListener("scroll", handleScroll, true);
        return () => {
            document.removeEventListener("mousedown", handleOutside);
            window.removeEventListener("scroll", handleScroll, true);
        };
    }, [textareaRef]);

    useLayoutEffect(() => {
        const textarea = textareaRef.current;
        if (!textarea) return undefined;

        const measureLines = () => {
            textarea.style.height = "auto";
            const naturalHeight = textarea.scrollHeight;
            textarea.style.height = `${Math.min(
                Math.max(naturalHeight, 40),
                280,
            )}px`;

        };

        measureLines();
        const observer =
            typeof ResizeObserver !== "undefined"
                ? new ResizeObserver(measureLines)
                : null;
        if (textarea.parentElement) observer?.observe(textarea.parentElement);
        return () => {
            observer?.disconnect();
        };
    }, [input, textareaRef]);

    const addList = useRef(null);
    const mentionList = useRef(null);
    const [runtimeTools, setRuntimeTools] = useState([]);
    const wantsCatalog = mentionTriggered || addMenuOpen || /(?:^|\s)@/.test(input);
    useEffect(() => {
        if (!wantsCatalog) return undefined;
        let active = true;
        agentPluginService.listRuntimeTools().then((items) => {
            if (active && Array.isArray(items)) setRuntimeTools(items);
        }).catch(() => {
            if (active) setRuntimeTools([]);
        });
        return () => { active = false; };
    }, [wantsCatalog]);

    const orderedPlugins = useMemo(() => {
        const rank = new Map(recentPluginIds.map((id, index) => [id, index]));
        const tools = runtimeTools.map(item => ({
            id: "tool-" + item.name,
            key: item.name,
            name: item.name,
            description: item.name === "generate_3d_model"
                ? t("agentRuntime.modeling")
                : item.name === "create_storybook" ? t("storybook.create")
                : item.name === "edit_storybook" ? t("storybook.edit") : item.brief,
        }));
        return [...plugins, ...tools].sort(
            (a, b) => (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999),
        );
    }, [plugins, recentPluginIds, runtimeTools, t]);

    const activeMention = useMemo(
        () => extractActiveMentionQuery(input, caretPos ?? input.length),
        [caretPos, input],
    );

    const mentionTokens = useMemo(
        () => tokenizePluginMentions(input, orderedPlugins),
        [input, orderedPlugins],
    );
    const mentionedKeys = useMemo(
        () =>
            new Set(
                mentionTokens
                    .filter((token) => token.type === "mention")
                    .map((token) => String(token.pluginKey || "").toLowerCase()),
            ),
        [mentionTokens],
    );
    const hasInlineMention = mentionedKeys.size > 0;

    const mentionCandidates = useMemo(
        () =>
            activeMention
                ? filterMentionPlugins(orderedPlugins, activeMention.query)
                : mentionTriggered
                  ? orderedPlugins
                  : [],
        [activeMention, mentionTriggered, orderedPlugins],
    );

    useEffect(() => {
        mentionList.current?.children[mentionIndex]?.scrollIntoView?.({ block: "nearest" });
    }, [mentionIndex]);

    const mentionMenuOpen =
        (Boolean(activeMention) || mentionTriggered) &&
        !mentionDismissed &&
        orderedPlugins.length > 0;

    useLayoutEffect(() => {
        if (!addMenuOpen && !mentionMenuOpen) return;
        const anchor = menuRef.current;
        const fitMenus = () => {
            let top = 0;
            for (let parent = anchor.parentElement; parent; parent = parent.parentElement) {
                if (getComputedStyle(parent).overflowY.match(/hidden|clip|auto|scroll/)) {
                    top = Math.max(top, parent.getBoundingClientRect().top);
                }
            }
            for (const menu of [addList.current, mentionList.current]) {
                if (!menu) continue;
                const available = menu.getBoundingClientRect().bottom - top - 12;
                menu.style.maxHeight = "min(24rem, " + Math.max(0, available) + "px)";
            }
        };
        fitMenus();
        const observer = typeof ResizeObserver === "function" ? new ResizeObserver(fitMenus) : null;
        observer?.observe(anchor);
        window.addEventListener("resize", fitMenus);
        return () => {
            observer?.disconnect();
            window.removeEventListener("resize", fitMenus);
        };
    }, [addMenuOpen, mentionMenuOpen]);

    useEffect(() => {
        setMentionIndex(0);
    }, [activeMention?.query, mentionCandidates.length]);

    const recordRecentPlugin = (plugin) => {
        const next = [
            plugin.id,
            ...recentPluginIds.filter((id) => id !== plugin.id),
        ].slice(0, 6);
        setRecentPluginIds(next);
        try {
            window.localStorage.setItem(
                "agent.recentPlugins",
                JSON.stringify(next),
            );
        } catch {
            /* local preference is optional */
        }
    };

    const pickMentionPlugin = (plugin) => {
        const normalizedKey = String(
            plugin.pluginKey || plugin.key || "",
        ).toLowerCase();
        if (normalizedKey && mentionedKeys.has(normalizedKey)) {
            setAddMenuOpen(false);
            setMentionTriggered(false);
            setMentionDismissed(true);
            return;
        }
        recordRecentPlugin(plugin);
        const currentCaret =
            textareaRef.current?.selectionStart ?? caretPos ?? input.length;
        const { text: nextText, caret: nextCaret } = insertPluginMention(
            input,
            plugin,
            activeMention,
            currentCaret,
        );
        onInputChange(nextText);
        setAddMenuOpen(false);
        setMentionTriggered(false);
        setMentionDismissed(true);
        setCaretPos(nextCaret);
        requestAnimationFrame(() => {
            const el = textareaRef.current;
            if (!el) return;
            el.focus();
            try {
                el.setSelectionRange(nextCaret, nextCaret);
            } catch {
                /* ignore non-selectable environments */
            }
        });
    };

    const pluginIcon = (plugin) =>
        plugin.type === "mcp" ? (
            <Target className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : plugin.type === "skill" ? (
            <Blocks className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
            <PluginIcon
                pluginKey={plugin.pluginKey || plugin.key}
                className="h-4 w-4 shrink-0"
            />
        );

    return (
        <>
            {editing && (
                <PastedTextEditor key={editingId} attachment={editing} t={t}
                    onClose={() => setEditingId(null)}
                    onSave={text => {
                        if (textActions.editText(editingId, text)) setEditingId(null);
                    }}
                    onRestore={text => {
                        const position = Math.min(editing.paste.offset, input.length);
                        onInputChange(input.slice(0, position) + text + input.slice(position));
                        onRemoveAttachment(editingId);
                        setEditingId(null);
                    }}
                />
            )}
            <div
                data-multiline="true"
                className="agent-composer relative rounded-3xl bg-canvas p-3"
            >
                {references.length > 0 && <PresentationReferences references={references} onRemove={onRemoveReference} />}
                {visibleAttachments.length > 0 ? (
                    <div className="flex max-h-[30dvh] flex-wrap gap-2 overflow-y-auto px-2 pb-2 pt-1.5">
                        {visibleAttachments.some(item => item.contentType?.startsWith("image/")) &&
                            <div className="flex w-full flex-wrap gap-2">
                                {modes.map(({ key, label, prefix }) => {
                                    const current = modes.find(mode => input.startsWith(mode.prefix));
                                    return <button type="button" key={key} disabled={locked || isActive}
                                        aria-pressed={current?.key === key}
                                        className="rounded-full border border-border px-3 py-1 text-caption hover:bg-surface-muted aria-pressed:bg-ink aria-pressed:text-surface"
                                        onClick={() => {
                                            const rest = input.slice(current?.prefix.length ?? 0);
                                            onInputChange(current?.key === key ? rest : prefix + rest);
                                            textareaRef.current?.focus();
                                        }}>{label}</button>;
                                })}
                            </div>}
                        {visibleAttachments.map((attachment) => (
                            <AttachmentPreview
                                key={attachment.clientId || attachment.url}
                                attachment={attachment}
                                onRemove={onRemoveAttachment}
                                onRetry={onRetryAttachment}
                                onPreview={() => setEditingId(attachment.clientId)}
                                t={t}
                            />
                        ))}
                    </div>
                ) : null}

                <div
                    ref={menuRef}
                    className="agent-composer-layout relative flex min-h-0 flex-col gap-2"
                >
                    <div
                        className="relative min-h-12 w-full min-w-0"
                    >
                        {hasInlineMention ? (
                            <div
                                ref={mirrorRef}
                                aria-hidden="true"
                                data-testid="composer-mention-mirror"
                                className="agent-composer-textarea pointer-events-none absolute inset-0 overflow-hidden whitespace-pre-wrap break-words px-2 py-2 text-left text-body text-ink"
                            >
                                {mentionTokens.map((token, idx) =>
                                    token.type === "mention" ? (
                                        <span
                                            key={`${token.raw}-${idx}`}
                                            className="text-[#1a73e8] dark:text-[#60a5fa]"
                                        >
                                            <span className="relative inline-block">
                                                <span className="invisible">@</span>
                                                <PluginIcon
                                                    pluginKey={token.pluginKey}
                                                    className="pointer-events-none absolute left-1/2 top-1/2 h-[1em] w-[1em] -translate-x-1/2 -translate-y-1/2 text-ink"
                                                />
                                            </span>
                                            {token.label}
                                        </span>
                                    ) : (
                                        <span key={idx}>{token.value}</span>
                                    ),
                                )}
                                {input.endsWith("\n") ? " " : null}
                            </div>
                        ) : null}
                        <textarea
                            ref={textareaRef}
                            rows={1}
                            value={input}
                            onChange={(event) => {
                                setMentionTriggered(false);
                                setMentionDismissed(false);
                                setCaretPos(event.target.selectionStart);
                                onInputChange(event.target.value);
                            }}
                            onScroll={(event) => {
                                if (mirrorRef.current) {
                                    mirrorRef.current.scrollTop =
                                        event.currentTarget.scrollTop;
                                }
                            }}
                            onClick={(event) =>
                                setCaretPos(event.currentTarget.selectionStart)
                            }
                            onKeyUp={(event) =>
                                setCaretPos(event.currentTarget.selectionStart)
                            }
                            onPaste={(event) =>
                                pasteAttachments(event, {
                                    input,
                                    onInputChange,
                                    onFilesSelected,
                                    onLongPaste: isActive ? undefined : textActions?.attachText,
                                })
                            }
                            aria-label={t("workspace.agent.inputPlaceholder")}
                            placeholder={
                                canSteer
                                    ? t("blog.agentChat.steerPlaceholder")
                                    : isActive
                                    ? t(
                                          "blog.agentChat.inputLockedPlaceholder",
                                          "执行中，请稍候",
                                      )
                                    : t(
                                          "workspace.agent.inputPlaceholder",
                                          "告诉 Lyraora 你想做什么...",
                                      )
                            }
                            onKeyDown={(event) => {
                                if (
                                    event.nativeEvent?.isComposing ||
                                    event.isComposing ||
                                    event.keyCode === 229
                                )
                                    return;
                                if (mentionMenuOpen && mentionCandidates.length > 0) {
                                    if (event.key === "ArrowDown") {
                                        event.preventDefault();
                                        setMentionIndex(
                                            (idx) =>
                                                (idx + 1) %
                                                mentionCandidates.length,
                                        );
                                        return;
                                    }
                                    if (event.key === "ArrowUp") {
                                        event.preventDefault();
                                        setMentionIndex(
                                            (idx) =>
                                                (idx -
                                                    1 +
                                                    mentionCandidates.length) %
                                                mentionCandidates.length,
                                        );
                                        return;
                                    }
                                    if (
                                        event.key === "Enter" ||
                                        event.key === "Tab"
                                    ) {
                                        event.preventDefault();
                                        pickMentionPlugin(
                                            mentionCandidates[mentionIndex] ||
                                                mentionCandidates[0],
                                        );
                                        return;
                                    }
                                }
                                if (event.key === "@") {
                                    const before = event.currentTarget.value.slice(
                                        0,
                                        event.currentTarget.selectionStart,
                                    );
                                    if (
                                        orderedPlugins.length > 0 &&
                                        (!before || /\s$/.test(before))
                                    ) {
                                        setMentionDismissed(false);
                                        setMentionTriggered(true);
                                    }
                                }
                                if (event.key === "Escape") {
                                    setMentionTriggered(false);
                                    setMentionDismissed(true);
                                    return;
                                }
                                if (event.key === "Enter" && !event.shiftKey) {
                                    event.preventDefault();
                                    if (sendEnabled) onSubmit();
                                }
                            }}
                            className={`agent-composer-textarea relative z-[1] block w-full min-w-0 resize-none bg-transparent px-2 py-2 text-body outline-none placeholder:text-ink-faint disabled:opacity-60 ${
                                hasInlineMention
                                    ? "text-transparent caret-ink"
                                    : "text-ink"
                            } min-h-[40px] max-h-[280px] overflow-y-auto`}
                        />
                    </div>

                    <div
                        className="agent-composer-toolbar flex min-h-9 w-full items-center gap-1"
                    >
                        <button
                            type="button"
                            onClick={() => {
                                setAddMenuOpen((open) => !open);
                                setMentionDismissed(true);
                            }}
                            className="agent-composer-add grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-full text-ink-muted transition-colors duration-150 hover:bg-surface-hover hover:text-ink disabled:opacity-50 md:h-8 md:w-8"
                            title={t("blog.agentChat.addAttachment", "添加")}
                        >
                            <Plus className="h-4 w-4" />
                        </button>

                        {addMenuOpen ? (
                            <div ref={addList} className="absolute bottom-12 left-0 z-30 max-h-96 w-80 max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain rounded-menu bg-surface-elevated p-1.5 text-left shadow-float">
                                <div className="px-2 py-1 text-micro font-medium uppercase tracking-[0.1em] text-ink-faint">
                                    {t("workspace.agent.addSection", "添加")}
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        fileInputRef.current?.click();
                                        setAddMenuOpen(false);
                                    }}
                                    className="flex w-full items-center gap-2.5 rounded-menu-item px-2 py-2 text-left text-caption font-medium text-ink transition-colors duration-150 hover:bg-surface-hover"
                                >
                                    <span className="grid h-6 w-6 place-items-center rounded-md bg-surface-muted text-ink-secondary">
                                        <Plus
                                            className="h-3.5 w-3.5"
                                            aria-hidden="true"
                                        />
                                    </span>
                                    <span>
                                        {t(
                                            "workspace.agent.addFiles",
                                            "文件和文件夹",
                                        )}
                                    </span>
                                </button>
                                {onOpenContext ? (
                                    <button type="button" className="flex w-full items-center gap-2.5 rounded-menu-item px-2 py-2 text-caption font-medium text-ink hover:bg-surface-hover"
                                        onClick={() => { setAddMenuOpen(false); onOpenContext(); }}>
                                        <span className="grid h-6 w-6 place-items-center rounded-md bg-surface-muted text-ink-secondary">
                                            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                                        </span>
                                        {t("workspace.agent.context.title")}
                                    </button>
                                ) : null}
                                <div className="mt-1.5 pt-1">
                                    <div className="px-2 py-1 text-micro font-medium uppercase tracking-[0.1em] text-ink-faint">
                                        {t("agentRuntime.menu")}
                                    </div>
                                    {orderedPlugins.length ? (
                                        orderedPlugins.map((plugin) => (
                                            <button
                                                key={plugin.id}
                                                type="button"
                                                onClick={() =>
                                                    pickMentionPlugin(plugin)
                                                }
                                                className="flex w-full items-center gap-2.5 rounded-menu-item px-2 py-2 text-left text-caption text-ink transition-colors duration-150 hover:bg-surface-hover"
                                            >
                                                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-surface-muted text-ink-secondary">
                                                    {pluginIcon(plugin)}
                                                </span>
                                                <span className="min-w-0 flex-1 truncate">
                                                    <span className="block truncate font-medium">
                                                        {plugin.name}
                                                    </span>
                                                    {plugin.description ? (
                                                        <span className="block truncate text-micro font-normal text-ink-faint">
                                                            {plugin.description}
                                                        </span>
                                                    ) : null}
                                                </span>
                                                {recentPluginIds.includes(
                                                    plugin.id,
                                                ) ? (
                                                    <span className="rounded bg-brand-soft px-1.5 py-0.5 text-micro font-medium text-brand-fg">
                                                        {t(
                                                            "workspace.agent.recent",
                                                            "最近",
                                                        )}
                                                    </span>
                                                ) : null}
                                            </button>
                                        ))
                                    ) : (
                                        <div className="px-2 py-2 text-micro text-ink-muted">
                                            {t(
                                                "workspace.pluginsPage.empty",
                                                "暂无可用插件",
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        ) : null}

                        {mentionMenuOpen ? (
                            <div
                                ref={mentionList}
                                role="listbox"
                                className="absolute bottom-full left-0 right-0 z-30 mb-2 max-h-96 overflow-y-auto overscroll-contain rounded-2xl bg-surface-elevated p-1.5 text-left shadow-float"
                            >
                                {mentionCandidates.length ? (
                                    mentionCandidates.map((plugin, index) => {
                                        const alreadyMentioned =
                                            mentionedKeys.has(
                                                String(
                                                    plugin.pluginKey ||
                                                        plugin.key ||
                                                        "",
                                                ).toLowerCase(),
                                            );
                                        return (
                                            <button
                                                key={plugin.id}
                                                type="button"
                                                role="option"
                                                aria-selected={
                                                    index === mentionIndex
                                                }
                                                aria-disabled={alreadyMentioned}
                                                disabled={alreadyMentioned}
                                                onMouseEnter={() =>
                                                    setMentionIndex(index)
                                                }
                                                onClick={() =>
                                                    pickMentionPlugin(plugin)
                                                }
                                                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-body text-ink transition-colors duration-150 ${
                                                    alreadyMentioned
                                                        ? "cursor-not-allowed opacity-45"
                                                        : index === mentionIndex
                                                          ? "bg-surface-hover"
                                                          : "hover:bg-surface-hover"
                                                }`}
                                            >
                                                <span className="shrink-0 text-ink-secondary">
                                                    {pluginIcon(plugin)}
                                                </span>
                                                <span className="shrink-0 font-medium text-ink">
                                                    {plugin.name}
                                                </span>
                                                {plugin.description ? (
                                                    <span className="min-w-0 flex-1 truncate text-caption text-ink-muted">
                                                        {plugin.description}
                                                    </span>
                                                ) : null}
                                                {alreadyMentioned ? (
                                                    <Check
                                                        className="h-4 w-4 shrink-0 text-[#1a73e8] dark:text-[#60a5fa]"
                                                        aria-hidden="true"
                                                    />
                                                ) : null}
                                            </button>
                                        );
                                    })
                                ) : (
                                    <div className="px-3 py-2 text-caption text-ink-muted">
                                        {t(
                                            "workspace.pluginsPage.empty",
                                            "暂无可用插件",
                                        )}
                                    </div>
                                )}
                            </div>
                        ) : null}
                        <input
                            ref={fileInputRef}
                            type="file"
                            multiple
                            className="hidden"
                            accept={ACCEPTED_ATTACHMENT_TYPES}
                            onChange={(event) => {
                                onFilesSelected(
                                    Array.from(event.target.files || []),
                                );
                                event.target.value = "";
                            }}
                        />

                        {onChangeApprovalMode ? (
                            <ApprovalModeMenu
                                mode={approvalMode}
                                onChange={onChangeApprovalMode}
                                t={t}
                            />
                        ) : null}

                        <div className="ml-auto flex min-w-0 items-center gap-1.5">
                            {availableModels.length > 0 ? (
                                <ModelSelectMenu
                                    models={availableModels}
                                    value={selectedModel}
                                    onChange={onChangeModel}
                                    t={t}
                                />
                            ) : null}

                            <DictationButton textareaRef={textareaRef} onInputChange={onInputChange}
                                t={t} />
                            <button
                                type="button"
                                onClick={runAction}
                                disabled={!actionEnabled}
                                aria-busy={busy || undefined}
                                aria-label={actionLabel}
                                title={uploadingAttachments && !busy
                                    ? t("blog.agentChat.attachmentUploadingWait")
                                    : actionLabel}
                                className={`agent-composer-submit grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent text-canvas shadow-subtle transition-colors duration-150 hover:bg-accent-700 md:h-8 md:w-8 ${
                                    busy ? "disabled:cursor-wait disabled:opacity-85" : "disabled:opacity-35"
                                }`}
                            >
                                <ActionIcon
                                    className={busy ? "h-4 w-4 animate-spin"
                                        : pause ? "h-3 w-3 fill-current"
                                        : resume ? "ml-0.5 h-3.5 w-3.5 fill-current" : "h-4 w-4"}
                                    aria-hidden="true"
                                />
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {showQuickActions ? (
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                    {quickActions.map(({ key, icon: Icon, iconClassName }) => (
                        <button
                            key={key}
                            type="button"
                            disabled={locked}
                            onClick={() =>
                                onInputChange(
                                    t(`workspace.agent.actions.${key}`),
                                )
                            }
                            className="flex cursor-pointer items-center gap-2 rounded-full bg-surface-elevated px-3.5 py-2 text-caption font-medium text-ink-secondary shadow-subtle transition-all duration-150 hover:bg-surface-hover hover:text-ink disabled:opacity-50"
                        >
                            <span
                                className={`grid h-4 w-4 place-items-center ${iconClassName}`}
                            >
                                <Icon className="h-3.5 w-3.5" />
                            </span>
                            <span>{t(`workspace.agent.actions.${key}`)}</span>
                        </button>
                    ))}
                </div>
            ) : null}
        </>
    );
};

export default AgentComposer;
