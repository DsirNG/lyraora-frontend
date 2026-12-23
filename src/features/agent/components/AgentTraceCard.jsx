import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
    AlertCircle,
    Ban,
    Check,
    ChevronDown,
    ChevronRight,
    Loader2,
    Minimize2,
    ShieldAlert,
} from "lucide-react";
import AgentActivityDuration from "./AgentActivityDuration";
import { formatTracePayload } from "./agentTrace";
import { CARD_TOOLS } from "./resultCardModel";
import { isWebResearchTool } from "./webResearch";
import { presentationTools } from "./presentation";
import { presentationSupportTools } from "./presentationTimeline";

const STATUS_META = {
    running: {
        Icon: Loader2,
        tone: "text-ink-faint",
        spin: true,
        label: "toolRunning",
    },
    done: { Icon: Check, tone: "text-success", label: "toolSucceeded" },
    error: { Icon: AlertCircle, tone: "text-danger", label: "toolFailed" },
    cancelled: { Icon: Ban, tone: "text-ink-faint", label: "toolCancelled" },
    interrupted: {
        Icon: AlertCircle,
        tone: "text-warning",
        label: "toolInterrupted",
    },
};

const DetailSection = ({ title, body }) =>
    body ? (
        <div className="mt-2 first:mt-1.5">
            <div className="font-semibold text-ink-secondary">{title}</div>
            <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-surface-muted px-2 py-1.5 text-micro leading-4 text-ink-muted">
                {body}
            </pre>
        </div>
    ) : null;

const CollapsibleCard = ({
    HeaderIcon,
    headerTone,
    summary,
    badge,
    children,
    tone = "",
}) => {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const Chevron = open ? ChevronDown : ChevronRight;
    return (
        <div className="w-full min-w-0 text-caption leading-5 text-ink-muted">
            <button
                type="button"
                onClick={() => setOpen((current) => !current)}
                aria-expanded={open}
                className="flex min-h-8 w-full min-w-0 items-center gap-2 rounded-md px-1.5 py-1 text-left text-ink-muted transition-colors hover:bg-surface-muted/50 hover:text-ink-secondary focus-visible:outline-none"
            >
                <HeaderIcon
                    className={`h-3.5 w-3.5 shrink-0 ${headerTone}`}
                    aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate">{summary}</span>
                {badge}
                <Chevron
                    className="h-3.5 w-3.5 shrink-0 text-ink-faint"
                    aria-hidden="true"
                />
                <span className="sr-only">
                    {open
                        ? t("blog.agentChat.traceHide")
                        : t("blog.agentChat.traceShow")}
                </span>
            </button>
            {open ? (
                <div
                    className={`ml-2 mt-1 border-l py-1 pl-4 ${tone || "border-border"}`}
                >
                    {children}
                </div>
            ) : null}
        </div>
    );
};

/**
 * 一次工具调用的活动行：默认只显示当前动作与耗时；展开后查看入参、输出和错误。
 *
 * 工具名和参数是内部细节，放在展开区而不是主时间线上，
 * 这样"做过什么"始终可回看，又不会把内部协议糊在用户脸上。
 */
