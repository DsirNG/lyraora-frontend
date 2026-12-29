import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { agentConversationService } from "../services/agentConversationService";
import {
    abortableDelay,
    asId,
    collapsePlanUpdates,
    isAbortError,
    normalizeRunVersion,
    readDeepThinkingPreference,
    restorePlanMessage,
    restoreProgressOrder,
    saveDeepThinkingPreference,
} from "../utils/conversationState";
import { useAgentConversationLive } from "./useAgentConversationLive";
import { useAgentSessions } from "./useAgentSessions";
import {
    isReplayedCard,
    restoreResultMessages,
} from "../components/resultCardModel";

const MAX_RECONNECT_DELAY_MS = 5000;
const steeringRow = (row) =>
    row.role === "user" && row.invocationId?.startsWith("steer:");

// SSE may replay a whole run after a reload, or only its suffix after a reconnect.
// Match durable reasoning rows one occurrence at a time, never across turns.
function projectReplay(rows, steps, durations) {
    if (!rows.length || !steps.length) return { steps, durations };
    const reasoning = rows.filter(
        (row) => row.kind === "thought" || row.kind === "reflection",
    );
    const updates = new Set(rows.filter(row => row.kind === "commentary").map(row => row.content));
    const compactedRows = rows.filter((row) => row.kind === "compaction");
    const answered = rows.some((row) => row.kind === "answer");
    let matched = 0;
    let matchedCompactions = 0;
    let thought = 0;
    const visibleDurations = [];
    const visible = steps.filter((step) => {
        if (step.type === "commentary") return !updates.has(step.content);
        if (step.steeringKey) {
            return !rows.some((row) => row.invocationId === `steer:${step.steeringKey}` ||
                (step.steeringId && Number(row.id) === step.steeringId));
        }
        if (step.type === "compaction") {
            if (
                step.status === "done" &&
                step.trigger !== "loop" &&
                matchedCompactions < compactedRows.length
            ) {
                matchedCompactions++;
                return false;
            }
            return true;
        }
        if (step.type === "thought" || step.type === "reflection") {
            const duration =
                step.type === "thought" ? durations[thought++] : null;
            const row = reasoning[matched];
            if (row?.kind === step.type && row.content === step.content) {
                matched++;
                return false;
            }
            if (step.type === "thought") visibleDurations.push(duration);
            return true;
        }
        if (step.type === "answer" || step.type === "answer_delta")
            return !answered;
        return !isReplayedCard(rows, step);
    });
    return { steps: visible, durations: visibleDurations };
}
/**
 * Dindor 对话状态：服务端快照是事实来源，SSE 仅负责增量反馈与断线续传。
 */
