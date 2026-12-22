import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { mergeLiveTraces } from "../components/agentTrace";
import { agentConversationService as service } from "../services/agentConversationService";
import { useAgentConversation } from "./useAgentConversation";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: key => key }) }));
vi.mock("../services/agentConversationService", () => ({
    agentConversationService: {
        rename: vi.fn(), create: vi.fn(), get: vi.fn(), list: vi.fn(), sendMessageStream: vi.fn(), subscribeEvents: vi.fn(),
        listApprovals: vi.fn(), cancel: vi.fn(), decideApproval: vi.fn(),
    },
    parseToolPayload: () => null,
}));

const snapshot = (status, runVersion, messages = [], id = 42) => ({ conversation: { id, status, runVersion }, messages });
const question = (runVersion, content = `Q${runVersion}`) => ({ id: runVersion * 10, role: "user", kind: "message", runVersion, content });
const answer = runVersion => ({ id: runVersion * 10 + 1, role: "assistant", kind: "answer", runVersion, content: `A${runVersion}` });
const rows = result => [...result.current.messages, ...mergeLiveTraces(result.current.liveSteps)].map(x => x.content || x.type);
const pending = () => new Promise(() => {});

beforeEach(() => {
    vi.resetAllMocks();
    service.list.mockResolvedValue([]);
    service.subscribeEvents.mockImplementation(pending);
    service.listApprovals.mockResolvedValue([]);
    service.get.mockResolvedValueOnce(snapshot("ready", 1));
});
async function open() {
    const hook = renderHook(id => useAgentConversation({ conversationId: id }), { initialProps: "42" });
    await waitFor(() => expect(hook.result.current.loading).toBe(false));
    return hook;
}
async function start() {
    let emit, finish;
    service.sendMessageStream.mockImplementation((id, text, attachments, callback) => new Promise(resolve => {
        emit = callback;
        finish = resolve;
    }));
    const hook = await open();
    act(() => { void hook.result.current.sendMessage("Q2"); });
    act(() => emit({ event: "accepted", data: { runVersion: 2 } }));
    return { ...hook, emit, finish };
}

it("retires only the submitted echo, retaining identical questions from separate turns", async () => {
    const { result, finish } = await start();
    service.get.mockResolvedValueOnce(snapshot("running", 2, [question(1, "Q2"), answer(1), question(2),
        { ...answer(2), kind: "thought", content: "thinking" }]));
    await act(async () => finish());
    expect(rows(result)).toEqual(["Q2", "A1", "Q2", "thinking"]);
});

it("coalesces 1000 progress ticks without losing the question or the tool start", async () => {
    const { result, emit } = await start();
    const data = { tool: "run_python", invocationId: "a" };
    act(() => {
        emit({ id: 1, event: "tool_start", data });
        for (let id = 2; id <= 1001; id++) emit({ id, event: "tool_progress", data: { ...data, progress: id / 10 } });
    });
    expect(rows(result)).toEqual(["Q2", "trace"]);
    expect(result.current.liveSteps.map(s => s.phase || s.type)).toEqual(["user", "start", "progress"]);
});

it("does not concatenate answers when recovery encounters a newer run", async () => {
    const { result, emit, finish } = await start();
    act(() => emit({ event: "answer_delta", data: "A2", id: 1 }));
    await waitFor(() => expect(rows(result)).toContain("A2"));
    service.get.mockResolvedValueOnce(snapshot("running", 3, [question(2), answer(2), question(3)]));
    await act(async () => finish());
    const [, cursor, replay, config] = service.subscribeEvents.mock.calls.at(-1);
    expect(config.params.runVersion).toBe("3");
    expect(cursor).toBeUndefined();
    act(() => {
        emit({ event: "answer_delta", id: 9, data: "late" });
        replay({ event: "answer_delta", id: 2, data: "A3" });
    });
    await waitFor(() => expect(rows(result)).toEqual(["Q2", "A2", "Q3", "A3"]));
});

it("retains a send rejection after restoring a ready snapshot", async () => {
    const { result } = await open();
    service.get.mockResolvedValueOnce(snapshot("ready", 1));
    service.sendMessageStream.mockRejectedValueOnce(Object.assign(new Error("rejected"), { status: 400 }));
    await act(async () => { expect(await result.current.sendMessage("Q2")).toBe(false); });
    expect(result.current.errorMessage).toBe("rejected");
    expect(result.current.running).toBe(false);
});