export const AgentTraceCard = ({ trace }) => {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    if (!trace) return null;
    const status = STATUS_META[trace.status] || STATUS_META.running;
    const { Icon } = status;
    const active = trace.status === "running";
    const web = isWebResearchTool(trace.tool);
    const audio =
        trace.tool === "read_audio" || trace.tool === "transcribe_music";
    const sandbox = trace.tool === "run_python";
    const receipt = trace.result?.result ?? trace.result;
    const details =
        sandbox && receipt
            ? {
                  stage: trace.stage || undefined,
                  errorCode: receipt.errorCode,
                  inspectedImageCount: receipt.inspectedImageCount,
                  expectedCount: receipt.expectedCount,
                  resolvedCount: receipt.resolvedCount,
                  missingCount: receipt.missingCount,
                  fileCount:
                      receipt.fileCount ?? receipt.deliveredFiles?.length,
                  exitCode: receipt.exitCode,
              }
            : null;
    const presentation =
        presentationTools.has(trace.tool) ||
        presentationSupportTools.has(trace.tool);
    const runtimeLabel = {
        create_storybook: t("storybook.create"),
        edit_storybook: t("storybook.edit"),
        load_tools: t("agentRuntime.loading"),
        search_tools: t("agentRuntime.searching"),
        export_presentation_pdf: t("agentRuntime.exportPdf"),
    };
    const tool = Object.hasOwn(runtimeLabel, trace.tool)
        ? runtimeLabel[trace.tool]
        : trace.tool === "generate_3d_model" ? "LyraForm 3D" : presentation
        ? t(`presentation.tools.${trace.tool}`)
        : web
          ? t(
                trace.tool === "search_web"
                    ? "webResearch.search"
                    : "webResearch.read",
            )
          : audio
            ? t(`audioTools.${trace.tool}`)
            : sandbox
              ? t("codeSandbox.toolName")
              : CARD_TOOLS[trace.tool]
                ? t(`agentCards.${CARD_TOOLS[trace.tool]}`)
                : trace.tool || t("blog.agentChat.unknownTool");
    const progress = active
        ? presentation
            ? t(`presentation.progress.${trace.tool}`)
            : web
              ? t(
                    trace.tool === "search_web"
                        ? "webResearch.searching"
                        : "webResearch.reading",
                    {
                        value: trace.args?.query || trace.args?.url || "",
                    },
                )
              : audio
                ? t(`audioTools.progress.${trace.tool}`)
                : sandbox
                  ? trace.message ||
                    trace.args?.purpose ||
                    t("codeSandbox.running")
                  : trace.message
        : "";
    const sandboxInspectedCount =
        sandbox && trace.status === "done"
            ? Number(
                  trace.result?.result?.inspectedImageCount ??
                      trace.result?.inspectedImageCount ??
                      0,
              )
            : 0;
    const baseToolLabel = active
        ? t("blog.agentChat.toolUsing", { tool })
        : trace.status === "done"
          ? t("blog.agentChat.toolUsed", { tool })
          : tool;
    const receiptProgress =
        sandbox &&
        !active &&
        Number.isInteger(receipt?.resolvedCount) &&
        receipt.resolvedCount >= 0 &&
        Number.isInteger(receipt.expectedCount) &&
        receipt.expectedCount > 0
            ? t("codeSandbox.receiptProgress", {
                  count: receipt.resolvedCount,
                  total: receipt.expectedCount,
              })
            : "";
    const toolLabel = receiptProgress
        ? `${tool} · ${receiptProgress}`
        : sandboxInspectedCount > 0
          ? `${baseToolLabel} · ${t("codeSandbox.inspectedCount", { count: sandboxInspectedCount })}`
          : baseToolLabel;
    const accessibleLabel =
        active || trace.status === "done"
            ? toolLabel
            : `${toolLabel} · ${t(`blog.agentChat.${status.label}`)}`;
    const Chevron = open ? ChevronDown : ChevronRight;

    return (
        <div className="w-full min-w-0 text-caption leading-5 text-ink-muted">
            <button
                type="button"
                onClick={() => setOpen((current) => !current)}
                aria-expanded={open}
                aria-label={accessibleLabel}
                className="flex min-h-8 w-full min-w-0 items-center gap-2 rounded-md px-1 text-left transition-colors hover:bg-surface-muted/50 hover:text-ink-secondary focus-visible:outline-none"
            >
                <Icon
                    className={`h-3.5 w-3.5 shrink-0 ${status.tone} ${status.spin ? "animate-spin" : ""}`}
                    aria-hidden="true"
                />
                <span
                    className={`min-w-0 flex-1 break-words ${progress ? "text-ink-secondary" : ""}`}
                    aria-live={active ? "polite" : undefined}
                >
                    {progress || toolLabel}
                </span>
                {progress ? (
                    <span className="max-w-[40%] shrink-0 truncate text-micro text-ink-faint">
                        {toolLabel}
                    </span>
                ) : null}
                {active ? (
                    <AgentActivityDuration
                        startedAt={trace.startedAt}
                        durationMs={trace.durationMs}
                        active
                    />
                ) : (
                    <span className={`shrink-0 ${status.tone}`}>
                        {t(`blog.agentChat.${status.label}`)}
                    </span>
                )}
                {!active ? (
                    <AgentActivityDuration
                        startedAt={trace.startedAt}
                        durationMs={trace.durationMs}
                    />
                ) : null}
                <Chevron
                    className="h-3.5 w-3.5 shrink-0 text-ink-faint"
                    aria-hidden="true"
                />
                <span className="sr-only">
                    {open
                        ? t("blog.agentChat.traceHide")
                        : t("blog.agentChat.traceShow")}
                </span>
            </button>
            {open ? (
                <div className="ml-2 mt-1 border-l border-border py-1 pl-4">
                    <DetailSection
                        title={t("blog.agentChat.traceArgs")}
                        body={formatTracePayload(
                            sandbox ? trace.args?.purpose : trace.args,
                        )}
                    />
                    <DetailSection
                        title={t("blog.agentChat.traceOutput")}
                        body={formatTracePayload(
                            sandbox
                                ? details &&
                                  Object.values(details).some((v) => v != null)
                                    ? details
                                    : null
                                : trace.output || trace.result,
                        )}
                    />
                    <DetailSection
                        title={t("blog.agentChat.traceError")}
                        body={formatTracePayload(trace.error)}
                    />
                </div>
            ) : null}
        </div>
    );
};

