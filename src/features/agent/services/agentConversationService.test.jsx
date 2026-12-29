import { describe, expect, it, vi } from "vitest";
import { get, getStream, post, postStream } from "@api";
import { agentConversationService as service, parseToolPayload } from "./agentConversationService.js";

vi.mock("@api", () => ({ get: vi.fn(), post: vi.fn(), postStream: vi.fn(), getStream: vi.fn() }));

it("keeps the turn identity in the request body and the replay cursor scoped to that version", () => {
    const target = { clientTurnId: "client-7", runVersion: 3 };
    const onEvent = vi.fn();
    const signal = new AbortController().signal;
    service.sendMessageStream(7, "hello", [], onEvent, { clientTurnId: target.clientTurnId, signal }, true);
    expect(postStream).toHaveBeenCalledWith("/api/agent/conversations/7/messages/stream",
        expect.objectContaining({ content: "hello", clientTurnId: "client-7", deepThinking: true }),
        { onEvent, signal });
    service.cancel(7, target, { signal });
    expect(post).toHaveBeenCalledWith("/api/agent/conversations/7/cancel", target, { signal });
    service.subscribeEvents(7, 105, onEvent, { params: { runVersion: 3 }, signal });
    expect(getStream).toHaveBeenCalledWith("/api/agent/conversations/7/events", {
        params: { runVersion: 3, afterEventId: 105 }, headers: { "Last-Event-ID": "105" }, onEvent, signal,
    });
    service.fork(7, 10, "branch-1", "new");
    expect(post).toHaveBeenCalledWith("/api/agent/conversations/7/fork",
        { messageId: 10, requestId: "branch-1", content: "new" }, { dedupe: false });
});

it("only posts to compact the selected conversation on explicit demand", () => {
    const signal = new AbortController().signal;
    service.getContext(23, { signal });
    expect(get).toHaveBeenCalledWith("/api/agent/conversations/23/context", undefined, expect.objectContaining({ signal }));
    service.compactContext(23, { signal });
    expect(post).toHaveBeenCalledWith("/api/agent/conversations/23/context", {}, expect.objectContaining({ signal, _skipRetry: true }));
});

describe("parseToolPayload", () => {
    it("parses valid json content", () => {
        const payload = parseToolPayload(
            '{"tool":"webSearch","query":"react"}',
        );
        expect(payload).toEqual({ tool: "webSearch", query: "react" });
    });

    it("returns null for invalid json", () => {
        expect(parseToolPayload("not-json")).toBe(null);
    });

    it("returns null for empty content", () => {
        expect(parseToolPayload("")).toBe(null);
        expect(parseToolPayload(null)).toBe(null);
        expect(parseToolPayload(undefined)).toBe(null);
    });
});

it("ignores obsolete billing consent flags",()=>{
    for(const choice of [true,false,undefined,"true"]) {
        service.sendMessageStream(7,"edit",[],vi.fn(),{allowPaidEdit:choice});
        const [,body,config]=postStream.mock.calls.at(-1);
        expect(body.allowPaidEdit).toBeUndefined();
        expect(config).not.toHaveProperty("allowPaidEdit");
    }
});

it("sends explicit tool and capability choices alongside ordinary turn content", () => {
    const text = "@generate_3d_model @pack_image test";
    service.sendMessageStream(7, text, [], vi.fn());
    expect(postStream).toHaveBeenCalledWith("/api/agent/conversations/7/messages/stream",
        expect.objectContaining({ content: text, requestedTools: ["generate_3d_model"], requestedCapabilities: ["image"] }),
        expect.anything());
});

it("sends the selected reasoning level to the stream endpoint", () => {
    localStorage.setItem("agent.reasoningEffort", "high");
    try {
        service.sendMessageStream(7, "test", [], vi.fn());
        expect(postStream.mock.lastCall[1].reasoningEffort).toBe("high");
    } finally {
        localStorage.removeItem("agent.reasoningEffort");
    }
});

it("checks the actual target model before sending a reasoning preference", async () => {
    const { setEffortCatalog, saveEffort } = await import("../utils/reasoningEffort");
    const custom = { model: "custom", reasoningEfforts: ["low", "max"] };
    setEffortCatalog([custom, { model: "plain", reasoningEfforts: [] }]);
    try {
        saveEffort(custom, "max");
        const send = model => {
            service.sendMessageStream(7, "test", [], vi.fn(), { model });
            return postStream.mock.lastCall[1];
        };
        expect(send("custom").reasoningEffort).toBe("max");
        expect(send("plain")).not.toHaveProperty("reasoningEffort");
        setEffortCatalog([{ ...custom, reasoningEfforts: ["none"] }]);
        expect(send("custom").reasoningEffort).toBe("none");
    } finally {
        localStorage.removeItem("agent.reasoningEffort.custom");
        setEffortCatalog([]);
    }
});


it("sends only file IDs and guards message size before opening the stream", () => {
    postStream.mockClear();
    const text = "年".repeat(50000);
    service.sendMessageStream(7, text, [{ id: 33, name: "data.txt", url: "/file", paste: { text } }], vi.fn());
    expect(postStream.mock.calls[0][1].attachments).toEqual([{ id: 33 }]);
    expect(() => service.sendMessageStream(7, text + "字", [], vi.fn())).toThrow();
    expect(() => service.sendMessageStream(7, "ok", Array(11).fill({ id: 3 }), vi.fn())).toThrow();
    expect(() => service.sendMessageStream(7, "ok", [], vi.fn(), { model: "a".repeat(524288) })).toThrow();
    expect(postStream).toHaveBeenCalledTimes(1);
});
