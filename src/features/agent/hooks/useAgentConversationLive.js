import { useCallback, useEffect, useRef, useState } from "react";
import { toolTraceKey } from "../utils/conversationState";

const epochFrom = (...values) => {
    for (const value of values) {
        const epoch =
            typeof value === "number"
                ? value
                : typeof value === "string"
                  ? Date.parse(value)
                  : NaN;
        if (Number.isFinite(epoch)) return epoch;
    }
    return null;
};

/**
 * Owns the transient SSE/live timeline state for an Agent conversation.
 * Durable conversation snapshots remain owned by useAgentConversation.
 */
export function useAgentConversationLive({
    t,
    isCurrent,
    setConversation,
    setErrorMessage,
    setLiveSteps,
    updateRunning,
}) {
    const cursorRef = useRef(0);
    const appliedSteeringRef = useRef(0);
    const [queued, setQueued] = useState(false);
    const [activityTitle, setActivityTitle] = useState("");
    const [answerGeneration, setAnswerGeneration] = useState(0);
    const [appliedSteeringId, setAppliedSteeringId] = useState(0);
    const receivedSteeringKeysRef = useRef(new Set());
    const runVersionRef = useRef(null);
    const streamEpochRef = useRef(0);
    const answerDeltaRef = useRef("");
    const durableAnswerLengthRef = useRef(0);
    const firstAnswerFrameRef = useRef(false);
    const toolDeltaRef = useRef(new Map());
    const streamFrameRef = useRef(null);
    const runStartedAtRef = useRef(null);
    const thinkingStartedAtRef = useRef(null);
    const [thoughtDurations, setThoughtDurations] = useState([]);

    const flushBufferedDeltas = useCallback(() => {
        streamFrameRef.current = null;
        const answer = answerDeltaRef.current;
        const toolDrafts = new Map(toolDeltaRef.current);
        setLiveSteps((current) => {
            let next = current;
            const upsert = (predicate, value) => {
                const index = next.findIndex(predicate);
                if (index < 0) next = [...next, value];
                else {
                    next = [...next];
                    next[index] = value;
                }
            };
            if (answer) {
                if (!firstAnswerFrameRef.current) {
                    firstAnswerFrameRef.current = true;
                    performance.clearMarks?.("agent.answer.first-frame");
                    performance.mark?.("agent.answer.first-frame", {
                        detail: {
                            elapsedMs: Math.max(
                                0,
                                Date.now() -
                                    (runStartedAtRef.current ?? Date.now()),
                            ),
                        },
                    });
                }
                upsert((step) => step.type === "answer_delta", {
                    type: "answer_delta",
                    content: answer,
                });
            }
            toolDrafts.forEach((draft) => {
                upsert(
                    (step) =>
                        step.type === "tool_delta" &&
                        step.traceKey === draft.traceKey,
                    {
                        type: "tool_delta",
                        traceKey: draft.traceKey,
                        tool: draft.tool,
                        invocationId: draft.invocationId,
                        content: draft.content,
                        ...(draft.stepDeltas ? { stepDeltas: draft.stepDeltas } : {}),
                        ...(draft.model ? { model: draft.model } : {}),
                        ...(draft.reasoning ? { reasoning: draft.reasoning } : {}),
                    },
                );
            });
            return next;
        });
    }, [setLiveSteps]);

    const scheduleDeltaFlush = useCallback(() => {
        if (streamFrameRef.current == null) {
            streamFrameRef.current =
                window.requestAnimationFrame(flushBufferedDeltas);
        }
    }, [flushBufferedDeltas]);

    const clearBufferedDeltas = useCallback(() => {
        if (streamFrameRef.current != null) {
            window.cancelAnimationFrame(streamFrameRef.current);
            streamFrameRef.current = null;
        }
        answerDeltaRef.current = "";
        durableAnswerLengthRef.current = 0;
        firstAnswerFrameRef.current = false;
        toolDeltaRef.current.clear();
    }, []);

    const clearLiveState = useCallback(
        ({ preserveImagePreviews = false } = {}) => {
            clearBufferedDeltas();
            setQueued(false);
            setActivityTitle("");
            runStartedAtRef.current = null;
            thinkingStartedAtRef.current = null;
            setThoughtDurations([]);
            setLiveSteps((current) =>
                preserveImagePreviews
                    ? current.filter((step) => step.type === "image_preview")
                    : [],
            );
        },
        [clearBufferedDeltas, setLiveSteps],
    );

    const pushStep = useCallback(
        (step) => {
            setLiveSteps((current) => {
                // Progress is replaceable state, not history. Never evict a message
                // or the start of a tool call to make room for a progress tick.
                if (step.type === "tool" && step.phase === "progress") {
                    const index = current.findLastIndex(
                        (entry) =>
                            entry.type === "tool" &&
                            entry.traceKey === step.traceKey,
                    );
                    const previous = current[index];
                    if (previous?.phase === "progress") {
                        const next = [...current];
                        next[index] = {
                            ...previous,
                            ...step,
                            message: step.message || previous.message,
                            subagent: step.subagent ?? previous.subagent,
                            requestedCount:
                                step.requestedCount ?? previous.requestedCount,
                            completedCount:
                                step.completedCount ?? previous.completedCount,
                            currentIndex:
                                step.currentIndex ?? previous.currentIndex,
                            progress: Number.isFinite(previous.progress)
                                ? Math.max(
                                      previous.progress,
                                      step.progress ?? 0,
                                  )
                                : step.progress,
                        };
                        return next;
                    }
                }
                return [...current, step];
            });
        },
        [setLiveSteps],
    );

    const rememberEvent = useCallback((rawId) => {
        if (rawId == null || rawId === "") return true;
        const eventId = Number(rawId);
        if (!Number.isSafeInteger(eventId) || eventId <= 0) return true;
        if (eventId <= cursorRef.current) return false;
        cursorRef.current = eventId;
        return true;
    }, []);

    const applyEvent = useCallback(
        (sourceId, sourceEpoch, { id, event, data }, replay = false) => {
            if (
                !isCurrent(sourceId) ||
                streamEpochRef.current !== sourceEpoch ||
                (event === "steering_applied" && data?.runVersion != null &&
                    runVersionRef.current != null && Number(data.runVersion) !== Number(runVersionRef.current)) ||
                !rememberEvent(id)
            )
                return;

            if (event === "activity_title") {
                if (typeof data?.title === "string" && data.title.length <= 80) setActivityTitle(data.title.trim());
                return;
            }
            // The next real event supersedes the hint without restarting the activity clock.
            setActivityTitle("");
            if (event === "accepted" || event === "started") {
                const version = Number(data?.runVersion);
                if (Number.isSafeInteger(version) && version > 0)
                    runVersionRef.current = String(version);
                if (event === "accepted") {
                    setQueued(data?.background === true);
                    return;
                }
                setQueued(false);
            }
            const receivedAt =
                epochFrom(data?.eventAt, data?.startedAt) ?? Date.now();
            if (event === "started") {
                const startedAt = epochFrom(data?.runStartedAt) ?? receivedAt;
                runStartedAtRef.current = startedAt;
                thinkingStartedAtRef.current = startedAt;
            } else if (event !== "thought") {
                thinkingStartedAtRef.current = receivedAt;
            }

            if (event === "steering_applied") {
                const messageId = Number(data?.messageId);
                if (!Number.isSafeInteger(messageId) || messageId <= 0 ||
                    messageId < appliedSteeringRef.current) return;
                clearBufferedDeltas();
                appliedSteeringRef.current = messageId;
                setAppliedSteeringId(messageId);
                const updates = [];
                for (const row of Array.isArray(data?.updates) ? data.updates : []) {
                    const id = Number(row?.id);
                    if (!Number.isSafeInteger(id) || id <= 0 || id > messageId ||
                        typeof row.content !== "string" || typeof row.invocationId !== "string" ||
                        !row.invocationId.startsWith("steer:")) continue;
                    const steeringKey = row.invocationId.slice(6);
                    if (!steeringKey) continue;
                    receivedSteeringKeysRef.current.add(steeringKey);
                    updates.push({ type: "user", content: row.content, steeringId: id, steeringKey, applied: true });
                }
                setLiveSteps((current) => {
                    const next = current
                        .filter((step) => !["answer", "answer_delta", "tool_delta"].includes(step.type))
                        .map((step) => step.steeringId && step.steeringId <= messageId
                            ? { ...step, applied: true } : step);
                    // Other tabs do not have a local echo. An event may arrive before
                    // the POST completes or replay all updates through this checkpoint.
                    for (const step of updates) {
                        const index = next.findIndex((entry) => entry.steeringKey === step.steeringKey ||
                            entry.steeringId === step.steeringId);
                        if (index < 0) next.push(step);
                        else next[index] = step;
                    }
                    // Two tabs can send in opposite order to the server's commit order.
                    // Reorder only corrections, retaining the position of every tool step.
                    const ordered = next.filter((step) => step.steeringId)
                        .sort((a, b) => a.steeringId - b.steeringId);
                    let position = 0;
                    return next.map((step) => step.steeringId ? ordered[position++] : step);
                });
                return;
            }
            if (event === "thought") {
                const startedAt =
                    thinkingStartedAtRef.current ?? runStartedAtRef.current;
                pushStep({ type: "thought", content: String(data ?? "") });
                setThoughtDurations((current) => [
                    ...current,
                    startedAt == null
                        ? null
                        : Math.max(0, receivedAt - startedAt),
                ]);
                thinkingStartedAtRef.current = receivedAt;
            } else if (event === "image_preview") {
                if (
                    data?.tool !== "image_generate" &&
                    data?.tool !== "image_edit"
                )
                    return;
                if (!data?.result?.url) return;
                pushStep({
                    type: "image_preview",
                    tool: data.tool,
                    invocationId: data.invocationId,
                    result: data.result,
                });
            } else if (event === "tool_start") {
                // 入参要留住：它是"这一步到底做了什么"唯一的证据，收口后仍要能展开回看。
                pushStep({
                    type: "tool",
                    traceKey: toolTraceKey(data),
                    tool: data?.tool,
                    invocationId: data?.invocationId,
                    phase: "start",
                    args: data?.args,
                    ...(data?.model ? { model: data.model } : {}),
                    ...(data?.reasoning ? { reasoning: data.reasoning } : {}),
                    requestedCount: data?.requestedCount,
                    startedAt:
                        epochFrom(data?.startedAt, data?.eventAt) ?? receivedAt,
                });
            } else if (event === "tool_stage" && data?.tool === "run_python") {
                const { stage, metrics = {} } = data;
                const phaseKey = {
                    read_inputs: "reading",
                    input_progress: "readingCount",
                    sandbox_request: "processing",
                    sandbox_upload: "transferring",
                    sandbox_response: "receiving",
                    sandbox_download: "receivedBytes",
                    prepare_outputs: "preparing",
                    upload_outputs: "uploading",
                    output_progress: "uploadingCount",
                    assemble_result: "saving",
                    record_result: "saving",
                    save_delivery: "saving",
                }[stage];
                if (phaseKey)
                    pushStep({
                        type: "tool",
                        traceKey: toolTraceKey(data),
                        tool: data.tool,
                        invocationId: data.invocationId,
                        phase: "progress",
                        receivedAt,
                        stage,
                        message: t(`codeSandbox.${phaseKey}`, {
                            mib: (Number(metrics.bytes || 0) / 1048576).toFixed(
                                1,
                            ),
                            completed: metrics.completed,
                            total: metrics.total,
                        }),
                    });
            } else if (event === "tool_progress") {
                const rawMessage = String(data?.message ?? "");
                const separator = rawMessage.indexOf("|");
                pushStep({
                    type: "tool",
                    traceKey: toolTraceKey(data),
                    tool: data?.tool,
                    invocationId: data?.invocationId,
                    phase: "progress",
                    progress: data?.progress,
                    estimated: data?.estimated,
                    receivedAt,
                    stage:
                        data?.stage ||
                        (separator >= 0
                            ? rawMessage.slice(0, separator)
                            : undefined),
                    message:
                        separator >= 0
                            ? rawMessage.slice(separator + 1)
                            : rawMessage,
                    ...(data?.subagent ? { subagent: data.subagent } : {}),
                    requestedCount: data?.requestedCount,
                    currentIndex: data?.currentIndex,
                    completedCount: data?.completedCount,
                });
            } else if (event === "tool_delta") {
                const key = toolTraceKey(data);
                const draft = toolDeltaRef.current.get(key);
                const subagentDelta =
                    data?.subagent && typeof data.subagent === "object"
                        ? data.subagent
                        : null;
                const stepNumber =
                    subagentDelta?.step != null ? String(subagentDelta.step) : null;
                const deltaText = String(subagentDelta?.delta ?? data?.delta ?? "");
                const stepDeltas = stepNumber
                    ? {
                          ...(draft?.stepDeltas || {}),
                          [stepNumber]: `${draft?.stepDeltas?.[stepNumber] || ""}${deltaText}`,
                      }
                    : draft?.stepDeltas;
                toolDeltaRef.current.set(key, {
                    traceKey: key,
                    tool: data?.tool || draft?.tool || "tool",
                    invocationId: data?.invocationId ?? draft?.invocationId,
                    content: `${draft?.content || ""}${deltaText}`,
                    ...(stepDeltas ? { stepDeltas } : {}),
                    ...(subagentDelta?.model || draft?.model
                        ? { model: subagentDelta?.model || draft?.model }
                        : {}),
                    ...(subagentDelta?.reasoning || draft?.reasoning
                        ? { reasoning: subagentDelta?.reasoning || draft?.reasoning }
                        : {}),
                });
                scheduleDeltaFlush();
            } else if (
                event === "tool_end" ||
                event === "tool_result" ||
                event === "tool_error" ||
                event === "tool_unknown"
            ) {
                const key = toolTraceKey(data);
                const tool = data?.tool || "tool";
                toolDeltaRef.current.delete(key);
                setLiveSteps((current) =>
                    current.filter(
                        (step) =>
                            !(
                                event !== "tool_error" &&
                                event !== "tool_unknown" &&
                                step.type === "image_preview" &&
                                step.invocationId === data?.invocationId
                            ) &&
                            !(
                                event === "tool_unknown" &&
                                data?.invocationId &&
                                step.type === "tool" &&
                                step.phase === "end" &&
                                step.invocationId === data.invocationId
                            ) &&
                            !(
                                step.type === "tool_delta" &&
                                step.traceKey === key
                            ),
                    ),
                );
                pushStep({
                    type: "tool",
                    traceKey: key,
                    tool,
                    invocationId: data?.invocationId,
                    phase:
                        event === "tool_error" || event === "tool_unknown"
                            ? "error"
                            : "end",
                    eventId: id,
                    result:
                        event === "tool_unknown"
                            ? {
                                  ...data?.result,
                                  ok: false,
                                  outcomeUnknown: true,
                              }
                            : data?.result,
                    error: data?.error,
                    cancelled: data?.cancelled,
                    receivedAt,
                });
            } else if (event === "approval_required") {
                clearBufferedDeltas();
                setLiveSteps((current) =>
                    current.filter(
                        (step) =>
                            step.type !== "answer_delta" &&
                            step.type !== "tool_delta",
                    ),
                );
                // /events includes past approvals of this same run. Only the
                // authoritative snapshot may pause a resumed subscription.
                if (replay) return;
                updateRunning(false);
                setConversation((current) =>
                    current
                        ? { ...current, status: "awaiting_approval" }
                        : current,
                );
                pushStep({ type: "approval", approval: data });
            } else if (event === "answer_preview" || event === "answer_delta") {
                const preview = event === "answer_preview";
                const text = preview ? data?.text : String(data ?? "");
                const offset = preview
                    ? data?.offset
                    : durableAnswerLengthRef.current;
                if (
                    typeof text !== "string" ||
                    !Number.isSafeInteger(offset) ||
                    offset < 0
                )
                    return;
                if (!preview) durableAnswerLengthRef.current += text.length;
                // Provisional text may disagree with a later durable checkpoint.
                // Replace only an unconfirmed suffix; never rewrite an earlier checkpoint.
                if (
                    !preview &&
                    offset < answerDeltaRef.current.length &&
                    !answerDeltaRef.current.slice(offset).startsWith(text) &&
                    !text.startsWith(answerDeltaRef.current.slice(offset))
                ) {
                    answerDeltaRef.current =
                        answerDeltaRef.current.slice(0, offset) + text;
                    scheduleDeltaFlush();
                    return;
                }
                // A checkpoint may replay text already shown provisionally. Append only the unseen suffix.
                const length = answerDeltaRef.current.length;
                if (offset <= length && offset + text.length > length) {
                    answerDeltaRef.current += text.slice(length - offset);
                    scheduleDeltaFlush();
                }
            } else if (event === "answer") {
                answerDeltaRef.current = "";
                durableAnswerLengthRef.current = 0;
                setLiveSteps((current) => [
                    ...current.filter(
                        (step) =>
                            step.type !== "answer_delta" &&
                            step.type !== "answer",
                    ),
                    { type: "answer", content: String(data ?? "") },
                ]);
            } else if (event === "plan") {
                const items = Array.isArray(data)
                    ? data
                    : Array.isArray(data?.items)
                      ? data.items
                      : [];
                // 计划是会话状态而不是流水日志：整体替换已渲染的那一条，避免每次改写都堆一份旧计划。
                setLiveSteps((current) => {
                    const step = { type: "plan", items };
                    const index = current.findIndex(
                        (entry) => entry.type === "plan",
                    );
                    if (index < 0) return [...current, step];
                    const next = [...current];
                    next[index] = step;
                    return next;
                });
            } else if (event === "commentary" && data && typeof data === "object") {
                const update = typeof data.message === "string"
                    ? { message: data.message }
                    : { stage: data.stage, count: data.count, title: data.title };
                pushStep({ type: "commentary", content: JSON.stringify(update) });
            } else if (event === "reflection") {
                // 自检驳回时用户已经看到了流式回复草稿；先撤掉它，否则会同时出现“已完成”和批评意见。
                answerDeltaRef.current = "";
                durableAnswerLengthRef.current = 0;
                setLiveSteps((current) => [
                    ...current.filter(
                        (step) =>
                            step.type !== "answer_delta" &&
                            step.type !== "answer",
                    ),
                    {
                        type: "reflection",
                        round: data?.round,
                        content: typeof data === "string" ? data : String(data?.critique ?? ""),
                    },
                ]);
            } else if (event === "artifact") {
                // 代码是这一轮真正的产出：交付卡一到就插进时间线，不等收口后的快照刷新。
                // 同一张卡改了一版就地替换，免得时间线上并排堆两份源码。
                setLiveSteps((current) => {
                    const step = { type: "artifact", payload: data };
                    const index = current.findIndex(
                        (entry) =>
                            entry.type === "artifact" &&
                            entry.payload?.id === data?.id,
                    );
                    if (index < 0) return [...current, step];
                    const next = [...current];
                    next[index] = step;
                    return next;
                });
            } else if (event === "compaction_start") {
                const compactionId = data?.compactionId || "compact-live";
                setLiveSteps((current) => {
                    const step = {
                        type: "compaction",
                        compactionId,
                        trigger: data?.trigger,
                        status: "running",
                        beforeMessages: data?.beforeMessages,
                        archivedMessages: data?.archivedMessages,
                        beforeTokens: data?.beforeTokens,
                        startedAt:
                            epochFrom(data?.startedAt, data?.eventAt) ??
                            receivedAt,
                    };
                    const index = current.findIndex(
                        (entry) =>
                            entry.type === "compaction" &&
                            entry.compactionId === compactionId,
                    );
                    if (index < 0) return [...current, step];
                    const next = [...current];
                    next[index] = { ...next[index], ...step };
                    return next;
                });
            } else if (event === "compaction_end") {
                const compactionId = data?.compactionId || "compact-live";
                setLiveSteps((current) => {
                    if (data?.compacted === false) {
                        return current.filter(
                            (entry) =>
                                !(
                                    entry.type === "compaction" &&
                                    entry.compactionId === compactionId
                                ),
                        );
                    }
                    const index = current.findLastIndex(
                        (entry) =>
                            entry.type === "compaction" &&
                            (entry.compactionId === compactionId ||
                                entry.status === "running"),
                    );
                    const previous = index >= 0 ? current[index] : null;
                    const durationMs = Number.isFinite(data?.elapsedMs)
                        ? data.elapsedMs
                        : previous?.startedAt
                          ? Math.max(0, receivedAt - previous.startedAt)
                          : null;
                    const step = {
                        ...previous,
                        type: "compaction",
                        compactionId,
                        trigger: data?.trigger ?? previous?.trigger,
                        status: "done",
                        mode: data?.mode,
                        beforeMessages:
                            data?.beforeMessages ?? previous?.beforeMessages,
                        afterMessages: data?.afterMessages,
                        archivedMessages:
                            data?.archivedMessages ??
                            previous?.archivedMessages,
                        beforeTokens:
                            data?.beforeTokens ?? previous?.beforeTokens,
                        afterTokens: data?.afterTokens,
                        summary: String(
                            data?.summary ?? previous?.summary ?? "",
                        ),
                        durationMs,
                    };
                    if (index < 0) return [...current, step];
                    const next = [...current];
                    next[index] = step;
                    return next;
                });
            } else if (event === "quiz") {
                // 答题卡是用户接下来要动手点的界面：一到就插进时间线，不等收口后的快照刷新
                // （与 artifact 同一套处理，否则卡片会迟到一步才出现）。
                setLiveSteps((current) => {
                    const step = { type: "quiz", payload: data };
                    const index = current.findIndex(
                        (entry) =>
                            entry.type === "quiz" &&
                            entry.payload?.id === data?.id,
                    );
                    if (index < 0) return [...current, step];
                    const next = [...current];
                    next[index] = step;
                    return next;
                });
            } else if (event === "complete") {
                if (streamFrameRef.current != null) {
                    window.cancelAnimationFrame(streamFrameRef.current);
                    streamFrameRef.current = null;
                }
                flushBufferedDeltas();
                // The durable snapshot unlocks sending once the final rows are installed.
            } else if (event === "error") {
                const message =
                    typeof data === "string"
                        ? data
                        : data?.message || t("blog.agentChat.failed");
                setErrorMessage(message);
                pushStep({ type: "error", message });
            }
        },
        [
            isCurrent,
            clearBufferedDeltas,
            flushBufferedDeltas,
            pushStep,
            rememberEvent,
            scheduleDeltaFlush,
            setConversation,
            setErrorMessage,
            setLiveSteps,
            t,
            updateRunning,
        ],
    );

    const beginRunGeneration = useCallback(
        (runVersion = null, { clearLive = true } = {}) => {
            setAnswerGeneration((current) => current + 1);
            setQueued(false);
            setActivityTitle("");
            streamEpochRef.current += 1;
            cursorRef.current = 0;
            runVersionRef.current = runVersion;
            appliedSteeringRef.current = 0;
            setAppliedSteeringId(0);
            receivedSteeringKeysRef.current.clear();
            if (clearLive) clearLiveState();
            firstAnswerFrameRef.current = false;
            runStartedAtRef.current = Date.now();
            thinkingStartedAtRef.current = runStartedAtRef.current;
            setErrorMessage(null);
        },
        [clearLiveState, setErrorMessage],
    );

    useEffect(
        () => () => {
            streamEpochRef.current += 1;
            if (streamFrameRef.current != null) {
                window.cancelAnimationFrame(streamFrameRef.current);
            }
        },
        [],
    );

    return {
        answerGeneration,
        queued,
        activityTitle,
        appliedSteeringId,
        appliedSteeringRef,
        receivedSteeringKeysRef,
        applyEvent,
        beginRunGeneration,
        clearBufferedDeltas,
        clearLiveState,
        cursorRef,
        pushStep,
        runVersionRef,
        runStartedAtRef,
        thinkingStartedAtRef,
        streamEpochRef,
        thoughtDurations,
    };
}
