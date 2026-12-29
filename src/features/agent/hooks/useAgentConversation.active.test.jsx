import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { agentConversationService } from "../services/agentConversationService.js";

vi.mock("react-i18next", () => ({
    useTranslation: () => ({ t: (key) => key }),
}));

vi.mock("../services/agentConversationService.js", () => ({
    agentConversationService: {
        create: vi.fn(),
        fork: vi.fn(),
        list: vi.fn(),
        get: vi.fn(),
        sendMessageStream: vi.fn(),
        subscribeEvents: vi.fn(),
        cancel: vi.fn(),
        steer: vi.fn(),
        listApprovals: vi.fn(() => Promise.resolve([])),
        decideApproval: vi.fn(),
        markRead: vi.fn(() => Promise.resolve(null)),
        pin: vi.fn(() => Promise.resolve(null)),
        unpin: vi.fn(() => Promise.resolve(null)),
    },
    parseToolPayload: (content) => {
        try {
            return content ? JSON.parse(content) : null;
        } catch {
            return null;
        }
    },
}));

const detail = (status = "ready", unread = false) => ({
    conversation: {
        id: 42,
        title: "chat",
        status,
        runVersion: 3,
        unread,
        updatedAt: "2026-12-16T00:00:00.000Z",
    },
    messages: [],
    workspaceResults: [],
});

beforeEach(() => {
    vi.clearAllMocks();
    agentConversationService.list.mockResolvedValue([]);
    agentConversationService.get.mockResolvedValue(detail());
    agentConversationService.listApprovals.mockResolvedValue([]);
});

describe("useAgentConversation active gate", () => {
    it.each([403, 404, 503])("preserves HTTP %s as a page load failure without creating an assistant message", async status => {
        agentConversationService.get.mockRejectedValueOnce(Object.assign(new Error("load failed"), { status }));
        const { useAgentConversation } = await import("./useAgentConversation.js");
        const { result } = renderHook(() => useAgentConversation({ conversationId: "42" }));
        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.conversation).toMatchObject({ id: "42", status: "load_failed", loadErrorStatus: status });
        expect(result.current.messages).toEqual([]);
        expect(agentConversationService.subscribeEvents).not.toHaveBeenCalled();
        expect(agentConversationService.markRead).not.toHaveBeenCalled();
    });

    it("opens no conversation detail while another workspace view is on screen", async () => {
        const { useAgentConversation } = await import("./useAgentConversation.js");
        const { result } = renderHook(() =>
            useAgentConversation({
                conversationId: "42",
                enabled: true,
                active: false,
            }),
        );
        await act(async () => {});
        // /app/42?view=images: the sidebar list may load, the open conversation must not.
        expect(agentConversationService.get).not.toHaveBeenCalled();
        expect(agentConversationService.subscribeEvents).not.toHaveBeenCalled();
        expect(agentConversationService.listApprovals).not.toHaveBeenCalled();
        expect(agentConversationService.markRead).not.toHaveBeenCalled();
        expect(result.current.loading).toBe(false);
        expect(result.current.conversation).toBeNull();
        expect(agentConversationService.list).toHaveBeenCalled();
    });

    it("drops the open conversation when leaving the chat and reloads it on return", async () => {
        const { useAgentConversation } = await import("./useAgentConversation.js");
        const { result, rerender } = renderHook(
            ({ active }) =>
                useAgentConversation({
                    conversationId: "42",
                    enabled: true,
                    active,
                }),
            { initialProps: { active: true } },
        );
        await waitFor(() =>
            expect(result.current.conversation?.id).toBe(42),
        );
        expect(agentConversationService.get).toHaveBeenCalledTimes(1);

        rerender({ active: false });
        await waitFor(() => expect(result.current.conversation).toBeNull());
        await act(async () => {});
        expect(agentConversationService.get).toHaveBeenCalledTimes(1);

        rerender({ active: true });
        await waitFor(() =>
            expect(result.current.conversation?.id).toBe(42),
        );
        expect(agentConversationService.get).toHaveBeenCalledTimes(2);
    });

    it("does not report a hidden conversation as read", async () => {
        agentConversationService.get.mockResolvedValue(detail("ready", true));
        const { useAgentConversation } = await import("./useAgentConversation.js");
        renderHook(() =>
            useAgentConversation({
                conversationId: "42",
                enabled: true,
                active: false,
            }),
        );
        await act(async () => {});
        expect(agentConversationService.markRead).not.toHaveBeenCalled();
    });
});