export const SelfCheckCard = ({ content, round }) => {
    const { t } = useTranslation();
    if (!content) return null;
    return (
        <CollapsibleCard
            HeaderIcon={ShieldAlert}
            headerTone="text-warning-fg"
            tone="border-warning/25"
            summary={
                <>
                    <span className="font-semibold text-warning-fg">
                        {round
                            ? t("blog.agentChat.reflectionRound", { round })
                            : t("blog.agentChat.reflectionTitle")}
                    </span>
                    <span>{` · ${t("blog.agentChat.selfCheckSummary")}`}</span>
                </>
            }
        >
            <DetailSection
                title={t("blog.agentChat.traceDetail")}
                body={content}
            />
        </CollapsibleCard>
    );
};

const formatCompactTokens = (tokens) => {
    const num = Number(tokens);
    if (!Number.isFinite(num) || num <= 0) return null;
    if (num >= 1000) return `${(num / 1000).toFixed(num >= 10000 ? 0 : 1)}k`;
    return String(Math.round(num));
};

export const ContextCompactionCard = ({
    status = "done",
    continuing = false,
    summary = "",
    archivedMessages,
    beforeTokens,
    afterTokens,
    startedAt,
    durationMs,
}) => {
    const { t } = useTranslation();
    const running = status === "running";
    const count = Number(archivedMessages);
    const hasCount = Number.isSafeInteger(count) && count > 0;
    const label = running
        ? hasCount
            ? t("workspace.agent.context.compactingCount", { count })
            : t("workspace.agent.context.compacting")
        : continuing
          ? hasCount
              ? t("workspace.agent.context.compactedContinueCount", { count })
              : t("workspace.agent.context.compactedContinue")
          : hasCount
            ? t("workspace.agent.context.compactedDoneCount", { count })
            : t("workspace.agent.context.compactedDone");

    if (running) {
        return (
            <div className="my-1 flex w-full min-w-0 items-center gap-2.5 rounded-xl border border-border/80 bg-surface-muted/60 px-3 py-2 text-caption leading-5 text-ink-secondary">
                <Loader2
                    className="h-3.5 w-3.5 shrink-0 animate-spin text-accent"
                    aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate font-medium">
                    {label}
                </span>
                <AgentActivityDuration startedAt={startedAt} active />
            </div>
        );
    }

    const beforeFormatted = formatCompactTokens(beforeTokens);
    const afterFormatted = formatCompactTokens(afterTokens);
    const tokenBadge =
        beforeFormatted &&
        afterFormatted &&
        Number(beforeTokens) > Number(afterTokens) ? (
            <span className="shrink-0 rounded bg-surface-muted px-1.5 py-0.5 text-micro tabular-nums text-ink-faint">
                {`${beforeFormatted} → ${afterFormatted}`}
            </span>
        ) : null;

    const badge = (
        <span className="inline-flex shrink-0 items-center gap-2">
            {tokenBadge}
            <AgentActivityDuration durationMs={durationMs} />
        </span>
    );

    if (!summary) {
        return (
            <div className="flex min-h-8 w-full min-w-0 items-center gap-2 rounded-md px-1.5 py-1 text-caption leading-5 text-ink-muted">
                <Minimize2
                    className="h-3.5 w-3.5 shrink-0 text-success"
                    aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate">{label}</span>
                {badge}
            </div>
        );
    }

    return (
        <CollapsibleCard
            HeaderIcon={Minimize2}
            headerTone="text-success"
            tone="border-accent/25"
            summary={
                <span className="font-medium text-ink-secondary">{label}</span>
            }
            badge={badge}
        >
            <DetailSection
                title={t("workspace.agent.context.compactedDetail")}
                body={summary}
            />
        </CollapsibleCard>
    );
};

export default AgentTraceCard;
