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
