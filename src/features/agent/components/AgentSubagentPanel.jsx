import { useEffect, useRef, useState } from "react";
import {
    ArrowLeft,
    ChevronDown,
    ChevronRight,
    Plus,
    Terminal,
    Users,
    X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import AgentMarkdown from "./AgentMarkdown";
import { SubagentNodeIcon } from "./AgentSubagentGroup";
import {
    formatSubagentDuration,
    formatSubagentEffortLabel,
    formatSubagentModelLabel,
    groupPanelEntries,
} from "./subagentModel";

function formatToolArgsInline(args) {
    if (!args || typeof args !== "object") return "";
    const parts = [];
    for (const [key, value] of Object.entries(args)) {
        if (value == null || value === "") continue;
        const formatted =
            typeof value === "string" ? value : JSON.stringify(value);
        parts.push(`${key}=${formatted}`);
    }
    return parts.join(" · ");
}

function SubagentToolRow({ entry, t }) {
    const [showDetail, setShowDetail] = useState(entry.status === "error");
    const argsText = formatToolArgsInline(entry.args);
    const duration = formatSubagentDuration(entry.durationMs);
    const hasDetails = Boolean(entry.summary || entry.preview || argsText);

    return (
        <div className="min-w-0 py-0.5 text-caption">
            <button
                type="button"
                onClick={() => hasDetails && setShowDetail((prev) => !prev)}
                disabled={!hasDetails}
                className="flex w-full min-w-0 items-center gap-2 text-left text-ink-secondary transition-colors hover:text-ink disabled:cursor-default"
            >
                <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                        entry.status === "running"
                            ? "animate-pulse bg-sky-400"
                            : entry.status === "error"
                              ? "bg-rose-400"
                              : "bg-emerald-400/80"
                    }`}
                />
                <span className="truncate font-mono text-[12px] text-ink">
                    {entry.tool}
                </span>
                {argsText ? (
                    <span className="min-w-0 flex-1 truncate text-ink-muted">
                        {argsText}
                    </span>
                ) : (
                    <span className="flex-1" />
                )}
                {duration ? (
                    <span className="shrink-0 text-[11px] tabular-nums text-ink-muted">
                        {duration}
                    </span>
                ) : null}
                {hasDetails ? (
                    showDetail ? (
                        <ChevronDown className="h-3 w-3 shrink-0 text-ink-muted" />
                    ) : (
                        <ChevronRight className="h-3 w-3 shrink-0 text-ink-muted" />
                    )
                ) : null}
            </button>

            {showDetail && hasDetails ? (
                <div className="mt-1 space-y-1 pl-3.5 text-[12px] leading-5 text-ink-muted">
                    {argsText ? (
                        <div className="break-all font-mono text-ink-secondary/90">
                            {t("blog.agentChat.traceArgs")}: {argsText}
                        </div>
                    ) : null}
                    {entry.summary ? (
                        <div className="whitespace-pre-wrap break-words text-ink-secondary">
                            {entry.summary}
                        </div>
                    ) : null}
                    {entry.preview && entry.preview !== entry.summary ? (
                        <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-4 text-ink-muted/90">
                            {entry.preview}
                        </pre>
                    ) : null}
                </div>
            ) : null}
        </div>
    );
}

function SubagentToolGroup({ group, t }) {
    const tools = Array.isArray(group?.tools) ? group.tools : [];
    const hasRunning = tools.some((tool) => tool.status === "running");
    const hasError = tools.some((tool) => tool.status === "error");
    const [expanded, setExpanded] = useState(() => hasRunning || hasError);

    useEffect(() => {
        if (hasRunning || hasError) {
            setExpanded(true);
        }
    }, [hasRunning, hasError]);

    if (tools.length === 0) return null;

    const label = hasRunning
        ? t("blog.agentChat.subagent.toolsRunning", { count: tools.length })
        : tools.length === 1
          ? t("blog.agentChat.subagent.toolsRanOne")
          : t("blog.agentChat.subagent.toolsRan", { count: tools.length });

    return (
        <div className="my-2 min-w-0" data-testid="subagent-tool-group">
            <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                aria-expanded={expanded}
                className="group inline-flex max-w-full items-center gap-1.5 py-0.5 text-caption text-ink-muted transition-colors hover:text-ink"
            >
                <Terminal
                    className={`h-3.5 w-3.5 shrink-0 ${
                        hasRunning ? "animate-pulse text-sky-400" : "text-ink-muted"
                    }`}
                />
                <span className="truncate">{label}</span>
                {expanded ? (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-ink-muted/80 group-hover:text-ink-secondary" />
                ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-ink-muted/80 group-hover:text-ink-secondary" />
                )}
            </button>

            {expanded ? (
                <div className="mt-1.5 space-y-1 border-l border-border/50 pl-3">
                    {tools.map((tool) => (
                        <SubagentToolRow key={tool.id} entry={tool} t={t} />
                    ))}
                </div>
            ) : null}
        </div>
    );
}

function OverviewStatusLabel({ item, t }) {
    if (item.status === "running") {
        return (
            <span className="text-sky-400">
                {t("blog.agentChat.subagent.starting")}
            </span>
        );
    }
    const labelByStatus = {
        done: t("blog.agentChat.subagent.completed"),
        partial: t("blog.agentChat.subagent.partial"),
        error: t("blog.agentChat.subagent.failed"),
        cancelled: t("blog.agentChat.subagent.cancelled"),
        interrupted: t("blog.agentChat.subagent.interrupted"),
    };
    const duration = formatSubagentDuration(item.durationMs);
    return (
        <span>
            {labelByStatus[item.status] || t("blog.agentChat.subagent.completed")}
            {duration ? ` · ${duration}` : ""}
        </span>
    );
}

/**
 * Codex-style right split inspector pane for viewing a selected subagent's live
 * or historical transcript, tool calls, model/reasoning badge, and sibling switcher.
 */
export default function AgentSubagentPanel({
    subagents = [],
    activeSubagentId = null,
    viewMode = "detail",
    availableModels = [],
    fallbackModel = "",
    fallbackReasoning = "",
    onSelectSubagent,
    onShowOverview,
    onClose,
}) {
    const { t } = useTranslation();
    const scrollRef = useRef(null);
    const [showBrief, setShowBrief] = useState(false);

    const activeItem =
        subagents.find((item) => item.id === activeSubagentId) ||
        (viewMode === "detail" ? subagents[subagents.length - 1] || null : null);
    const showingOverview = viewMode === "overview" || !activeItem;

    useEffect(() => {
        setShowBrief(false);
    }, [activeItem?.id]);

    useEffect(() => {
        if (showingOverview || activeItem?.status !== "running") return;
        const container = scrollRef.current;
        if (!container) return;
        const nearBottom =
            container.scrollHeight -
                container.scrollTop -
                container.clientHeight <
            96;
        if (nearBottom) {
            container.scrollTop = container.scrollHeight;
        }
    }, [
        showingOverview,
        activeItem?.status,
        activeItem?.entries?.length,
        activeItem?.findings,
    ]);

    const displayModel = formatSubagentModelLabel(
        activeItem?.model || fallbackModel,
        availableModels,
    );
    const displayEffort = formatSubagentEffortLabel(
        activeItem?.reasoning || fallbackReasoning,
        t,
    );
    const modelMeta = [displayModel, displayEffort].filter(Boolean).join(" · ");

    const blocks = activeItem ? groupPanelEntries(activeItem.entries) : [];

    return (
        <div
            className="flex h-full min-h-0 flex-col bg-canvas text-ink"
            data-testid="agent-subagent-panel"
        >
            {/* Top tab strip matching Codex split pane chrome */}
            <div className="flex h-11 shrink-0 items-center justify-between border-b border-border/60 px-3">
                <div className="flex min-w-0 items-center gap-1.5">
                    <div className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.06] px-2.5 py-1 text-caption font-medium text-ink">
                        <Users className="h-3.5 w-3.5 shrink-0 text-ink-secondary" />
                        <span>{t("blog.agentChat.subagent.panelTab")}</span>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label={t("blog.agentChat.subagent.closePanel")}
                            className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded text-ink-muted transition-colors hover:bg-white/10 hover:text-ink"
                        >
                            <X className="h-3 w-3" />
                        </button>
                    </div>
                    <button
                        type="button"
                        onClick={() => onShowOverview?.()}
                        aria-label={t("blog.agentChat.subagent.switchAgent")}
                        title={t("blog.agentChat.subagent.overviewTitle")}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-white/[0.06] hover:text-ink"
                    >
                        <Plus className="h-4 w-4" />
                    </button>
                </div>
            </div>

            {/* Subagent identity header */}
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border/40 px-4 py-2.5">
                {showingOverview ? (
                    <div className="flex min-w-0 items-center gap-2">
                        <Users className="h-4 w-4 shrink-0 text-ink-secondary" />
                        <span className="truncate text-body font-medium text-ink">
                            {t("blog.agentChat.subagent.overviewTitle")}
                        </span>
                    </div>
                ) : (
                    <>
                        <div className="flex min-w-0 items-center gap-2">
                            <button
                                type="button"
                                onClick={() => onShowOverview?.()}
                                aria-label={t(
                                    "blog.agentChat.subagent.backToList",
                                )}
                                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-white/[0.06] hover:text-ink"
                            >
                                <ArrowLeft className="h-4 w-4" />
                            </button>
                            <SubagentNodeIcon
                                className={`h-4 w-4 ${activeItem.tone?.iconClass || "text-sky-400"}`}
                                active={activeItem.status === "running"}
                            />
                            <h2 className="truncate text-body font-semibold text-ink">
                                {activeItem.name}
                            </h2>
                        </div>
                        {modelMeta ? (
                            <span
                                className="shrink-0 text-caption text-ink-muted"
                                data-testid="subagent-model-meta"
                            >
                                {modelMeta}
                            </span>
                        ) : null}
                    </>
                )}
            </div>

            {/* Body */}
            <div
                ref={scrollRef}
                className="flex-1 min-h-0 overflow-y-auto px-5 py-4"
            >
                {showingOverview ? (
                    subagents.length === 0 ? (
                        <p className="py-8 text-center text-caption text-ink-muted">
                            {t("blog.agentChat.subagent.overviewEmpty")}
                        </p>
                    ) : (
                        <div className="space-y-1">
                            <p className="mb-3 text-caption text-ink-muted">
                                {t("blog.agentChat.subagent.overviewHint")}
                            </p>
                            {subagents.map((item) => (
                                <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => onSelectSubagent?.(item)}
                                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                                        item.id === activeSubagentId
                                            ? "bg-white/[0.07]"
                                            : "hover:bg-white/[0.04]"
                                    }`}
                                >
                                    <div className="flex min-w-0 items-center gap-2.5">
                                        <SubagentNodeIcon
                                            className={`h-3.5 w-3.5 ${item.tone?.iconClass || "text-sky-400"}`}
                                            active={item.status === "running"}
                                        />
                                        <div className="min-w-0">
                                            <div className="truncate text-body font-medium text-ink">
                                                {item.name}
                                            </div>
                                            {item.objective &&
                                            item.objective !== item.name ? (
                                                <div className="truncate text-caption text-ink-muted">
                                                    {item.objective}
                                                </div>
                                            ) : null}
                                        </div>
                                    </div>
                                    <div className="shrink-0 text-right text-caption text-ink-muted">
                                        <OverviewStatusLabel item={item} t={t} />
                                    </div>
                                </button>
                            ))}
                        </div>
                    )
                ) : (
                    <div className="space-y-3">
                        {activeItem.objective &&
                        activeItem.objective !== activeItem.name ? (
                            <p className="text-caption leading-5 text-ink-muted">
                                {activeItem.objective}
                            </p>
                        ) : null}

                        {activeItem.brief ? (
                            <div>
                                <button
                                    type="button"
                                    onClick={() =>
                                        setShowBrief((prev) => !prev)
                                    }
                                    className="inline-flex items-center gap-1 text-caption text-ink-muted transition-colors hover:text-ink-secondary"
                                >
                                    {showBrief ? (
                                        <ChevronDown className="h-3.5 w-3.5" />
                                    ) : (
                                        <ChevronRight className="h-3.5 w-3.5" />
                                    )}
                                    <span>
                                        {t("blog.agentChat.subagent.briefLabel")}
                                    </span>
                                </button>
                                {showBrief ? (
                                    <p className="mt-1.5 border-l border-border/50 pl-3 text-caption leading-5 text-ink-secondary whitespace-pre-wrap">
                                        {activeItem.brief}
                                    </p>
                                ) : null}
                            </div>
                        ) : null}

                        {blocks.length > 0 ? (
                            <div className="space-y-3">
                                {blocks.map((block) =>
                                    block.kind === "tool_group" ? (
                                        <SubagentToolGroup
                                            key={block.id}
                                            group={block}
                                            t={t}
                                        />
                                    ) : (
                                        <AgentMarkdown
                                            key={block.id}
                                            content={block.text}
                                            isStreaming={Boolean(
                                                block.streaming,
                                            )}
                                        />
                                    ),
                                )}
                            </div>
                        ) : (
                            <p className="text-caption text-ink-muted">
                                {activeItem.status === "running"
                                    ? t("blog.agentChat.subagent.waitingStart")
                                    : t("blog.agentChat.subagent.noDetails")}
                            </p>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
