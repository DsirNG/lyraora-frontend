import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { createInstance } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import en from "@/locales/en";
import zh from "@/locales/zh";
import { adminService } from "../services/adminService";
import { exportConversationDiagnostics, parseDiagnosticId } from "../services/conversationDiagnostics";
import AdminConversationDiagnosticsPage from "./AdminConversationDiagnosticsPage";

const toast = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("@shared/hooks/useToast", () => ({ useToast: () => toast }));

const snapshot = {
    conversation: { id: 275, userId: 3, title: "Article feedback", runVersion: 2, status: "ready" },
    counts: { messages: 2, invocations: 1, events: 1 },
    upperIds: { messages: 20, invocations: 30, events: 40 },
    fieldLimit: 65536,
    records: [{ id: 1, role: "user", kind: "message", content: "Shorten my article", runVersion: 1 }],
    nextAfterId: null,
};
const listSnapshot = { records: [{ ...snapshot.conversation, messageCount: 2, createdAt: "2026-12-29T08:00:00.000Z", updatedAt: "2026-12-29T08:01:00.000Z" }], total: 41, page: 1, size: 20 };
async function mount(path = "/admin/agent-conversations?id=275", lng = "en") {
    const i18n = createInstance();
    await i18n.use(initReactI18next).init({ lng, resources: { en: { translation: en }, zh: { translation: zh } }, interpolation: { escapeValue: false } });
    return render(<I18nextProvider i18n={i18n}><MemoryRouter initialEntries={[path]}><AdminConversationDiagnosticsPage /></MemoryRouter></I18nextProvider>);
}
afterEach(() => vi.restoreAllMocks());
beforeEach(() => {
    toast.error.mockClear();
    vi.spyOn(adminService, "listConversations").mockResolvedValue(listSnapshot);
});

it("lists user conversations by default and opens their messages without losing filters or the list page", async () => {
    vi.spyOn(adminService, "conversationDiagnostics").mockResolvedValue(snapshot);
    await mount("/admin/agent-conversations?userId=3&keyword=Article&status=failed&page=2&size=20");
    await screen.findByRole("link", { name: "View conversation #275" });
    expect(adminService.listConversations.mock.lastCall[0]).toEqual({ userId: "3", keyword: "Article", status: "failed", page: 2, size: 20 });
    expect(adminService.listConversations.mock.lastCall[1]).toMatchObject({ _silent: true, signal: expect.any(AbortSignal) });
    fireEvent.click(screen.getByRole("link", { name: "View conversation #275" }));
    await screen.findByText("Shorten my article");
    fireEvent.click(screen.getByRole("tab", { name: /Tool executions/ }));
    await waitFor(() => expect(adminService.conversationDiagnostics.mock.lastCall[0].section).toBe("invocations"));
    fireEvent.click(screen.getByRole("link", { name: "Back to conversations" }));
    await screen.findByRole("link", { name: "View conversation #275" });
    expect(screen.getByLabelText("User ID")).toHaveValue("3");
    expect(screen.getByLabelText("Conversation title")).toHaveValue("Article");
    expect(adminService.listConversations.mock.lastCall[0]).toMatchObject({ userId: "3", status: "failed", page: 2 });
});