it("keeps submission locked between the complete event and durable handoff", async () => {
    const { result, emit, finish } = await start();
    act(() => emit({ id: 1, event: "complete", data: {} }));
    await act(async () => { expect(await result.current.sendMessage("duplicate")).toBe(false); });
    expect(service.sendMessageStream).toHaveBeenCalledTimes(1);
    service.get.mockResolvedValueOnce(snapshot("ready", 2, [question(2), answer(2)]));
    await act(async () => finish());
    expect(rows(result)).toEqual(["Q2", "A2"]);
    expect(result.current.running).toBe(false);
});

it("ignores a late refresh even after returning to the same conversation", async () => {
    const { result, rerender } = await open();
    let resolve;
    service.get.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
    const old = result.current.refreshMessages("42");
    service.get.mockResolvedValueOnce(snapshot("ready", 1, [question(1)], 43));
    rerender("43");
    await waitFor(() => expect(result.current.conversation?.id).toBe(43));
    service.get.mockResolvedValueOnce(snapshot("ready", 1, [question(1), answer(1)]));
    rerender("42");
    await waitFor(() => expect(rows(result)).toEqual(["Q1", "A1"]));
    await act(async () => { resolve(snapshot("ready", 1)); await old; });
    expect(rows(result)).toEqual(["Q1", "A1"]);
});

it("deduplicates only this run's replayed thought, plan and completed image tool", async () => {
    const { result, emit, finish } = await start();
    const image = { invocationId: "reused", tool: "image_generate", result: { url: "https://example.test/a.png" } };
    const stored = { id: 12, runVersion: 1, kind: "tool_result", role: "tool", content: JSON.stringify(image) };
    const current = [question(1), stored, question(2), { ...answer(2), kind: "thought", content: "thinking" },
        { ...answer(2), id: 22, kind: "plan", content: "[]" }];
    service.get.mockResolvedValueOnce(snapshot("running", 2, current));
    await act(async () => finish());
    const replay = service.subscribeEvents.mock.calls.at(-1)[2];
    act(() => {
        replay({ id: 1, event: "thought", data: "thinking" });
        replay({ id: 2, event: "thought", data: "thinking" });
        replay({ id: 3, event: "tool_result", data: image });
        replay({ id: 4, event: "plan", data: [{ title: "updated" }] });
        emit({ id: 6, event: "thought", data: "late" });
    });
    expect(result.current.liveSteps.map(s => s.type)).toEqual(["thought", "tool"]);
    expect(result.current.messages.at(-1).content).toContain("updated");
    service.get.mockResolvedValueOnce(snapshot("running", 2, [...current, { ...stored, id: 23, runVersion: 2 }]));
    await act(async () => { await result.current.refreshMessages("42"); });
    expect(result.current.liveSteps.map(s => s.type)).toEqual(["thought"]);
});

it("re-reads and subscribes to the new run if the events endpoint returns 409", async () => {
    const { result, finish } = await start();
    service.get.mockResolvedValueOnce(snapshot("running", 2, [question(2)]))
        .mockResolvedValueOnce(snapshot("running", 3, [question(2), answer(2), question(3)]));
    service.subscribeEvents.mockRejectedValueOnce(Object.assign(new Error("replaced"), { status: 409 }));
    await act(async () => finish());
    await waitFor(() => expect(service.subscribeEvents).toHaveBeenCalledTimes(2), { timeout: 2500 });
    expect(service.subscribeEvents.mock.calls.at(-1)[3].params.runVersion).toBe("3");
    expect(rows(result)).toEqual(["Q2", "A2", "Q3"]);
});

it("preserves retry content on a failed POST without an acknowledged turn", async () => {
    const { result } = await open();
    service.get.mockResolvedValueOnce(snapshot("ready", 1));
    service.sendMessageStream.mockRejectedValueOnce(new Error("offline"));
    const attachments = [{ url: "https://example.test/a.png" }];
    await act(async () => { expect(await result.current.sendMessage("Q2", { attachments })).toBe(false); });
    expect(result.current.failedSubmission).toEqual({ id: "42", content: "Q2", attachments });
    expect(result.current.errorMessage).toBe("offline");
});

