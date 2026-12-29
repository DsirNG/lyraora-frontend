import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AlertCircle, BookOpen, Check, ChevronDown, ChevronRight } from "lucide-react";
import Button from "@shared/ui/primitives/Button";
import Modal from "@shared/ui/overlays/Modal";
import { resultCardModel, cardFieldValue } from "./resultCardModel";
import { getKnowledgeMaterial } from "@features/knowledge";
import { getBlogAgentTask } from "@features/blog";
import AgentMarkdown from "./AgentMarkdown";
import { useAgentImagePreview } from "./AgentImagePreview";
import { useProjectKnowledgeOpener } from "./projectKnowledgeTree";
import WebResearchResultCard from "./WebResearchResultCard";
import { isWebResearchTool } from "./webResearch";
import AudioToolResultCard from "./AudioToolResultCard";
import { isAudioTool } from "./audioTools";
import HotTopicsCard from "./HotTopicsCard";
import PresentationResultCard from "./PresentationResultCard";
import { presentationTools } from "./presentation";

const PROCESS_RESULT_TOOLS = new Set([
    "recall_memory",
    "remember",
    "delegate_subtask",
    "query_posts",
    "get_blog_post",
    "query_unsynced_posts",
    "query_plan_series",
    "query_plans",
    "query_email_reminders",
]);

const isProcessResult = (tool, family, rows) => {
    if (family === "projectDocument" || family === "knowledge") return true;
    if (PROCESS_RESULT_TOOLS.has(tool)) {
        return !rows.some((row) => row.actions.length > 0);
    }
    return family === "tool" || family === "memory" || family === "subtask";
};

const INTERNAL_DETAIL_KEYS = new Set([
    "hint",
    "guidance",
    "untrustedContent",
    "rawHeaders",
    "stack",
]);

const SENSITIVE_KEY_PATTERN =
    /token|secret|password|passwd|authorization|cookie|api[_-]?key|private[_-]?key|credential/i;