it("applies list filters, resets pagination and validates user IDs without sending an invalid query", async () => {
    await mount("/admin/agent-conversations?page=3");
    await screen.findByRole("link", { name: "View conversation #275" });
    fireEvent.change(screen.getByLabelText("User ID"), { target: { value: "7" } });
    fireEvent.change(screen.getByLabelText("Conversation title"), { target: { value: "Support" } });
    fireEvent.click(screen.getByRole("combobox", { name: "Conversation status" }));
    fireEvent.click(screen.getByRole("option", { name: "Failed" }));
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() => expect(adminService.listConversations.mock.lastCall[0]).toMatchObject({ userId: "7", keyword: "Support", status: "failed", page: 1 }));
    await screen.findByRole("link", { name: "View conversation #275" });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(adminService.listConversations.mock.lastCall[0]).toMatchObject({ userId: "7", keyword: "Support", status: "failed", page: 2 }));
    await screen.findByRole("link", { name: "View conversation #275" });
    const calls = adminService.listConversations.mock.calls.length;
    fireEvent.change(screen.getByLabelText("User ID"), { target: { value: "-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(toast.error).toHaveBeenCalledWith("Enter a valid user ID.");
    expect(adminService.listConversations).toHaveBeenCalledTimes(calls);
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    await waitFor(() => expect(adminService.listConversations.mock.lastCall[0]).toEqual({ page: 1, size: 20 }));
});

it("releases the list loading state after failure and supports retry and an empty result", async () => {
    adminService.listConversations.mockRejectedValueOnce(new Error("Network error"));
    await mount("/admin/agent-conversations");
    await screen.findByText("Could not load conversations. Please retry.");
    adminService.listConversations.mockResolvedValue({ records: [], total: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await screen.findByText("No matching conversations");
    expect(screen.queryByText("Loading...")).not.toBeInTheDocument();
});

it("discards a late list response after the user filter changes", async () => {
    let resolveOld;
    adminService.listConversations.mockImplementation(({ userId }) => userId === "3"
        ? new Promise(resolve => { resolveOld = resolve; })
        : Promise.resolve({ records: [{ ...listSnapshot.records[0], id: 276, userId: 4, title: "New owner conversation" }], total: 1 }));
    await mount("/admin/agent-conversations?userId=3");
    await waitFor(() => expect(resolveOld).toBeTypeOf("function"));
    fireEvent.change(screen.getByLabelText("User ID"), { target: { value: "4" } });
    fireEvent.submit(screen.getByRole("button", { name: /Search/ }).closest("form"));
    await screen.findByText("New owner conversation");
    await act(async () => resolveOld(listSnapshot));
    expect(screen.queryByRole("link", { name: "View conversation #275" })).not.toBeInTheDocument();
});

it("shows Chinese list labels and translated conversation statuses", async () => {
    await mount("/admin/agent-conversations", "zh");
    await screen.findByRole("link", { name: "查看对话 #275" });
    expect(screen.getByText("用户对话")).toBeInTheDocument();
    expect(screen.getByText("就绪")).toBeInTheDocument();
    expect(screen.getByLabelText("用户 ID")).toBeInTheDocument();
});

it("accepts conversation IDs and links, rejecting invalid IDs", () => {
    expect(parseDiagnosticId("https://xiaod.dpdns.org/app/275?foo=1")).toBe("275");
    expect(parseDiagnosticId("275")).toBe("275");
    for (const input of ["0", "-1", "2e3", "9007199254740992", "hello"]) expect(parseDiagnosticId(input)).toBeNull();
});

it("opens chat view by default and switches to records without reloading or losing pagination", async () => {
    const load = vi.spyOn(adminService, "conversationDiagnostics").mockResolvedValue(snapshot);
    await mount("/admin/agent-conversations?id=275&afterId=1&userId=3");
    await screen.findByRole("button", { name: "Copy input" });
    expect(screen.getByRole("button", { name: "Chat view" })).toHaveAttribute("aria-pressed", "true");
    const calls = load.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Record view" }));
    expect(screen.getByText("View record details")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Copy input" })).not.toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(calls);
    expect(load.mock.lastCall[0]).toMatchObject({ id: "275", afterId: 1 });
    fireEvent.click(screen.getByRole("button", { name: "Chat view" }));
    expect(screen.getByRole("button", { name: "Copy input" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Back to conversations" }));
    await screen.findByLabelText("User ID");
    expect(screen.getByLabelText("User ID")).toHaveValue("3");
});

it("opens a pasted link, pages records and keeps the section in the URL", async () => {
    const load = vi.spyOn(adminService, "conversationDiagnostics").mockImplementation(async params => ({
        ...snapshot,
        nextAfterId: params.afterId ? null : 1,
        records: params.afterId ? [{ id: 2, role: "assistant", content: "Second reply" }] : snapshot.records,
    }));
    await mount("/admin/agent-conversations");
    expect(load).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Conversation ID or link"), { target: { value: "https://xiaod.dpdns.org/app/275" } });
    fireEvent.click(screen.getByRole("button", { name: "Inspect" }));
    await screen.findByText("Shorten my article");
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await screen.findByText("Second reply");
    expect(load.mock.lastCall[0]).toMatchObject({ id: "275", section: "messages", afterId: 1 });
    fireEvent.click(screen.getByRole("tab", { name: /Tool executions/ }));
    await waitFor(() => expect(load.mock.lastCall[0]).toMatchObject({ section: "invocations", afterId: 0 }));
});

it("does not show a late response from a previous conversation", async () => {
    let resolveOld;
    vi.spyOn(adminService, "conversationDiagnostics").mockImplementation(({ id }) => id === "275"
        ? new Promise(resolve => { resolveOld = resolve; })
        : Promise.resolve({ ...snapshot, conversation: { ...snapshot.conversation, id: 276, title: "New case" } }));
    await mount();
    await waitFor(() => expect(resolveOld).toBeTypeOf("function"));
    fireEvent.change(screen.getByLabelText("Conversation ID or link"), { target: { value: "276" } });
    fireEvent.submit(screen.getByRole("button", { name: "Inspect" }).closest("form"));
    await screen.findByText("#276 · New case");
    await act(async () => resolveOld(snapshot));
    expect(screen.queryByText("#275 · Article feedback")).not.toBeInTheDocument();
});

it("shows not-found and releases loading after a failed request", async () => {
    const load = vi.spyOn(adminService, "conversationDiagnostics").mockRejectedValueOnce({ response: { status: 404 } });
    await mount();
    await screen.findByText("This conversation does not exist or has been deleted.");
    load.mockResolvedValue(snapshot);
    fireEvent.click(screen.getByRole("button", { name: "Inspect" }));
    await screen.findByText("Shorten my article");
});

it("exports all pages using captured upper IDs and never returns a partial export on failure", async () => {
    const load = vi.spyOn(adminService, "conversationDiagnostics").mockImplementation(async ({ section, afterId }) => ({
        records: [{ id: afterId ? 2 : 1, section, truncated: section === "events" ? 1 : 0 }],
        nextAfterId: section === "messages" && !afterId ? 1 : null,
    }));
    const bundle = await exportConversationDiagnostics("275", snapshot, new AbortController().signal);
    expect(bundle.messages).toHaveLength(2);
    expect(bundle.invocations).toHaveLength(1);
    expect(bundle.events).toHaveLength(1);
    expect(bundle.truncated).toBe(true);
    expect(load.mock.calls.every(([params]) => params.pageOnly === 1)).toBe(true);
    expect(load.mock.calls.map(([params]) => params.untilId)).toEqual([20, 20, 30, 40]);
    load.mockRejectedValueOnce(new Error("Network error"));
    await expect(exportConversationDiagnostics("275", snapshot, new AbortController().signal)).rejects.toThrow("Network error");
});
