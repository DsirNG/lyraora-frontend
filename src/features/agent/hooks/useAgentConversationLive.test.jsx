import { act, renderHook, waitFor } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { useAgentConversationLive } from "./useAgentConversationLive";
import { getActiveImageGeneration } from "../utils/conversationState";

const preview = { tool: "image_generate", invocationId: "image-7-1",
    result: { url: "data:image/png;base64,YQ==", title: "Dog", storageStatus: "saving" } };

function useHarness() {
    const [steps, setLiveSteps] = useState([]);
    const live = useAgentConversationLive({ t: (key) => key, isCurrent: () => true,
        setConversation: vi.fn(), setErrorMessage: vi.fn(), setLiveSteps, updateRunning: vi.fn() });
    return { ...live, steps };
}

it("shows background acknowledgement only until execution starts or the turn changes", () => {
    const { result } = renderHook(useHarness);
    const emit = (event, data) => act(() => result.current.applyEvent("7", 0, { event, data }));
    emit("accepted", { runVersion: 1, background: true });
    expect(result.current.queued).toBe(true);
    expect(result.current.steps).toHaveLength(0);
    emit("started", { runVersion: 1 });
    expect(result.current.queued).toBe(false);
    emit("accepted", { runVersion: 2, background: true });
    act(() => result.current.beginRunGeneration(3, { clearLive: false }));
    expect(result.current.queued).toBe(false);
    emit("accepted", { runVersion: 2, background: true });
    expect(result.current.queued).toBe(false);
});

it("replaces transient activity on real work and clears it on a new turn", () => {
    const { result } = renderHook(useHarness);
    const emit = (id, event, data) => act(() => result.current.applyEvent("7", 0, { id, event, data }));
    emit(1, "started", { runVersion: 2 });
    const startedAt = result.current.thinkingStartedAtRef.current;
    emit(2, "activity_title", { title: "核对图表比例" });
    expect(result.current.activityTitle).toBe("核对图表比例");
    expect(result.current.thinkingStartedAtRef.current).toBe(startedAt);
    expect(result.current.steps).toEqual([]);
    emit(3, "commentary", { message: "检查了数据" });
    expect(result.current.activityTitle).toBe("");
    emit(4, "activity_title", { title: "检查封面" });
    act(() => result.current.beginRunGeneration(3, { clearLive: false }));
    emit(5, "activity_title", { title: "上个会话" });
    expect(result.current.activityTitle).toBe("");
});

it("retains distinct commentary, ignores replayed SSE IDs and displays string reviews", () => {
    const { result } = renderHook(useHarness);
    const emit = (id, event, data) => act(() => result.current.applyEvent("7", 0, {id, event, data}));
    emit(1, "commentary", { message: "Checking sources", eventAt: "2026-12-29T00:00:00Z" });
    emit(1, "commentary", { message: "Checking sources" });
    emit(2, "reflection", "Reviewing the layout");
    expect(result.current.steps.map(s => s.content)).toEqual(['{"message":"Checking sources"}', "Reviewing the layout"]);
});

describe("live image preview delivery", () => {
    it("shows preview before storage and replaces it when the persisted image arrives", () => {
        const { result } = renderHook(useHarness);
        act(() => {
            result.current.applyEvent("7", 0, { id: 1, event: "tool_start", data: preview });
            result.current.applyEvent("7", 0, { id: 0, event: "image_preview", data: preview });
            result.current.applyEvent("7", 0, { id: 2, event: "tool_progress", data: { ...preview, progress: 100 } });
        });
        expect(result.current.steps.some(step => step.type === "image_preview")).toBe(true);
        expect(getActiveImageGeneration(result.current.steps)).toBeNull();
        act(() => result.current.applyEvent("7", 0, { id: 3, event: "tool_result",
            data: { ...preview, result: { url: "https://cdn.example/dog.png", assetId: 192 } } }));
        expect(result.current.steps.some(step => step.type === "image_preview")).toBe(false);
        expect(result.current.steps.at(-1).result.assetId).toBe(192);
    });

    it("keeps the generated preview on saving failure and removes it for a new run", () => {
        const { result } = renderHook(useHarness);
        act(() => {
            result.current.applyEvent("7", 0, { id: 0, event: "image_preview", data: preview });
            result.current.applyEvent("7", 0, { id: 1, event: "tool_error", data: preview });
            result.current.clearLiveState({ preserveImagePreviews: true });
        });
        expect(result.current.steps).toHaveLength(1);
        expect(result.current.steps[0].result.url).toBe(preview.result.url);
        act(() => result.current.beginRunGeneration(2));
        expect(result.current.steps).toHaveLength(0);
    });
});