it("steers the current run once, retries with the same key and never starts a new turn", async () => {
    const { useAgentConversation } = await import("./useAgentConversation.js");
    agentConversationService.get.mockResolvedValue(detail("running"));
    agentConversationService.subscribeEvents.mockImplementation(() => new Promise(() => {}));
    agentConversationService.steer.mockRejectedValueOnce(new Error("network"))
        .mockResolvedValueOnce({ runVersion: 3, id: 10 });
    const { result } = renderHook(() => useAgentConversation({ conversationId: "42", enabled: true }));
    await waitFor(() => expect(agentConversationService.subscribeEvents).toHaveBeenCalled());
    await act(async () => {
        const first = result.current.steerMessage("shorter");
        expect(await result.current.steerMessage("shorter")).toBe(false);
        await expect(first).rejects.toThrow("network");
    });
    expect(result.current.steering).toBe(false);
    await act(async () => expect(await result.current.steerMessage("shorter")).toBe(true));
    const calls = agentConversationService.steer.mock.calls;
    expect(calls).toHaveLength(2);
    expect(calls[0]).toEqual(calls[1]);
    expect(calls[1]).toEqual(["42", { runVersion: 3, instruction: "shorter", clientTurnId: expect.any(String) }]);
    expect(result.current.liveSteps).toContainEqual(expect.objectContaining({ steeringId: 10, applied: false }));
    expect(agentConversationService.sendMessageStream).not.toHaveBeenCalled();
    expect(agentConversationService.cancel).not.toHaveBeenCalled();
});

const correction = (id, key, content) => ({
    id, runVersion: 3, role: "user", kind: "message", invocationId: `steer:${key}`, content,
});

async function resumeSteering(messages = []) {
    const { useAgentConversation } = await import("./useAgentConversation.js");
    agentConversationService.get.mockResolvedValue({ ...detail("running"), messages });
    let emit;
    agentConversationService.subscribeEvents.mockImplementation((_id, _cursor, listener) => {
        emit = listener;
        return new Promise(() => {});
    });
    const { result } = renderHook(() => useAgentConversation({ conversationId: "42", enabled: true }));
    await waitFor(() => expect(emit).toBeTypeOf("function"));
    return { result, emit };
}

it("rehydrates acknowledged corrections without showing stale answer chunks or duplicate echoes", async () => {
    const first = correction(10, "first", "Shorter");
    const second = correction(12, "second", "English");
    const { result, emit } = await resumeSteering([first, second]);
    expect(result.current.messages.map(row => row.applied)).toEqual([false, false]);
    act(() => {
        emit({ id: 1, event: "steering_applied", data: { messageId: 10, updates: [first] } });
        emit({ id: 2, event: "answer_delta", data: "superseded" });
        emit({ id: 3, event: "complete", data: {} });
    });
    expect(result.current.messages.map(row => row.applied)).toEqual([true, false]);
    expect(result.current.liveSteps).toEqual([]);
    act(() => {
        emit({ id: 4, event: "steering_applied", data: { messageId: 12, updates: [first, second] } });
        emit({ id: 5, event: "answer_delta", data: "revised" });
    });
    await waitFor(() => expect(result.current.liveSteps).toEqual([{ type: "answer_delta", content: "revised" }]));
    expect(result.current.messages.map(row => row.applied)).toEqual([true, true]);
});

it("treats a durable snapshot as confirmation when the POST response is lost", async () => {
    const { result, emit } = await resumeSteering();
    let reject;
    agentConversationService.steer.mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }));
    let pending;
    act(() => { pending = result.current.steerMessage("Shorter"); });
    const key = agentConversationService.steer.mock.calls[0][1].clientTurnId;
    const row = correction(10, key, "Shorter");
    expect(result.current.liveSteps).toHaveLength(1);
    agentConversationService.get.mockResolvedValue({ ...detail("running"), messages: [row] });
    await act(async () => { await result.current.refreshMessages("42"); });
    expect(result.current.liveSteps).toEqual([]);
    await act(async () => {
        reject(new Error("connection lost"));
        expect(await pending).toBe(true);
    });
    act(() => emit({ id: 3, event: "steering_applied", data: { messageId: 10, updates: [row] } }));
    expect(result.current.liveSteps).toEqual([]);
    expect(result.current.messages).toEqual([expect.objectContaining({ content: "Shorter", applied: true })]);
    expect(result.current.steering).toBe(false);
});

it("merges simultaneous cross-tab and optimistic corrections even when SSE arrives before the POST", async () => {
    const { result, emit } = await resumeSteering();
    let resolve;
    agentConversationService.steer.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
    let pending;
    act(() => { pending = result.current.steerMessage("Shorter"); });
    const key = agentConversationService.steer.mock.calls[0][1].clientTurnId;
    const updates = [correction(10, key, "Shorter"), correction(12, "other", "English")];
    act(() => emit({ id: 1, event: "steering_applied", data: { runVersion: 3, messageId: 12, updates } }));
    await act(async () => {
        resolve({ id: 10, runVersion: 3 });
        expect(await pending).toBe(true);
    });
    expect(result.current.liveSteps.map(step => [step.content, step.applied])).toEqual([["Shorter", true], ["English", true]]);
    agentConversationService.get.mockResolvedValue({ ...detail("running"), messages: updates });
    await act(async () => { await result.current.refreshMessages("42"); });
    expect(result.current.liveSteps).toEqual([]);
    expect(result.current.messages.map(row => row.content)).toEqual(["Shorter", "English"]);
});