it("does not offer a duplicate retry for a committed POST whose response was lost", async () => {
    const { result } = await open();
    service.sendMessageStream.mockImplementationOnce(async (id, text, files, callback, config) => {
        service.get.mockResolvedValueOnce({ messages: [question(2), answer(2)],
            conversation: { id: 42, runVersion: 2, status: "ready", clientTurnId: config.clientTurnId } });
        throw new Error("offline");
    });
    await act(async () => { expect(await result.current.sendMessage("Q2")).toBe(true); });
    expect(result.current.failedSubmission).toBeNull();
    expect(rows(result)).toEqual(["Q2", "A2"]);
});

it("addresses a stop to the pending client turn before SSE acceptance", async () => {
    const { result } = await open();
    service.sendMessageStream.mockImplementationOnce(pending);
    service.cancel.mockResolvedValueOnce({ status: "running", cancelRequested: 1 });
    act(() => { void result.current.sendMessage("Q2"); });
    await act(async () => { await result.current.cancelTurn(); });
    const { clientTurnId } = service.sendMessageStream.mock.calls[0][4];
    expect(clientTurnId).toEqual(expect.any(String));
    expect(service.cancel).toHaveBeenCalledWith("42", { clientTurnId }, expect.any(Object));
    expect(result.current.cancelling).toBe(true);
});


it("keeps the original branch when a versioned edit is rejected", async () => {
    const original = snapshot("ready", 1, [question(1), answer(1)]);
    service.get.mockReset().mockResolvedValue(original);
    const { result } = await open();
    service.sendMessageStream.mockRejectedValueOnce(Object.assign(new Error("conflict"), { status: 409 }));
    const onEditAccepted = vi.fn();
    await act(async () => {
        await result.current.sendMessage("edited", { edit: { messageId: 10, version: 1, anchorVersion: 1 }, onEditAccepted });
    });
    expect(service.sendMessageStream.mock.calls[0][4].edit).toEqual({ messageId: 10, version: 1 });
    expect(onEditAccepted).not.toHaveBeenCalled();
    expect(rows(result)).toEqual(["Q1", "A1"]);
    expect(result.current.failedSubmission).toBeNull();
});

it("ignores a pending create response after the reader enters a different chat", async () => {
    const { result, rerender } = renderHook(id => useAgentConversation({ conversationId: id }), { initialProps: null });
    let finish, request;
    service.create.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    act(() => { request = result.current.createConversation("old"); });
    rerender("42");
    await waitFor(() => expect(result.current.conversation?.id).toBe(42));
    await act(async () => { finish(snapshot("ready", 0, [], 43)); expect(await request).toBeNull(); });
    expect(rows(result)).toEqual([]);
    expect(service.sendMessageStream).not.toHaveBeenCalled();
});

it("recovers a failed initial load without creating a question", async () => {
    service.get.mockReset().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(snapshot("ready", 1, [question(1)]));
    const { result } = await open();
    expect(result.current.conversation.status).toBe("load_failed");
    expect(result.current.errorMessage).toBe("offline");
    act(() => result.current.retryOpen());
    await waitFor(() => expect(rows(result)).toEqual(["Q1"]));
    expect(result.current.errorMessage).toBeNull();
    expect(service.sendMessageStream).not.toHaveBeenCalled();
});

it("does not silently discard a submission when the stream ends without acceptance", async () => {
    const { result } = await open();
    service.get.mockResolvedValueOnce(snapshot("ready", 1));
    service.sendMessageStream.mockResolvedValueOnce(undefined);
    await act(async () => { expect(await result.current.sendMessage("Q2")).toBe(false); });
    expect(result.current.failedSubmission.content).toBe("Q2");
    expect(result.current.errorMessage).toBeTruthy();
});

it("corrects provisional text on a conflicting durable checkpoint", async () => {
    const { result, emit } = await start();
    act(() => emit({ event: "answer_preview", data: { text: "partial draft", offset: 0 } }));
    await waitFor(() => expect(rows(result)).toContain("partial draft"));
    act(() => emit({ id: 1, event: "answer_delta", data: "partial answer" }));
    await waitFor(() => expect(rows(result)).toEqual(["Q2", "partial answer"]));
});


