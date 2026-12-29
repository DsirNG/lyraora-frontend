import { useEffect, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
    formatSubagentDuration,
    formatSubagentNames,
    normalizeSubagentRecord,
    subagentToneFor,
} from "./subagentModel";

export function SubagentNodeIcon({ className = "h-3.5 w-3.5", active = false }) {
    return (
        <svg
            viewBox="0 0 16 16"
            fill="currentColor"
            className={`${className} shrink-0 ${active ? "animate-pulse" : ""}`}
            aria-hidden="true"
        >
            <circle cx="8" cy="3.1" r="1.45" />
            <circle cx="3.5" cy="8" r="1.35" />
            <circle cx="12.5" cy="8" r="1.35" />
            <circle cx="8" cy="12.9" r="1.45" />
            <circle cx="8" cy="8" r="1.15" opacity="0.65" />
        </svg>
    );
}

function SubagentGroupClusterIcon({ items = [] }) {
    const tones = (items.length > 0 ? items : [null, null, null])
        .slice(0, 3)
        .map((item, idx) => item?.tone || subagentToneFor(item?.id, idx));
    const isActive = items.some((item) => item?.status === "running");

    return (
        <span
            className={`inline-flex h-4 w-4 shrink-0 items-center justify-center ${
                isActive ? "animate-pulse" : ""
            }`}
            aria-hidden="true"
        >
            <span className="relative h-3.5 w-3.5">
                <span
                    className={`absolute left-1/2 top-0 h-1.5 w-1.5 -translate-x-1/2 rounded-full ${tones[0]?.dotClass || "bg-sky-400"}`}
                />
                <span
                    className={`absolute bottom-0.5 left-0 h-1.5 w-1.5 rounded-full ${tones[1]?.dotClass || tones[0]?.dotClass || "bg-violet-400"}`}
                />
                <span
                    className={`absolute bottom-0.5 right-0 h-1.5 w-1.5 rounded-full ${tones[2]?.dotClass || tones[1]?.dotClass || "bg-rose-400"}`}
                />
            </span>
        </span>
    );
}

function rowStatusText(item, t) {
    if (item.status === "running") {
        if (item.step > 1 && item.maxSteps > 0) {
            return `${t("blog.agentChat.subagent.starting")} · ${t("blog.agentChat.subagent.runningStep", { step: item.step, max: item.maxSteps })}`;
        }
        return t("blog.agentChat.subagent.starting");
    }
    const statusMap = {
        done: t("blog.agentChat.subagent.completed"),
        partial: t("blog.agentChat.subagent.partial"),
        error: t("blog.agentChat.subagent.failed"),
        cancelled: t("blog.agentChat.subagent.cancelled"),
        interrupted: t("blog.agentChat.subagent.interrupted"),
    };
    const base = statusMap[item.status] || t("blog.agentChat.subagent.completed");
    const duration = formatSubagentDuration(item.durationMs);
    return duration ? `${base} · ${duration}` : base;
}

function groupHeaderText(items, t) {
    const names = formatSubagentNames(items, t);
    const anyRunning = items.some((item) => item.status === "running");
    if (anyRunning) {
        return t("blog.agentChat.subagent.workingHeader", { names });
    }
    const allDone = items.every((item) => item.status === "done");
    if (allDone) {
        return t("blog.agentChat.subagent.doneHeader", { names });
    }
    return t("blog.agentChat.subagent.partialHeader", { names });
}

/**
 * Codex-style compact borderless subagent execution group rendered inline in the conversation timeline.
 */
export default function AgentSubagentGroup({
    items = [],
    activeSubagentId = null,
    onSelectSubagent,
    fallbackModel = "",
    fallbackReasoning = "",
    defaultExpanded = true,
}) {
    const { t } = useTranslation();
    const normalized = items
        .map((item, idx) =>
            normalizeSubagentRecord(item, idx, {
                fallbackModel,
                fallbackReasoning,
                t,
            }),
        )
        .filter(Boolean);

    const hasRunning = normalized.some((item) => item.status === "running");
    const [expanded, setExpanded] = useState(
        () => defaultExpanded || hasRunning,
    );

    useEffect(() => {
        if (hasRunning) {
            setExpanded(true);
        }
    }, [hasRunning]);

    if (normalized.length === 0) return null;

    const headerLabel = groupHeaderText(normalized, t);

    return (
        <div
            className="my-2 min-w-0 select-text"
            data-testid="agent-subagent-group"
        >
            <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                aria-expanded={expanded}
                aria-label={
                    expanded
                        ? t("blog.agentChat.subagent.hideGroup")
                        : t("blog.agentChat.subagent.showGroup")
                }
                className="group inline-flex max-w-full items-center gap-2 rounded-md py-1 text-left text-body transition-colors hover:text-ink"
            >
                <SubagentGroupClusterIcon items={normalized} />
                <span
                    className={`truncate font-medium ${
                        hasRunning ? "text-ink" : "text-ink-secondary"
                    }`}
                >
                    {headerLabel}
                </span>
                {expanded ? (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-ink-muted transition-transform group-hover:text-ink-secondary" />
                ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-ink-muted transition-transform group-hover:text-ink-secondary" />
                )}
            </button>

            {expanded ? (
                <div className="mt-1 space-y-0.5 pl-4">
                    {normalized.map((item) => {
                        const selected = Boolean(
                            activeSubagentId && activeSubagentId === item.id,
                        );
                        return (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => onSelectSubagent?.(item)}
                                title={t("blog.agentChat.subagent.openPanel")}
                                className={`group flex w-full max-w-full items-center gap-2 rounded-md px-2 py-1 text-left text-body transition-colors ${
                                    selected
                                        ? "bg-white/[0.07] text-ink"
                                        : "text-ink-secondary hover:bg-white/[0.04] hover:text-ink"
                                }`}
                                data-subagent-id={item.id}
                            >
                                <SubagentNodeIcon
                                    className={`h-3.5 w-3.5 ${item.tone?.iconClass || "text-sky-400"}`}
                                    active={item.status === "running"}
                                />
                                <span className="truncate font-medium text-ink">
                                    {item.name}
                                </span>
                                <span className="shrink-0 text-caption text-ink-muted">
                                    {rowStatusText(item, t)}
                                </span>
                            </button>
                        );
                    })}
                </div>
            ) : null}
        </div>
    );
}
