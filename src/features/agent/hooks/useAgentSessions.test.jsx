import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    SESSIONS_POLL_INTERVAL_MS,
    useAgentSessions,
} from "./useAgentSessions";
import { agentConversationService } from "../services/agentConversationService";

vi.mock("../services/agentConversationService", async (importOriginal) => {
    const actual = await importOriginal();
    return {
        ...actual,
        agentConversationService: {
            ...actual.agentConversationService,
            list: vi.fn(),
            markRead: vi.fn(() => Promise.resolve(null)),
            pin: vi.fn(() => Promise.resolve(null)),
            unpin: vi.fn(() => Promise.resolve(null)),
        },
    };
});

describe("useAgentSessions", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.useFakeTimers({ shouldAdvanceTime: true });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("does not poll while the only running session is actively streaming in the foreground", async () => {
        agentConversationService.list.mockResolvedValue({
            items: [
                {
                    id: 321,
                    title: "长会话",
                    status: "ready",
                    isPinned: 0,
                    updatedAt: "2026-12-15T10:00:00.000Z",
                },
            ],
            page: 1,
            size: 30,
            hasMore: false,
        });

        const { result, rerender } = renderHook(
            ({ activeRunningId }) =>
                useAgentSessions({ enabled: true, activeRunningId }),
            { initialProps: { activeRunningId: null } },
        );

        await waitFor(() => expect(result.current.sessions).toHaveLength(1));
        expect(agentConversationService.list).toHaveBeenCalledTimes(1);

        act(() => {
            result.current.markSessionRunning(321);
        });
        rerender({ activeRunningId: 321 });

        await act(async () => {
            await vi.advanceTimersByTimeAsync(SESSIONS_POLL_INTERVAL_MS * 3);
        });
        expect(agentConversationService.list).toHaveBeenCalledTimes(1);

        // Navigating away leaves session 321 running in the background -> polls at the relaxed interval
        agentConversationService.list.mockResolvedValueOnce({
            items: [
                {
                    id: 321,
                    title: "长会话（已完成）",
                    status: "ready",
                    unread: true,
                    isPinned: 0,
                    updatedAt: "2026-12-15T10:02:00.000Z",
                },
            ],
            page: 1,
            size: 30,
            hasMore: false,
        });
        rerender({ activeRunningId: null });

        await act(async () => {
            await vi.advanceTimersByTimeAsync(5000);
        });
        expect(agentConversationService.list).toHaveBeenCalledTimes(1);

        await act(async () => {
            await vi.advanceTimersByTimeAsync(SESSIONS_POLL_INTERVAL_MS);
        });
        await waitFor(() =>
            expect(agentConversationService.list).toHaveBeenCalledTimes(2),
        );
        expect(result.current.sessions[0].status).toBe("ready");
    });

    it("syncSession updates status, title, and sort order locally without extra list queries", async () => {
        agentConversationService.list.mockResolvedValue({
            items: [
                {
                    id: 10,
                    title: "较新会话",
                    status: "ready",
                    isPinned: 0,
                    updatedAt: "2026-12-15T09:00:00.000Z",
                },
                {
                    id: 9,
                    title: "旧会话",
                    status: "running",
                    isPinned: 0,
                    updatedAt: "2026-12-15T08:00:00.000Z",
                },
            ],
            page: 1,
            size: 30,
            hasMore: false,
        });

        const { result } = renderHook(() =>
            useAgentSessions({ enabled: true, activeRunningId: 9 }),
        );
        await waitFor(() => expect(result.current.sessions).toHaveLength(2));

        act(() => {
            result.current.syncSession({
                id: 9,
                title: "旧会话新标题",
                status: "ready",
                updatedAt: "2026-12-15T10:30:00.000Z",
            });
        });

        expect(result.current.sessions.map((s) => s.id)).toEqual([9, 10]);
        expect(result.current.sessions[0].title).toBe("旧会话新标题");
        expect(result.current.sessions[0].status).toBe("ready");
        expect(agentConversationService.list).toHaveBeenCalledTimes(1);
    });
});
