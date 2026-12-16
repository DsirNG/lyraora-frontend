import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const service = vi.hoisted(() => ({
    listCatalog: vi.fn(),
    listSkills: vi.fn(),
    listMcpServers: vi.fn(),
}));
vi.mock("@features/agent", () => ({ agentPluginService: service }));

import { useChatPluginLists } from "./useChatPluginLists";

const calls = () =>
    service.listCatalog.mock.calls.length +
    service.listSkills.mock.calls.length +
    service.listMcpServers.mock.calls.length;

beforeEach(() => {
    vi.clearAllMocks();
    service.listCatalog.mockResolvedValue([{ key: "notion", installed: true }]);
    service.listSkills.mockResolvedValue([{ skillKey: "s1" }]);
    service.listMcpServers.mockResolvedValue([{ id: 1, enabled: true }]);
});

const mount = (initial) =>
    renderHook((props) => useChatPluginLists(props), { initialProps: initial });

it("does not request plugins, skills or MCP servers while a non-chat view is open", async () => {
    // WorkspaceLayout passes enabled=false for images / hot-topics / articles / plans / publish / authenticator.
    const hook = mount({ enabled: false, activeView: "images" });
    hook.rerender({ enabled: false, activeView: "hot-topics" });
    hook.rerender({ enabled: false, activeView: "articles" });
    await act(async () => {});
    expect(calls()).toBe(0);
});

it("loads the three lists once when the chat is shown and not again on later view switches", async () => {
    const hook = mount({ enabled: true, activeView: null });
    await waitFor(() => expect(hook.result.current.skills).toHaveLength(1));
    expect(hook.result.current.catalogPlugins).toHaveLength(1);
    expect(hook.result.current.mcpServers).toHaveLength(1);
    expect(calls()).toBe(3);

    hook.rerender({ enabled: false, activeView: "images" });
    hook.rerender({ enabled: true, activeView: null });
    hook.rerender({ enabled: true, activeView: "writing" });
    await act(async () => {});
    expect(calls()).toBe(3);
});

it("reloads after the plugins page, which can change the lists", async () => {
    const hook = mount({ enabled: true, activeView: null });
    await waitFor(() => expect(calls()).toBe(3));

    hook.rerender({ enabled: false, activeView: "plugins" });
    hook.rerender({ enabled: true, activeView: null });
    await waitFor(() => expect(calls()).toBe(6));
});

it("keeps previous lists when one request fails and retries after being superseded", async () => {
    service.listSkills.mockRejectedValueOnce(new Error("boom"));
    const hook = mount({ enabled: true, activeView: null });
    await waitFor(() =>
        expect(hook.result.current.catalogPlugins).toHaveLength(1),
    );
    expect(hook.result.current.skills).toEqual([]);

    // A chat visit cancelled before its response arrives must not mark the lists as loaded.
    let release;
    service.listCatalog.mockReturnValueOnce(
        new Promise((resolve) => {
            release = resolve;
        }),
    );
    hook.rerender({ enabled: false, activeView: "plugins" });
    hook.rerender({ enabled: true, activeView: null });
    hook.rerender({ enabled: false, activeView: "images" });
    release([]);
    await act(async () => {});
    const before = calls();
    hook.rerender({ enabled: true, activeView: null });
    await waitFor(() => expect(calls()).toBeGreaterThan(before));
});