it("does not roll back a newer run when a rename returns stale metadata", async () => {
    const { result } = await start();
    service.rename.mockResolvedValueOnce({ id: 42, title: "New title", status: "ready", runVersion: 1 });
    await act(async () => { await result.current.renameConversation("42", "New title"); });
    expect(result.current.conversation).toMatchObject({ title: "New title", status: "running" });
});

it("keeps the accepted turn visible while a stale ready snapshot catches up", async () => {
    const { result, finish } = await start();
    service.get.mockResolvedValueOnce(snapshot("ready", 1)).mockResolvedValueOnce(snapshot("ready", 2, [question(2), answer(2)]));
    await act(async () => finish());
    expect(rows(result)).toEqual(["Q2"]);
    expect(result.current.running).toBe(true);
    await waitFor(() => expect(rows(result)).toEqual(["Q2", "A2"]), { timeout: 2500 });
    expect(result.current.reconnecting).toBe(false);
});


it("does not pause a resumed run when SSE replays its old approval", async () => {
    service.get.mockReset().mockResolvedValueOnce(snapshot("running", 2, [question(2)]));
    const { result } = await open();
    const replay = service.subscribeEvents.mock.calls[0][2];
    act(() => {
        replay({ id: 1, event: "tool_delta", data: { invocationId: "old", tool: "publish_post", delta: "draft" } });
        replay({ id: 2, event: "approval_required", data: { approvalId: 9 } });
        replay({ id: 3, event: "answer_delta", data: "approved answer" });
    });
    await waitFor(() => expect(rows(result)).toEqual(["Q2", "approved answer"]));
    expect(result.current.running).toBe(true);
    expect(result.current.conversation.status).toBe("running");
    expect(service.listApprovals).not.toHaveBeenCalled();
});

it("pauses on a new durable approval and resubscribes once after the decision", async () => {
    service.get.mockReset().mockResolvedValueOnce(snapshot("running", 2, [question(2)]));
    let close;
    service.subscribeEvents.mockImplementationOnce(() => new Promise(resolve => { close = resolve; }));
    const { result } = await open();
    service.get.mockResolvedValueOnce(snapshot("awaiting_approval", 2, [question(2)]));
    service.listApprovals.mockResolvedValueOnce([{ id: 8, status: "PENDING" }]);
    await act(async () => {
        service.subscribeEvents.mock.calls[0][2]({ id: 7, event: "approval_required", data: { approvalId: 8 } });
        close();
    });
    await waitFor(() => expect(result.current.approvals).toHaveLength(1));
    expect(result.current.running).toBe(false);
    service.get.mockResolvedValueOnce(snapshot("running", 2, [question(2)]));
    service.decideApproval.mockResolvedValueOnce({ id: 8 });
    await act(async () => { await Promise.all([result.current.decideApproval(8, true), result.current.decideApproval(8, true)]); });
    expect(service.decideApproval).toHaveBeenCalledTimes(1);
    expect(service.subscribeEvents).toHaveBeenCalledTimes(2);
    expect(service.subscribeEvents.mock.calls[1][1]).toBe(7);
    expect(result.current.running).toBe(true);
});
it("keeps one question through regeneration, stream start and snapshot recovery", async () => {
    service.get.mockReset().mockResolvedValueOnce(snapshot("ready", 1, [question(1), answer(1)]));
    const { result } = await open();
    let emit, finish;
    service.sendMessageStream.mockImplementationOnce((id, text, files, callback) => new Promise(resolve => {
        emit = callback;
        finish = resolve;
    }));
    act(() => { void result.current.sendMessage("Q1", { edit: { messageId: 10, version: 1, anchorVersion: 1 } }); });
    expect(rows(result)).toEqual(["Q1", "A1"]);
    act(() => {
        emit({ event: "accepted", data: { runVersion: 2 } });
        emit({ event: "started", data: { runVersion: 2 } });
    });
    expect(rows(result)).toEqual(["Q1"]);
    service.get.mockResolvedValueOnce(snapshot("ready", 2, [question(2, "Q1"), answer(2)]));
    await act(async () => finish());
    expect(rows(result)).toEqual(["Q1", "A2"]);
});