export const useAgentConversation = ({
    conversationId,
    projectId = null,
    enabled = true,
    // False while another workspace view (images, plugins, articles...) is on screen: the sidebar keeps
    // its sessions list, but the open conversation's detail load, event stream, approvals and read
    // receipts are dropped and restored when the chat comes back.
    active = true,
}) => {
    const routeEnabled = enabled && active;
    const { t: translate } = useTranslation();
    const translateRef = useRef(translate);
    useEffect(() => {
        translateRef.current = translate;
    }, [translate]);
    // UI language changes must not recreate route loaders or abort an active stream.
    const t = useCallback((...args) => translateRef.current(...args), []);
    const routeConversationId = asId(conversationId);
    const [running, setRunning] = useState(false);
    const {
        sessions,
        sessionsLoading,
        sessionsHasMore,
        sessionsLoadingMore,
        sessionsLoadError,
        sessionsLoadMoreError,
        loadSessions,
        loadMoreSessions,
        prependSession,
        markConversationRead,
        setConversationPinned,
        markSessionRunning,
        syncSession,
    } = useAgentSessions({
        enabled,
        activeRunningId: running ? routeConversationId : null,
    });
    const [conversation, setConversation] = useState(null);
    const [messages, setMessages] = useState([]);
    const [workspaceResults, setWorkspaceResults] = useState([]);
    const [openAttempt, setOpenAttempt] = useState(0);
    const [loading, setLoading] = useState(
        Boolean(routeEnabled && routeConversationId),
    );
    const [creating, setCreating] = useState(false);
    const [cancelling, setCancelling] = useState(false);
    const [approvals, setApprovals] = useState([]);
    const [decidingApprovalId, setDecidingApprovalId] = useState(null);
    const approvalLockRef = useRef(false);
    const [replayVersion, setReplayVersion] = useState(null);
    const [failedSubmission, setFailedSubmission] = useState(null);
    const [liveSteps, setLiveSteps] = useState([]);
    const [reconnecting, setReconnecting] = useState(false);
    const [errorMessage, setErrorMessage] = useState(null);
    // 深度思考是使用习惯而不是会话状态，所以记在本地、跨会话与刷新都保持。
    const [deepThinking, setDeepThinkingState] = useState(
        readDeepThinkingPreference,
    );

    const activeIdRef = useRef(routeConversationId);
    const routeControllerRef = useRef(null);
    const turnControllerRef = useRef(null);
    const createControllerRef = useRef(null);
    const draftProjectRef = useRef(projectId);
    draftProjectRef.current = projectId;
    const creatingRef = useRef(false);
    const runningRef = useRef(false);
    const cancellingRef = useRef(false);
    const cancelRequestRef = useRef(0);
    const clientTurnRef = useRef(null);
    const pendingFirstMessageRef = useRef(null);
    const readReportedRef = useRef(new Set());
    const deepThinkingRef = useRef(deepThinking);

    /** 切换深度思考：写回本地偏好，让下一轮请求带上新的选择。 */
    const setDeepThinking = useCallback((next) => {
        const value =
            typeof next === "function"
                ? Boolean(next(deepThinkingRef.current))
                : Boolean(next);
        deepThinkingRef.current = value;
        saveDeepThinkingPreference(value);
        setDeepThinkingState(value);
    }, []);

    // Update before effects run so late responses from the previous route are ignored
    // during the very first render after a conversation navigation.
    activeIdRef.current = routeConversationId;

    const isCurrent = useCallback((id) => activeIdRef.current === asId(id), []);

    const updateRunning = useCallback((value) => {
        runningRef.current = value;
        setRunning(value);
    }, []);

    const updateCancelling = useCallback((value) => {
        cancellingRef.current = value;
        setCancelling(value);
    }, []);

    const steeringRef = useRef(null);
    const [steering, setSteering] = useState(false);
    const {
        appliedSteeringId,
        appliedSteeringRef,
        receivedSteeringKeysRef,
        applyEvent,
        answerGeneration,
        beginRunGeneration,
        clearBufferedDeltas,
        clearLiveState,
        cursorRef,
        pushStep,
        runVersionRef,
        runStartedAtRef,
        streamEpochRef,
        thinkingStartedAtRef,
        queued,
        activityTitle,
        thoughtDurations,
    } = useAgentConversationLive({
        t,
        isCurrent,
        setConversation,
        setErrorMessage,
        setLiveSteps,
        updateRunning,
    });

    const applySnapshot = useCallback(
        (id, detail, { clearLive = false } = {}) => {
            if (!isCurrent(id) || !detail) return null;
            const snapshot = detail.conversation ?? null;
            const nextRunVersion = snapshot
                ? normalizeRunVersion(snapshot.runVersion)
                : null;
            if (snapshot?.id != null && asId(snapshot.id) !== asId(id))
                return null;
            if (
                snapshot?.runVersion != null &&
                Number(nextRunVersion) < Number(runVersionRef.current)
            )
                return null;
            const runChanged =
                runVersionRef.current !== null &&
                nextRunVersion !== null &&
                runVersionRef.current !== nextRunVersion;
            const runStartNeedsSync =
                runVersionRef.current === null || runChanged;
            if (runChanged) {
                cancelRequestRef.current += 1;
                steeringRef.current = null;
                setSteering(false);
                beginRunGeneration(nextRunVersion);
            }
            if (nextRunVersion !== null) runVersionRef.current = nextRunVersion;

            if (snapshot?.status === "running") {
                const runStartedAt = Date.parse(
                    snapshot.runStartedAt || snapshot.updatedAt || "",
                );
                if (Number.isFinite(runStartedAt)) {
                    runStartedAtRef.current = runStartedAt;
                    if (runStartNeedsSync || !thinkingStartedAtRef.current)
                        thinkingStartedAtRef.current = runStartedAt;
                }
            }

            setConversation(snapshot);
            syncSession(
                snapshot &&
                    isCurrent(snapshot.id) &&
                    snapshot.status !== "running"
                    ? { ...snapshot, unread: false }
                    : snapshot,
            );
            setReplayVersion(
                Number(nextRunVersion) > 0 ? nextRunVersion : null,
            );
            for (const row of detail.messages ?? []) {
                if (steeringRow(row) && String(row.runVersion) === nextRunVersion)
                    receivedSteeringKeysRef.current.add(row.invocationId.slice(6));
            }
            // Only retire the local echo when this exact turn has a durable user row.
            if (
                snapshot?.status === "running" &&
                Number(nextRunVersion) > 0 &&
                detail.messages?.some(
                    (row) =>
                        row.role === "user" &&
                        !steeringRow(row) &&
                        String(row.runVersion) === nextRunVersion,
                )
            ) {
                setLiveSteps((current) =>
                    // Keep corrections until the run settles. projectReplay suppresses
                    // echoes already present in the latest durable snapshot.
                    current.filter((step) => step.type !== "user" || step.steeringKey),
                );
            }
            if (snapshot?.status === "awaiting_approval") {
                clearBufferedDeltas();
                setLiveSteps((current) =>
                    current.filter(
                        (step) =>
                            ![
                                "user",
                                "tool",
                                "tool_delta",
                                "answer_delta",
                                "approval",
                            ].includes(step.type),
                    ),
                );
            }
            setWorkspaceResults(
                Array.isArray(detail.workspaceResults)
                    ? detail.workspaceResults
                    : [],
            );
            setMessages(
                collapsePlanUpdates(
                    restorePlanMessage(
                        restoreProgressOrder(
                            restoreResultMessages(detail.messages, detail.workspaceResults, snapshot?.id),
                        ),
                        snapshot,
                    ),
                ),
            );
            const status = snapshot?.status;
            if (status === "running") {
                updateRunning(true);
                if (runChanged) updateCancelling(false);
            } else if (
                status === "ready" ||
                status === "failed" ||
                status === "awaiting_approval"
            ) {
                updateRunning(false);
                updateCancelling(false);
            }
            if (status === "failed") {
                setErrorMessage(
                    snapshot?.errorMessage || t("blog.agentChat.failed"),
                );
            } else if (
                status === "ready" ||
                status === "awaiting_approval" ||
                (status === "running" && runChanged)
            ) {
                setErrorMessage(null);
            }
            if (clearLive && !runChanged)
                clearLiveState({ preserveImagePreviews: status === "failed" });
            return { runChanged, runVersion: nextRunVersion, status };
        },
        [
            beginRunGeneration,
            clearBufferedDeltas,
            clearLiveState,
            isCurrent,
            receivedSteeringKeysRef,
            runStartedAtRef,
            runVersionRef,
            thinkingStartedAtRef,
            syncSession,
            t,
            updateCancelling,
            updateRunning,
        ],
    );

    const refreshAfterClientError = useCallback(
        async (id, signal, fallbackMessage) => {
            try {
                const detail = await agentConversationService.get(id, {
                    _silent: true,
                    dedupe: false,
                    signal,
                });
                if (signal.aborted || !isCurrent(id)) return;
                const result = applySnapshot(id, detail, {
                    clearLive: detail?.conversation?.status !== "running",
                });
                if (result?.status === "ready")
                    setErrorMessage(fallbackMessage);
                if (result?.status === "running") return detail;
                setReconnecting(false);
            } catch (error) {
                if (signal.aborted || isAbortError(error) || !isCurrent(id))
                    return;
                setErrorMessage(fallbackMessage || error.message);
                if (!runVersionRef.current) {
                    clearLiveState();
                    updateRunning(false);
                    updateCancelling(false);
                    setConversation((current) =>
                        current ? { ...current, status: "ready" } : current,
                    );
                }
                setReconnecting(false);
            }
        },
        [
            applySnapshot,
            clearLiveState,
            isCurrent,
            runVersionRef,
            updateCancelling,
            updateRunning,
        ],
    );

    const loadApprovals = useCallback(
        async (id, signal) => {
            const items = await agentConversationService.listApprovals(id, {
                _silent: true,
                dedupe: false,
                signal,
            });
            if (!signal.aborted && isCurrent(id)) {
                setApprovals(
                    Array.isArray(items)
                        ? items.filter(
                              (approval) => approval?.status === "PENDING",
                          )
                        : [],
                );
            }
            return items;
        },
        [isCurrent],
    );

    useEffect(() => {
        const id = conversation?.id;
        if (!id || conversation?.status !== "awaiting_approval") {
            setApprovals([]);
            return undefined;
        }
        const controller = new AbortController();
        loadApprovals(id, controller.signal).catch((error) => {
            if (!controller.signal.aborted && isCurrent(id)) {
                setErrorMessage(
                    error.message || t("blog.agentChat.loadFailed"),
                );
            }
        });
        return () => controller.abort();
    }, [conversation?.id, conversation?.status, isCurrent, loadApprovals, t]);

    const refreshRequestRef = useRef(0);
    const refreshMessages = useCallback(
        async (id, config = {}) => {
            const epoch = streamEpochRef.current;
            const request = ++refreshRequestRef.current;
            const detail = await agentConversationService.get(id, {
                _silent: true,
                ...config,
            });
            if (
                config.signal?.aborted ||
                epoch !== streamEpochRef.current ||
                request !== refreshRequestRef.current ||
                (runningRef.current && runVersionRef.current == null)
            )
                return null;
            applySnapshot(id, detail, {
                clearLive: detail?.conversation?.status !== "running",
            });
            return detail;
        },
        [applySnapshot, runVersionRef, streamEpochRef],
    );

    /** Reconnect until the durable snapshot reaches ready/failed or the route changes. */
    const recoverConversation = useCallback(
        async (id, signal, initialDetail = null) => {
            let detail = initialDetail;
            let reconnectAttempt = 0;
            let epoch = streamEpochRef.current;
            const current = () =>
                !signal.aborted &&
                isCurrent(id) &&
                streamEpochRef.current === epoch;
            const read = () =>
                agentConversationService.get(id, {
                    _silent: true,
                    dedupe: false,
                    signal,
                });
            while (current()) {
                try {
                    detail = detail || (await read());
                    if (!current()) return;
                    const result = applySnapshot(id, detail);
                    if (!result) {
                        // A terminal cancel response is already authoritative. Never wait
                        // indefinitely for an older replica or replace the visible turn with it.
                        if (!runningRef.current) {
                            setReconnecting(false);
                            return;
                        }
                        // A lagging replica may still return the previous run after acceptance.
                        detail = null;
                        reconnectAttempt++;
                        setReconnecting(true);
                    } else if (result.status !== "running") {
                        if (
                            result.status === "ready" ||
                            result.status === "failed"
                        ) {
                            clearLiveState({
                                preserveImagePreviews:
                                    result.status === "failed",
                            });
                        }
                        setReconnecting(false);
                        return detail.conversation;
                    } else {
                        setReconnecting(reconnectAttempt > 0);
                        const streamEpoch = ++streamEpochRef.current;
                        epoch = streamEpoch;
                        try {
                            await agentConversationService.subscribeEvents(
                                id,
                                cursorRef.current || undefined,
                                (payload) => {
                                    if (!current() || streamEpoch !== epoch)
                                        return;
                                    if (reconnectAttempt > 0)
                                        setReconnecting(false);
                                    applyEvent(id, streamEpoch, payload, true);
                                },
                                {
                                    _silent: true,
                                    signal,
                                    params: { runVersion: result.runVersion },
                                },
                            );
                        } finally {
                            if (current()) epoch = ++streamEpochRef.current;
                        }
                        if (!current()) return;
                        detail = await read();
                        if (!current()) return;
                        if (
                            detail?.conversation?.status !== "running" ||
                            normalizeRunVersion(
                                detail.conversation.runVersion,
                            ) !== result.runVersion
                        ) {
                            reconnectAttempt = 0;
                            continue;
                        }
                        reconnectAttempt++;
                    }
                } catch (error) {
                    if (!current() || isAbortError(error)) return;
                    // /events returns 409 if a different run won between GET and subscribe.
                    if (
                        error?.status &&
                        error.status < 500 &&
                        error.status !== 409
                    ) {
                        const active = await refreshAfterClientError(
                            id,
                            signal,
                            error.message || t("blog.agentChat.loadFailed"),
                        );
                        if (!active || !current()) return;
                    }
                    detail = null;
                    reconnectAttempt++;
                    setReconnecting(true);
                }

                const delay = Math.min(
                    500 * 2 ** Math.max(0, reconnectAttempt - 1),
                    MAX_RECONNECT_DELAY_MS,
                );
                try {
                    await abortableDelay(delay, signal);
                } catch {
                    return;
                }
            }
        },
        [
            applyEvent,
            applySnapshot,
            clearLiveState,
            cursorRef,
            isCurrent,
            refreshAfterClientError,
            streamEpochRef,
            t,
        ],
    );

    const openConversation = useCallback(
        async (id, signal) => {
            try {
                const detail = await agentConversationService.get(id, {
                    _silent: true,
                    dedupe: false,
                    signal,
                });
                if (signal.aborted || !isCurrent(id)) return;
                const snapshotResult = applySnapshot(id, detail);
                if (!snapshotResult || signal.aborted || !isCurrent(id)) return;
                setLoading(false);
                if (detail?.conversation?.status === "running") {
                    const settled = await recoverConversation(
                        id,
                        signal,
                        detail,
                    );
                    if (!settled && !signal.aborted && isCurrent(id))
                        await loadSessions({ quiet: true });
                } else {
                    clearLiveState();
                }
            } catch (error) {
                if (!signal.aborted && !isAbortError(error) && isCurrent(id)) {
                    setConversation(
                        (current) => current ?? { id, status: "load_failed", loadErrorStatus: Number(error.status ?? error.response?.status) || null },
                    );
                    setErrorMessage(
                        error.message || t("blog.agentChat.loadFailed"),
                    );
                }
            } finally {
                if (!signal.aborted && isCurrent(id)) setLoading(false);
            }
        },
        [
            applySnapshot,
            clearLiveState,
            isCurrent,
            loadSessions,
            recoverConversation,
            t,
        ],
    );

    /** Send subsequent turns. New conversations are started by create() on the server. */
    const sendMessage = useCallback(
        async (
            content,
            {
                edit,
                onEditAccepted,
                displayUserMessage = true,
                firstSubmission = false,
                attachments = [],
                deepThinking: deepThinkingOverride,
            } = {},
        ) => {
            const id = activeIdRef.current;
            const text = content?.trim();
            if (
                !id ||
                !text ||
                runningRef.current ||
                creatingRef.current ||
                approvalLockRef.current
            )
                return false;

            turnControllerRef.current?.abort();
            const controller = new AbortController();
            turnControllerRef.current = controller;
            const previousVersion = runVersionRef.current;
            setReplayVersion(null);
            setFailedSubmission(null);
            beginRunGeneration(null, { clearLive: !firstSubmission });
            steeringRef.current = null;
            setSteering(false);
            const clientTurnId = crypto.randomUUID();
            let acknowledge;
            const accepted = new Promise((resolve) => {
                acknowledge = resolve;
            });
            clientTurnRef.current = { clientTurnId, accepted };
            cancelRequestRef.current += 1;
            updateCancelling(false);
            updateRunning(true);
            setConversation((current) =>
                current ? { ...current, status: "running" } : current,
            );
            markSessionRunning(id);
            // Rejected edits retain their editor; protocol-only quiz submissions
            // should never populate the text composer with raw JSON.
            const rememberDraft = () => {
                if (!edit && (displayUserMessage || firstSubmission)) {
                    setFailedSubmission({ id, content: text, attachments });
                }
            };
            const recoverSubmission = async (failure) => {
                const acceptedVersion = await accepted;
                const recovered = await recoverConversation(
                    id,
                    controller.signal,
                );
                if (controller.signal.aborted || !isCurrent(id)) return false;
                const unconfirmed =
                    !acceptedVersion &&
                    recovered &&
                    (recovered.clientTurnId
                        ? recovered.clientTurnId !== clientTurnId
                        : recovered.runVersion != null &&
                          Number(recovered.runVersion) <=
                              Number(previousVersion));
                if (unconfirmed) {
                    rememberDraft();
                    setErrorMessage(failure || t("blog.agentChat.sendFailed"));
                }
                if (!recovered) await loadSessions({ quiet: true });
                return !unconfirmed;
            };
            let edited = false;
            if (displayUserMessage && !edit) {
                pushStep({
                    type: "user",
                    content: text,
                    ...(attachments.length > 0 ? { attachments } : {}),
                });
            }

            try {
                const streamEpoch = ++streamEpochRef.current;
                try {
                    await agentConversationService.sendMessageStream(
                        id,
                        text,
                        attachments,
                        (payload) => {
                            if (
                                payload.event === "accepted" ||
                                payload.event === "started"
                            ) {
                                if (
                                    edit &&
                                    !edited &&
                                    isCurrent(id) &&
                                    streamEpochRef.current === streamEpoch
                                ) {
                                    edited = true;
                                    setMessages((current) => {
                                        const index = current.findIndex(
                                            (m) =>
                                                Number(m.id) === edit.messageId,
                                        );
                                        return index < 0
                                            ? current
                                            : current.slice(0, index);
                                    });
                                    setWorkspaceResults((current) =>
                                        current.filter(
                                            (item) =>
                                                item.runVersion <
                                                edit.anchorVersion,
                                        ),
                                    );
                                    pushStep({
                                        type: "user",
                                        content: text,
                                        attachments,
                                    });
                                    onEditAccepted?.();
                                }
                                const version = Number(
                                    payload.data?.runVersion,
                                );
                                if (
                                    Number.isSafeInteger(version) &&
                                    version > 0
                                )
                                    acknowledge(version);
                            }
                            applyEvent(id, streamEpoch, payload);
                        },
                        {
                            _silent: true,
                            signal: controller.signal,
                            clientTurnId,
                            ...(edit && {
                                edit: {
                                    messageId: edit.messageId,
                                    version: edit.version,
                                },
                            }),
                        },
                        deepThinkingOverride ?? deepThinkingRef.current,
                    );
                } finally {
                    acknowledge(null);
                    if (streamEpochRef.current === streamEpoch)
                        streamEpochRef.current += 1;
                }
                if (controller.signal.aborted || !isCurrent(id)) return false;
                return await recoverSubmission();
            } catch (error) {
                if (
                    controller.signal.aborted ||
                    isAbortError(error) ||
                    !isCurrent(id)
                )
                    return false;
                if (error?.status && error.status < 500) {
                    rememberDraft();
                    setErrorMessage(
                        error.message || t("blog.agentChat.sendFailed"),
                    );
                    const active = await refreshAfterClientError(
                        id,
                        controller.signal,
                        error.message || t("blog.agentChat.sendFailed"),
                    );
                    if (active && !controller.signal.aborted && isCurrent(id)) {
                        clearLiveState();
                        await recoverConversation(
                            id,
                            controller.signal,
                            active,
                        );
                    }
                    return false;
                }
                setReconnecting(true);
                return await recoverSubmission(error.message);
            } finally {
                if (turnControllerRef.current === controller)
                    turnControllerRef.current = null;
            }
        },
        [
            applyEvent,
            beginRunGeneration,
            clearLiveState,
            isCurrent,
            loadSessions,
            markSessionRunning,
            pushStep,
            recoverConversation,
            refreshAfterClientError,
            runVersionRef,
            streamEpochRef,
            t,
            updateCancelling,
            updateRunning,
        ],
    );

    const steerMessage = useCallback(async (instruction) => {
        const id = activeIdRef.current;
        const turn = runVersionRef.current || clientTurnRef.current?.clientTurnId;
        const last = steeringRef.current;
        if (!id || !runningRef.current || cancellingRef.current ||
            (last?.pending && last.id === id && last.turn === turn)) return false;
        const key = last?.id === id && last.turn === turn && last.instruction === instruction
            ? last.key : crypto.randomUUID();
        // The failed request may have been confirmed on the event stream since the error.
        if (receivedSteeringKeysRef.current.has(key)) {
            steeringRef.current = null;
            return true;
        }
        const request = { id, turn, instruction, key, pending: true };
        const current = () => isCurrent(id) && steeringRef.current === request;
        steeringRef.current = request;
        setSteering(true);
        pushStep({ type: "user", content: instruction, steeringKey: key });
        try {
            const version = Number(runVersionRef.current || await clientTurnRef.current?.accepted);
            if (!current()) return false;
            if (!version || Number(runVersionRef.current) !== version || cancellingRef.current || !runningRef.current)
                throw new Error(t("blog.agentChat.steerFailed"));
            request.turn = runVersionRef.current;
            const ack = await agentConversationService.steer(id, {
                instruction, runVersion: version, clientTurnId: key,
            });
            if (!current()) return false;
            if (Number(ack?.runVersion) !== version || !(Number(ack?.id) > 0))
                throw new Error(t("blog.agentChat.steerFailed"));
            steeringRef.current = null;
            if (Number(runVersionRef.current) !== version) return false;
            const applied = appliedSteeringRef.current >= ack.id;
            setLiveSteps((steps) => steps.map((step) => step.steeringKey === key
                ? { ...step, steeringId: Number(ack.id), applied } : step));
            return true;
        } catch (error) {
            if (!current()) return false;
            // A replay or snapshot is authoritative even if the POST response was lost.
            if (receivedSteeringKeysRef.current.has(key)) {
                steeringRef.current = null;
                return true;
            }
            setLiveSteps((steps) => steps.filter((step) => step.steeringKey !== key));
            throw error;
        } finally {
            request.pending = false;
            if (!steeringRef.current || steeringRef.current === request) setSteering(false);
        }
    }, [appliedSteeringRef, isCurrent, pushStep, receivedSteeringKeysRef, runVersionRef, t]);

    const cancelTurn = useCallback(async () => {
        const id = activeIdRef.current;
        if (!id || !runningRef.current || cancellingRef.current) return;
        const cancelRequest = ++cancelRequestRef.current;
        updateCancelling(true);
        try {
            const version = Number(runVersionRef.current);
            const pending = clientTurnRef.current;
            const target =
                version > 0
                    ? { runVersion: version }
                    : { clientTurnId: pending?.clientTurnId };
            if (!target.runVersion && !target.clientTurnId)
                throw new Error(t("blog.agentChat.stopFailed"));
            const stop = (identity) =>
                agentConversationService.cancel(id, identity, {
                    _silent: true,
                    dedupe: false,
                    _skipRetry: true,
                });
            let cancelledConversation;
            try {
                cancelledConversation = await stop(target);
            } catch (error) {
                // The stop may have reached D1 before the original POST. Retry only
                // after that exact stream acknowledges, never against a new snapshot.
                if (error?.status !== 409 || !target.clientTurnId) throw error;
                const acceptedVersion = await pending.accepted;
                if (
                    !isCurrent(id) ||
                    cancelRequestRef.current !== cancelRequest
                )
                    return;
                if (!acceptedVersion) throw error;
                cancelledConversation = await stop({
                    ...target,
                    runVersion: acceptedVersion,
                });
            }
            if (!isCurrent(id) || cancelRequestRef.current !== cancelRequest)
                return;

            if (cancelledConversation?.status === "running") {
                if (Number(cancelledConversation.cancelRequested) !== 1) {
                    setErrorMessage(t("blog.agentChat.stopFailed"));
                    updateCancelling(false);
                }
                return;
            }

            if (cancelledConversation?.status) {
                setConversation((current) =>
                    current && String(current.id) === id
                        ? { ...current, ...cancelledConversation }
                        : current,
                );
                updateRunning(false);
                updateCancelling(false);
            }
        } catch (error) {
            if (
                isCurrent(id) &&
                cancelRequestRef.current === cancelRequest &&
                !isAbortError(error)
            ) {
                updateCancelling(false);
                if (runningRef.current) {
                    setErrorMessage(
                        error.message || t("blog.agentChat.stopFailed"),
                    );
                }
            }
        }
    }, [isCurrent, runVersionRef, t, updateCancelling, updateRunning]);

    const decideApproval = useCallback(
        async (
            approvalId,
            approved,
            reason = "",
            location = null,
            localPublishResult = null,
        ) => {
            const id = activeIdRef.current;
            if (!id || !approvalId || approvalLockRef.current) return null;
            const route = routeControllerRef.current;
            approvalLockRef.current = true;
            setDecidingApprovalId(approvalId);
            try {
                const decision = await agentConversationService.decideApproval(
                    id,
                    approvalId,
                    approved,
                    reason,
                    location,
                    { _silent: true, dedupe: false },
                    localPublishResult,
                );
                const detail = await agentConversationService.get(id, {
                    _silent: true,
                    dedupe: false,
                });
                if (
                    route !== routeControllerRef.current ||
                    route?.signal.aborted ||
                    !isCurrent(id)
                )
                    return null;
                if (
                    !applySnapshot(id, detail, {
                        clearLive: detail?.conversation?.status !== "running",
                    })
                )
                    return null;
                // The resumed subscription now owns this run, even if the original
                // POST stream has not closed yet.
                turnControllerRef.current?.abort();
                streamEpochRef.current++;
                if (
                    route === routeControllerRef.current &&
                    isCurrent(id) &&
                    detail?.conversation?.status === "running" &&
                    routeControllerRef.current &&
                    !routeControllerRef.current.signal.aborted
                ) {
                    updateRunning(true);
                    void recoverConversation(
                        id,
                        routeControllerRef.current.signal,
                        detail,
                    );
                }
                return decision;
            } finally {
                if (route === routeControllerRef.current) {
                    approvalLockRef.current = false;
                    setDecidingApprovalId(null);
                }
            }
        },
        [
            isCurrent,
            applySnapshot,
            recoverConversation,
            streamEpochRef,
            updateRunning,
        ],
    );

    /** 创建会话壳；首条消息在会话快照就绪后经 /messages/stream 发送，与后续轮次共用同一流式接口。 */
    const createConversation = useCallback(
        async (content, attachments = []) => {
            const text = content?.trim();
            if (!text) throw new Error(t("blog.agentChat.inputRequired"));
            if (creatingRef.current) return null;

            creatingRef.current = true;
            setCreating(true);
            setErrorMessage(null);

            createControllerRef.current?.abort();
            const controller = new AbortController();
            const sourceId = activeIdRef.current;
            createControllerRef.current = controller;
            try {
                const detail = await agentConversationService.create(text, {
                    ...(projectId
                        ? { projectId, requestId: crypto.randomUUID() }
                        : {}),
                    dedupe: false,
                    _silent: true,
                    signal: controller.signal,
                });
                if (
                    controller.signal.aborted ||
                    !isCurrent(sourceId) ||
                    createControllerRef.current !== controller
                )
                    return null;
                if (draftProjectRef.current !== projectId) return null;
                if (projectId && detail?.conversation?.projectId !== projectId)
                    throw new Error(t("workspace.projects.failed"));
                const id = detail?.conversation?.id;
                if (id) {
                    pushStep({
                        type: "user",
                        content: text,
                        ...(attachments.length > 0 ? { attachments } : {}),
                    });
                    prependSession(detail.conversation);
                    pendingFirstMessageRef.current = {
                        id: String(id),
                        text,
                        attachments,
                        detail,
                        routeInitialized: false,
                        sent: false,
                    };
                }
                return detail;
            } catch (error) {
                if (
                    controller.signal.aborted ||
                    !isCurrent(sourceId) ||
                    createControllerRef.current !== controller ||
                    isAbortError(error)
                )
                    return null;
                setErrorMessage(
                    error.message || t("blog.agentChat.sendFailed"),
                );
                clearLiveState();
                throw error;
            } finally {
                if (createControllerRef.current === controller) {
                    createControllerRef.current = null;
                    creatingRef.current = false;
                    setCreating(false);
                }
            }
        },
        [clearLiveState, isCurrent, prependSession, projectId, pushStep, t],
    );

    const reset = useCallback(() => {
        beginRunGeneration();
        steeringRef.current = null;
        setSteering(false);
        cancelRequestRef.current += 1;
        updateCancelling(false);
        pendingFirstMessageRef.current = null;
        setFailedSubmission(null);
        setReplayVersion(null);
        routeControllerRef.current?.abort();
        turnControllerRef.current?.abort();
        createControllerRef.current?.abort();
        setConversation(null);
        setMessages([]);
        setWorkspaceResults([]);
        setLoading(false);
        updateRunning(false);
        setReconnecting(false);
        setErrorMessage(null);
    }, [beginRunGeneration, updateCancelling, updateRunning]);

    useEffect(() => {
        const id = asId(conversationId);
        let pending = pendingFirstMessageRef.current;
        if (pending && pending.id !== id) {
            pendingFirstMessageRef.current = null;
            pending = null;
        }
        const isNewlyCreated = Boolean(id && pending?.id === id);

        // React StrictMode may replay this effect. Keep the optimistic conversation
        // intact and do not start a competing recovery request for the same shell.
        if (isNewlyCreated && pending.routeInitialized) return undefined;
        if (isNewlyCreated) pending.routeInitialized = true;
        createControllerRef.current?.abort();
        createControllerRef.current = null;
        creatingRef.current = false;
        setCreating(false);

        beginRunGeneration(null, { clearLive: !isNewlyCreated });
        steeringRef.current = null;
        setSteering(false);
        approvalLockRef.current = false;
        setDecidingApprovalId(null);
        clientTurnRef.current = null;
        setReplayVersion(null);
        setFailedSubmission(null);
        cancelRequestRef.current += 1;
        updateCancelling(false);
        routeControllerRef.current?.abort();
        turnControllerRef.current?.abort();
        activeIdRef.current = id;
        setReconnecting(false);
        updateRunning(false);

        if (!routeEnabled || !id) {
            setConversation(null);
            setMessages([]);
            setWorkspaceResults([]);
            setLoading(false);
            return undefined;
        }

        // 切换会话时重置消息列表，触发即时骨架屏加载，消除响应滞后感。
        setConversation(null);
        const controller = new AbortController();
        routeControllerRef.current = controller;
        if (isNewlyCreated && pending?.detail) {
            applySnapshot(id, pending.detail);
            setLoading(false);
            return undefined;
        }
        setMessages([]);
        setWorkspaceResults([]);
        setLoading(true);
        openConversation(id, controller.signal);
        return () => {
            streamEpochRef.current += 1;
            controller.abort();
        };
    }, [
        applySnapshot,
        beginRunGeneration,
        conversationId,
        projectId,
        routeEnabled,
        openAttempt,
        openConversation,
        streamEpochRef,
        updateCancelling,
        updateRunning,
    ]);

    // 新会话首条消息在快照就绪后经 /messages/stream 发送，避免首轮走 /events 恢复而整体一次性出现。
    useEffect(() => {
        const pending = pendingFirstMessageRef.current;
        const convId = activeIdRef.current;
        if (!pending || pending.sent || !convId || loading || !conversation)
            return;
        if (pending.id !== convId || String(conversation.id) !== convId) return;
        if (conversation.status === "running") return;
        pending.sent = true;
        sendMessage(pending.text, {
            displayUserMessage: false,
            firstSubmission: true,
            attachments: pending.attachments,
        });
    }, [loading, conversation, sendMessage]);

    // 已读时机：正在看的会话不在执行中（打开旧会话，或在本会话里看到这一轮收口）。
    useEffect(() => {
        const id = activeIdRef.current;
        if (!id || !conversation || String(conversation.id) !== id) return;
        if (conversation.status === "running" || !conversation.unread) return;
        const key = `${id}:${conversation.lastCompletedAt ?? ""}`;
        if (readReportedRef.current.has(key)) return;
        readReportedRef.current.add(key);
        setConversation((current) =>
            current && String(current.id) === id
                ? { ...current, unread: false }
                : current,
        );
        markConversationRead(id).then((ok) => {
            if (!ok) readReportedRef.current.delete(key);
        });
    }, [conversation, markConversationRead]);

    useEffect(
        () => () => {
            streamEpochRef.current += 1;
            routeControllerRef.current?.abort();
            turnControllerRef.current?.abort();
            createControllerRef.current?.abort();
        },
        [streamEpochRef],
    );

    const moveConversation = useCallback(
        async (session, to) => {
            const updated = await agentConversationService.moveProject(
                session.id,
                session.projectId ?? null,
                to,
            );
            if (
                String(updated?.id) !== String(session.id) ||
                updated.projectId !== to
            )
                throw new Error(t("workspace.projects.failed"));
            setConversation((current) =>
                String(current?.id) === String(session.id)
                    ? { ...current, projectId: to }
                    : current,
            );
            prependSession({ ...session, ...updated, projectId: to });
        },
        [prependSession, t],
    );

    const renameConversation = useCallback(
        async (id, title) => {
            const updated = await agentConversationService.rename(id, title, {
                _silent: true,
                dedupe: false,
            });
            const nextTitle = updated?.title ?? title;
            setConversation((current) =>
                String(current?.id) === String(id)
                    ? { ...current, title: nextTitle }
                    : current,
            );
            syncSession({ id, ...(updated || {}), title: nextTitle });
            return updated;
        },
        [syncSession],
    );

    // Do not replace the source snapshot until the branch's first turn is accepted.
    // Keep the same identity across a lost fork/submit response, never resend on recovery.
    const editIntentRef = useRef(null);
    const forkConversation = useCallback(
        async (messageId, text, attachments) => {
            const id = activeIdRef.current;
            if (
                !id ||
                !Number.isSafeInteger(messageId) ||
                messageId <= 0 ||
                creatingRef.current ||
                runningRef.current
            )
                return null;
            const previous = editIntentRef.current;
            if (
                previous?.id !== id ||
                previous.messageId !== messageId ||
                previous.text !== text
            ) {
                editIntentRef.current = {
                    id,
                    messageId,
                    text,
                    key: crypto.randomUUID(),
                };
            }
            const { key } = editIntentRef.current;
            const controller = new AbortController();
            const config = { _silent: true, signal: controller.signal };
            const epoch = streamEpochRef.current;
            const current = () =>
                !controller.signal.aborted &&
                isCurrent(id) &&
                streamEpochRef.current === epoch;
            createControllerRef.current = controller;
            creatingRef.current = true;
            setCreating(true);
            try {
                const detail = await agentConversationService.fork(
                    id,
                    messageId,
                    key,
                    text,
                    config,
                );
                const branch = detail?.conversation;
                if (!current() || !branch?.id) return null;
                if (branch.clientTurnId !== key) {
                    await new Promise((resolve, reject) => {
                        // The branch will recover via its own cursor. Keep the initiating
                        // stream alive for inline Workers but never feed it to the source UI.
                        agentConversationService
                            .sendMessageStream(
                                branch.id,
                                text,
                                attachments,
                                ({ event }) => {
                                    if (
                                        event === "accepted" ||
                                        event === "started"
                                    )
                                        resolve();
                                },
                                { ...config, clientTurnId: key },
                                deepThinkingRef.current,
                            )
                            .then(
                                () =>
                                    reject(
                                        new Error(
                                            t("blog.agentChat.sendFailed"),
                                        ),
                                    ),
                                reject,
                            );
                    });
                }
                if (!current()) return null;
                editIntentRef.current = null;
                prependSession(branch);
                return branch.id;
            } catch (error) {
                if (current() && !isAbortError(error)) throw error;
                return null;
            } finally {
                if (createControllerRef.current === controller) {
                    createControllerRef.current = null;
                    creatingRef.current = false;
                    setCreating(false);
                }
            }
        },
        [isCurrent, prependSession, streamEpochRef, t],
    );

    const replayRows = useMemo(
        () =>
            replayVersion == null
                ? []
                : messages.filter(
                      (row) => String(row.runVersion) === replayVersion,
                  ),
        [messages, replayVersion],
    );
    const projected = useMemo(
        () => projectReplay(replayRows, liveSteps, thoughtDurations),
        [replayRows, liveSteps, thoughtDurations],
    );
    // A live plan supersedes the stored plan, but retains its timeline position.
    const livePlan = liveSteps.find((step) => step.type === "plan");
    const storedPlan =
        livePlan && replayRows.find((row) => row.kind === "plan");
    const displayMessages = useMemo(() => {
        if (!storedPlan && (!running || !replayVersion)) return messages;
        return messages.map((row) => {
            if (row === storedPlan) return { ...row, content: JSON.stringify(livePlan.items) };
            if (running && String(row.runVersion) === replayVersion && steeringRow(row))
                return { ...row, steeringId: Number(row.id), applied: Number(row.id) <= appliedSteeringId };
            return row;
        });
    }, [storedPlan, livePlan, messages, running, replayVersion, appliedSteeringId]);
    // On reload SSE can replay obsolete tokens before the corresponding reset.
    // Never display them below a correction that has already been accepted.
    const awaitingSteering = running && (
        replayRows.some((row) => steeringRow(row) && Number(row.id) > appliedSteeringId) ||
        liveSteps.some((step) => step.steeringId > appliedSteeringId)
    );
    const displaySteps = useMemo(
        () =>
            storedPlan || awaitingSteering
                ? projected.steps.filter((step) =>
                    !(storedPlan && step === livePlan) &&
                    !(awaitingSteering && ["answer", "answer_delta"].includes(step.type)))
                : projected.steps,
        [storedPlan, livePlan, projected.steps, awaitingSteering],
    );

    return {
        answerGeneration: `${routeConversationId}:${answerGeneration}:${appliedSteeringId}`,
        moveConversation,
        renameConversation,
        forkConversation,
        sessions,
        sessionsLoading,
        sessionsHasMore,
        sessionsLoadingMore,
        sessionsLoadError,
        sessionsLoadMoreError,
        conversation,
        messages: displayMessages,
        workspaceResults,
        loading,
        creating,
        running,
        cancelling,
        approvals,
        decidingApprovalId,
        reconnecting,
        errorMessage,
        failedSubmission,
        liveSteps: displaySteps,
        queued,
        activityTitle,
        thoughtDurations: projected.durations,
        thinkingStartedAt:
            thinkingStartedAtRef.current ?? runStartedAtRef.current,
        deepThinking,
        setDeepThinking,
        loadSessions,
        loadMoreSessions,
        openConversation,
        retryOpen: () => setOpenAttempt((value) => value + 1),
        sendMessage,
        steerMessage,
        steering,
        cancelTurn,
        decideApproval,
        createConversation,
        setConversationPinned,
        markConversationRead,
        reset,
        refreshMessages,
    };
};

// Keep the historical import path stable while the pure formatters live outside the Hook.
export { toolCallSummary, compactToolResult } from "../utils/toolMessages";