describe("provisional answer and durable replay", () => {
    it("shows text before persistence and removes overlaps on replay or reconnect", async () => {
        const { result } = renderHook(useHarness);
        const emit = (id, event, data) => act(() => result.current.applyEvent("7", 0, { id, event, data }));
        emit(1, "started", {});
        emit(0, "answer_preview", { offset: 0, text: "Hello" });
        emit(0, "answer_preview", { offset: 5, text: " world" });
        await waitFor(() => expect(result.current.steps.find(s => s.type === "answer_delta")?.content).toBe("Hello world"));
        expect(result.current.cursorRef.current).toBe(1);
        emit(2, "answer_delta", "Hel");
        emit(2, "answer_delta", "Hel"); // Same event from a reconnect must not advance twice.
        emit(3, "answer_delta", "lo world!");
        emit(4, "complete", {});
        expect(result.current.steps.find(s => s.type === "answer_delta").content).toBe("Hello world!");
        expect(result.current.cursorRef.current).toBe(4);
    });

    it("reconstructs the same answer from durable strings after a page reload", () => {
        const { result } = renderHook(useHarness);
        act(() => {
            result.current.applyEvent("7", 0, { id: 2, event: "answer_delta", data: "Hello" });
            result.current.applyEvent("7", 0, { id: 3, event: "answer_delta", data: " world" });
            result.current.applyEvent("7", 0, { id: 4, event: "complete", data: {} });
        });
        expect(result.current.steps.find(s => s.type === "answer_delta").content).toBe("Hello world");
    });

    it("resets offsets for a new turn and ignores invalid or stale previews", () => {
        const { result } = renderHook(useHarness);
        act(() => {
            result.current.applyEvent("7", 0, { id: 0, event: "answer_preview", data: { offset: 0, text: "old" } });
            result.current.beginRunGeneration(2);
        });
        act(() => {
            result.current.applyEvent("7", 0, { id: 0, event: "answer_preview", data: { offset: 0, text: "stale" } });
            result.current.applyEvent("7", 1, { id: 0, event: "answer_preview", data: { offset: -1, text: "invalid" } });
            result.current.applyEvent("7", 1, { id: 0, event: "answer_preview", data: { offset: 0, text: "new" } });
            result.current.applyEvent("7", 1, { id: 1, event: "answer_delta", data: "new" });
            result.current.applyEvent("7", 1, { id: 2, event: "complete", data: {} });
        });
        expect(result.current.steps.find(s => s.type === "answer_delta").content).toBe("new");
    });
});

it("never presents an unconfirmed receipt as a successful tool completion", () => {
    const { result } = renderHook(useHarness);
    act(() => result.current.applyEvent("7", 0, { id: 1, event: "tool_result",
        data: { tool: "publish_post", invocationId: "pub", result: { postId: 8 } } }));
    act(() => result.current.applyEvent("7", 0, { id: 2, event: "tool_unknown",
        data: { tool: "publish_post", invocationId: "pub", result: { postId: 8 } } }));
    expect(result.current.steps).toHaveLength(1);
    expect(result.current.steps.at(-1)).toMatchObject({ phase: "error", invocationId: "pub",
        result: { postId: 8, ok: false, outcomeUnknown: true } });
});

it("discards buffered and persisted old answer chunks on a steering checkpoint", async () => {
    const { result } = renderHook(useHarness);
    const emit = (id, event, data) => act(() =>
        result.current.applyEvent("7", 0, { id, event, data }));
    emit(1, "answer_delta", "old");
    act(() => result.current.pushStep({ type: "user", content: "update", steeringId: 9 }));
    emit(2, "steering_applied", { messageId: 9 });
    emit(3, "answer_delta", "new");
    emit(2, "steering_applied", { messageId: 9 });
    await waitFor(() => expect(result.current.steps.find(s => s.type === "answer_delta")?.content).toBe("new"));
    expect(result.current.steps.find(s => s.type === "user")?.applied).toBe(true);
});

it("keeps corrections in commit order and ignores a late checkpoint from a different run", async () => {
    const { result } = renderHook(useHarness);
    const emit = (id, event, data) => act(() =>
        result.current.applyEvent("7", 0, { id, event, data }));
    emit(1, "started", { runVersion: 3 });
    act(() => result.current.pushStep({ type: "user", content: "local", steeringKey: "draft" }));
    emit(2, "steering_applied", { runVersion: 3, messageId: 7, updates: [
        { id: 5, invocationId: "steer:remote", content: "remote" },
        { id: 7, invocationId: "steer:draft", content: "local" },
    ] });
    expect(result.current.steps.map(step => step.content)).toEqual(["remote", "local"]);
    emit(3, "answer", "correct");
    emit(50, "steering_applied", { runVersion: 2, messageId: 10 });
    expect(result.current.cursorRef.current).toBe(3);
    expect(result.current.steps.at(-1)?.content).toBe("correct");
    emit(4, "steering_applied", { runVersion: 3, messageId: 11 });
    expect(result.current.steps.map(step => step.content)).toEqual(["remote", "local"]);
});