const sanitizeDetailString = (value) =>
    value
        .replace(
            /\b(gh[pousr]_[A-Za-z0-9_]{12,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{12,}|Bearer\s+[A-Za-z0-9._~+/=-]{8,})/gi,
            "[REDACTED]",
        )
        .replace(
            /((?:验证码|校验码|动态码|安全码|verification\s*code|security\s*code|passcode|one-time\s*code|otp(?:\s*code)?)\s*[:：是为]?\s*)[0-9]{4,8}\b/gi,
            "$1******",
        );

const sanitizeDetailPayload = (raw) => {
    if (typeof raw === "string") return sanitizeDetailString(raw);
    if (Array.isArray(raw)) return raw.map((item) => sanitizeDetailPayload(item));
    if (!raw || typeof raw !== "object") return raw;
    const clean = {};
    for (const [key, value] of Object.entries(raw)) {
        if (INTERNAL_DETAIL_KEYS.has(key)) continue;
        if (SENSITIVE_KEY_PATTERN.test(key)) {
            clean[key] = "[REDACTED]";
            continue;
        }
        clean[key] = sanitizeDetailPayload(value);
    }
    return clean;
};

const hasVisibleRowContent = (row, family) =>
    Boolean(
        family === "memory" ||
            row.title ||
            row.id ||
            row.description ||
            row.status ||
            row.fields.length ||
            row.topics.length ||
            row.actions.length,
    );

/** Business result cards share the same projection and action keys with the Mini Program. */
export default function AgentResultCard({
    tool,
    result,
    onPrompt,
    disabled = false,
}) {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const previewContext = useAgentImagePreview();
    const openProjectKnowledge = useProjectKnowledgeOpener();
    const [busy, setBusy] = useState(null);
    const [error, setError] = useState(false);
    const [detail, setDetail] = useState(null);
    const [open, setOpen] = useState(false);
    const lock = useRef(false);
    const card = resultCardModel(tool, result);
    const label = (key) => t(`agentCards.${key}`);
    if (presentationTools.has(tool)) {
        return <PresentationResultCard result={result} onOpen={previewContext?.openPresentation} />;
    }
    const isMediaQuery = tool === "query_media_assets";
    const displayTool = isMediaQuery ? t("blog.agentChat.mediaLibrary") : tool;
    const mediaTotal = isMediaQuery && !card.failed
        ? card.summary.find((item) => item.key === "total")?.value : undefined;
    if (mediaTotal === "0") {
        return (
            <p className="flex items-center gap-2 px-1.5 text-caption leading-5 text-ink-muted">
                <Check className="h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
                {t("blog.agentChat.noMediaMatches")}
            </p>
        );
    }
    if (isWebResearchTool(tool)) return <WebResearchResultCard tool={tool} result={result} />;
    if (isAudioTool(tool)) return <AudioToolResultCard tool={tool} result={result} />;
    if (tool === "query_hot_topics")
        return (
            <HotTopicsCard
                result={result}
                onPrompt={onPrompt}
                disabled={disabled}
            />
        );
    if (tool === "run_python") return null;
    if (
        ["image", "quiz", "files", "steps", "skill"].includes(card.family) &&
        !card.failed
    )
        return null;
    const isReadOnlyAction = (action) =>
        action.kind === "navigate" || action.kind === "external";
    const perform = async (action, row) => {
        if (lock.current || (disabled && !isReadOnlyAction(action))) return;
        if (action.kind === "external") {
            window.open(action.id, "_blank", "noopener,noreferrer");
            return;
        }
        if (
            action.kind === "navigate" &&
            !["openKnowledge", "openArticle"].includes(action.key)
        ) {
            if (action.key === "openPost") {
                if (previewContext?.openPost) {
                    previewContext.openPost({
                        id: action.id,
                        title: row?.title || "",
                        previewStyle:
                            row?.platform === "wechat_mp"
                                ? "wechat"
                                : undefined,
                    });
                } else {
                    navigate(`/app?view=publish&id=${action.id}`);
                }
            }
            if (action.key === "openPlan")
                navigate(`/app?view=plans&planId=${action.id}`);
            return;
        }
        lock.current = true;
        setBusy(`${action.key}:${action.id}`);
        setError(false);
        try {
            if (action.key === "openKnowledge")
                setDetail({
                    kind: "knowledge",
                    ...(await getKnowledgeMaterial(action.id)),
                });
            else if (action.key === "openArticle") {
                const response = await getBlogAgentTask(action.id);
                setDetail({
                    kind: "article",
                    title: response.task?.title || "",
                    content:
                        response.task?.content ||
                        response.versions?.[0]?.content ||
                        "",
                });
            } else if (
                !onPrompt ||
                (await onPrompt(
                    t(`agentCards.prompts.${action.key}`, { id: action.id }),
                )) === false
            )
                setError(true);
        } catch {
            setError(true);
        } finally {
            lock.current = false;
            setBusy(null);
        }
    };
    const renderActions = (row) =>
        row.actions.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-2">
                {row.actions.map((action) => (
                    <Button
                        key={action.key}
                        variant="outline"
                        size="sm"
                        disabled={
                            (!isReadOnlyAction(action) &&
                                disabled) ||
                            busy !== null ||
                            (action.kind === "prompt" &&
                                !onPrompt)
                        }
                        loading={
                            busy ===
                            `${action.key}:${action.id}`
                        }
                        onClick={() => perform(action, row)}
                    >
                        {label(`actions.${action.key}`)}
                    </Button>
                ))}
            </div>
        ) : null;
    const detailModal = (
        <Modal
            isOpen={detail !== null}
            onClose={() => setDetail(null)}
            title={card.family === "tool" && tool ? `${label(card.family)} · ${displayTool}` : label(card.family)}
            width={640}
        >
            {["knowledge", "article"].includes(detail?.kind) ? (
                <>
                    <div className="text-title">{detail.title}</div>
                    <AgentMarkdown content={detail.content || ""} />
                </>
            ) : (
                <pre className="whitespace-pre-wrap break-words text-caption text-ink-secondary">
                    {JSON.stringify(detail, null, 2)}
                </pre>
            )}
        </Modal>
    );
    const visibleRows = card.rows.filter((row) =>
        hasVisibleRowContent(row, card.family),
    );
    const isCompactFallback =
        visibleRows.length === 0 &&
        !card.notice &&
        !card.error &&
        !card.empty &&
        card.summary.length === 0;
    const statusText = label(
        card.statusLabel ||
            (card.failed
                ? "failed"
                : card.partial
                  ? "partial"
                  : "completed"),
    );

    const imageFailure = card.family === "image" && card.failed;
    const rawDocPayload =
        result?.result?.data || result?.result || result?.data || result || {};
    const projectDocPath =
        card.family === "projectDocument" && typeof rawDocPayload?.path === "string"
            ? rawDocPayload.path.trim()
            : "";
    const projectDocVersion =
        card.family === "projectDocument" && Number.isInteger(Number(rawDocPayload?.version)) && Number(rawDocPayload?.version) > 0
            ? Number(rawDocPayload.version)
            : null;
    const canOpenProjectKnowledge = Boolean(
        card.family === "projectDocument" &&
            !card.failed &&
            projectDocPath &&
            openProjectKnowledge,
    );
    if (imageFailure || isProcessResult(tool, card.family, visibleRows)) {
        const Chevron = open ? ChevronDown : ChevronRight;
        const StatusIcon = card.failed ? AlertCircle : Check;
        const firstRowHint = sanitizeDetailString(
            String(visibleRows[0]?.title || visibleRows[0]?.description || ""),
        );
        return (
            <section className="w-full min-w-0 text-caption leading-5 text-ink-muted">
                <div className="flex min-w-0 items-center gap-1">
                    <button
                        type="button"
                        onClick={() => setOpen((current) => !current)}
                        aria-expanded={open}
                        className="group flex min-h-8 min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-surface-muted/50 hover:text-ink-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                    >
                        <StatusIcon
                            className={`h-3.5 w-3.5 shrink-0 ${card.failed ? "text-danger" : "text-success"}`}
                            aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1 truncate">
                            <span className="text-ink-secondary">
                                {isMediaQuery
                                    ? mediaTotal && /^\d+$/.test(mediaTotal)
                                        ? t("blog.agentChat.mediaMatches", { count: Number(mediaTotal) })
                                        : displayTool
                                    : label(card.family)}
                            </span>
                            {card.family === "tool" && tool && !isMediaQuery ? (
                                <span className="ml-1.5 text-ink-faint">{displayTool}</span>
                            ) : null}
                            {imageFailure ? null : card.error ? (
                                <span className="ml-1 text-danger">
                                    · {card.error}
                                </span>
                            ) : firstRowHint ? (
                                <span className="ml-1.5 text-ink-muted">
                                    {firstRowHint}
                                </span>
                            ) : null}
                        </span>
                        <span
                            className={`shrink-0 text-micro ${card.failed ? "text-danger" : "text-ink-faint"}`}
                        >
                            {card.family === "projectDocument" && !card.failed && visibleRows[0]?.status
                                ? label(`statuses.${visibleRows[0].status}`)
                                : statusText}
                        </span>
                        <Chevron
                            className="h-3.5 w-3.5 shrink-0 text-ink-faint transition-colors group-hover:text-ink-secondary"
                            aria-hidden="true"
                        />
                        <span className="sr-only">
                            {open
                                ? t("blog.agentChat.traceHide")
                                : t("blog.agentChat.traceShow")}
                        </span>
                    </button>
                    {canOpenProjectKnowledge ? (
                        <button
                            type="button"
                            onClick={() =>
                                openProjectKnowledge({
                                    path: projectDocPath,
                                    version: projectDocVersion,
                                })
                            }
                            className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-micro font-medium text-accent transition-colors hover:bg-surface-hover"
                        >
                            <BookOpen size={12} />
                            <span>{t("workspace.projects.kb.open")}</span>
                        </button>
                    ) : null}
                </div>
                {open ? (
                    <div
                        className={`ml-2 mt-1 border-l py-1 pl-4 ${
                            card.failed ? "border-danger/40" : "border-border"
                        }`}
                    >
                        {card.notice ? (
                            <div className="text-caption text-ink-muted">
                                {label(card.notice)}
                            </div>
                        ) : null}
                        {card.error ? (
                            <div
                                role="alert"
                                className="break-words text-caption text-danger"
                            >
                                {card.error}
                            </div>
                        ) : null}
                        {card.empty ? (
                            <div className="text-caption text-ink-muted">
                                {label("empty")}
                            </div>
                        ) : null}
                        {card.summary.length > 0 ? (
                            <div className="flex flex-wrap gap-x-3 gap-y-1 text-caption text-ink-muted">
                                {card.summary.map((field) => (
                                    <span key={field.key}>
                                        {label(`fields.${field.key}`)}:{" "}
                                        {cardFieldValue(field, t)}
                                    </span>
                                ))}
                            </div>
                        ) : null}
                        {visibleRows.length > 0 ? (
                            <div className="mt-1.5 max-h-80 space-y-2 overflow-y-auto">
                                {visibleRows.map((row, index) => (
                                    <div
                                        key={`${row.id}:${index}`}
                                        className="min-w-0 border-t border-border/60 pt-2 first:border-t-0 first:pt-0"
                                    >
                                        {card.family === "subtask" &&
                                        visibleRows.length === 1 &&
                                        !row.status ? null : (
                                            <div className="flex flex-wrap items-start justify-between gap-2">
                                                <span className="min-w-0 break-words font-medium text-ink-secondary">
                                                    {card.family === "memory"
                                                        ? label("memory")
                                                        : row.title
                                                          ? sanitizeDetailString(
                                                                String(row.title),
                                                            )
                                                          : row.id
                                                            ? `#${row.id}`
                                                            : label(card.family)}
                                                </span>
                                                {row.status ? (
                                                    <span className="text-micro text-ink-faint">
                                                        {t(
                                                            `agentCards.statuses.${row.status}`,
                                                            {
                                                                defaultValue:
                                                                    row.status,
                                                            },
                                                        )}
                                                    </span>
                                                ) : null}
                                            </div>
                                        )}
                                        {row.description ? (
                                            <div className="mt-0.5 whitespace-pre-wrap break-words text-caption text-ink-secondary">
                                                {sanitizeDetailString(
                                                    String(row.description),
                                                )}
                                            </div>
                                        ) : null}
                                        {row.fields
                                            .filter(
                                                (field) =>
                                                    card.family !== "memory" ||
                                                    field.key !== "action",
                                            )
                                            .map((field) => (
                                                <div
                                                    key={field.key}
                                                    className="mt-0.5 break-words text-micro text-ink-muted"
                                                >
                                                    {label(
                                                        `fields.${field.key}`,
                                                    )}
                                                    :{" "}
                                                    {cardFieldValue(field, t)}
                                                </div>
                                            ))}
                                        {renderActions(row)}
                                        {canOpenProjectKnowledge ? (
                                            <div className="mt-2">
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() =>
                                                        openProjectKnowledge({
                                                            path: projectDocPath,
                                                            version: projectDocVersion,
                                                        })
                                                    }
                                                >
                                                    <BookOpen size={13} />
                                                    <span>
                                                        {t("workspace.projects.kb.openFromCard")}
                                                    </span>
                                                </Button>
                                            </div>
                                        ) : null}
                                    </div>
                                ))}
                            </div>
                        ) : null}
                        {error ? <div role="alert">{label("decisionFailed")}</div> : null}
                        {visibleRows.length === 0 && !["knowledge", "projectDocument"].includes(card.family) ? (
                            <pre className="mt-1.5 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-control bg-surface-muted/60 p-2.5 font-mono text-micro text-ink-secondary">
                                {JSON.stringify(
                                    sanitizeDetailPayload(result),
                                    null,
                                    2,
                                )}
                            </pre>
                        ) : null}
                    </div>
                ) : null}
                {detailModal}
            </section>
        );
    }

    return (
        <section
            className={`min-w-0 rounded-card border border-border bg-canvas text-body text-ink ${
                isCompactFallback ? "w-full max-w-xl px-3.5 py-2.5" : "p-4"
            }`}
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                    <span className={isCompactFallback ? "font-semibold" : "text-title"}>
                        {label(card.family)}
                    </span>
                    {card.family === "tool" && tool ? (
                        <span className="max-w-[14rem] truncate rounded bg-surface-muted px-1.5 py-0.5 text-micro font-medium text-ink-secondary">
                            {displayTool}
                        </span>
                    ) : null}
                </div>
                <div className="flex items-center gap-2">
                    <span
                        className={`text-caption ${card.failed ? "text-danger" : "text-ink-muted"}`}
                    >
                        {statusText}
                    </span>
                    {isCompactFallback ? (
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setDetail(sanitizeDetailPayload(result))}
                        >
                            {label("details")}
                        </Button>
                    ) : null}
                </div>
            </div>
            {card.notice ? (
                <div className="mt-2 text-caption text-ink-muted">{label(card.notice)}</div>
            ) : null}
            {card.error ? (
                <div role="alert" className="mt-2 break-words text-danger">
                    {card.error}
                </div>
            ) : null}
            {card.empty ? (
                <div className="mt-2 text-ink-muted">{label("empty")}</div>
            ) : null}
            {card.summary.map((field) => (
                <span
                    key={field.key}
                    className="mr-3 text-caption text-ink-muted"
                >
                    {label(`fields.${field.key}`)}: {cardFieldValue(field, t)}
                </span>
            ))}
            {visibleRows.length > 0 ? (
                <div className="max-h-96 overflow-y-auto">
                    {visibleRows.map((row, index) => (
                        <div
                            key={`${row.id}:${index}`}
                            className="mt-3 min-w-0 border-t border-border pt-3"
                        >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                                <span className="flex min-w-0 flex-wrap items-center gap-1.5 break-words font-semibold">
                                    <span>
                                        {card.family === "memory"
                                            ? label("memory")
                                            : row.title ||
                                              (row.id
                                                  ? `#${row.id}`
                                                  : label(card.family))}
                                    </span>
                                    {card.family === "posts" &&
                                    row.title &&
                                    row.id ? (
                                        <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-micro font-normal text-ink-muted">
                                            #{row.id}
                                        </span>
                                    ) : null}
                                </span>
                                {row.status ? (
                                    <span className="text-caption text-ink-muted">
                                        {t(`agentCards.statuses.${row.status}`, {
                                            defaultValue: row.status,
                                        })}
                                    </span>
                                ) : null}
                            </div>
                            {row.description ? (
                                <div className="mt-1 whitespace-pre-wrap break-words text-ink-secondary">
                                    {row.description}
                                </div>
                            ) : null}
                            {row.fields
                                .filter(
                                    (field) =>
                                        card.family !== "memory" ||
                                        field.key !== "action",
                                )
                                .map((field) => (
                                    <div
                                        key={field.key}
                                        className="mt-1 break-words text-caption text-ink-muted"
                                    >
                                        {label(`fields.${field.key}`)}:{" "}
                                        {cardFieldValue(field, t)}
                                    </div>
                                ))}
                            {row.topics.length ? (
                                <ol className="mt-2 list-inside list-decimal space-y-1 break-words">
                                    {row.topics.map((topic, i) => (
                                        <li key={i}>{topic}</li>
                                    ))}
                                </ol>
                            ) : null}
                            {renderActions(row)}
                        </div>
                    ))}
                </div>
            ) : null}
            {error ? (
                <div role="alert" className="mt-2 text-danger">
                    {label("decisionFailed")}
                </div>
            ) : null}
            {!isCompactFallback ? (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-caption text-ink-muted">
                    <span />
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDetail(sanitizeDetailPayload(result))}
                    >
                        {label("details")}
                    </Button>
                </div>
            ) : null}
            {detailModal}
        </section>
    );
}
