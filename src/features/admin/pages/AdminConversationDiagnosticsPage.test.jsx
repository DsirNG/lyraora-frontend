import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { createInstance } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { afterEach, expect, it, vi } from "vitest";
import en from "@/locales/en";
import { adminService } from "../services/adminService";
import { exportConversationDiagnostics, parseDiagnosticId } from "../services/conversationDiagnostics";
import AdminConversationDiagnosticsPage from "./AdminConversationDiagnosticsPage";

const snapshot = {
    conversation: { id: 275, userId: 3, title: "Article feedback", runVersion: 2, status: "ready" },
    counts: { messages: 2, invocations: 1, events: 1 },
    upperIds: { messages: 20, invocations: 30, events: 40 },
    fieldLimit: 65536,
    records: [{ id: 1, role: "user", kind: "message", content: "Shorten my article", runVersion: 1 }],
    nextAfterId: null,
};
async function mount(path = "/admin/agent-conversations?id=275") {
    const i18n = createInstance();
    await i18n.use(initReactI18next).init({ lng: "en", resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
    return render(<I18nextProvider i18n={i18n}><MemoryRouter initialEntries={[path]}><AdminConversationDiagnosticsPage /></MemoryRouter></I18nextProvider>);
}
afterEach(() => vi.restoreAllMocks());

it("accepts conversation IDs and links, rejecting invalid IDs", () => {
    expect(parseDiagnosticId("https://xiaod.dpdns.org/app/275?foo=1")).toBe("275");
    expect(parseDiagnosticId("275")).toBe("275");
    for (const input of ["0", "-1", "2e3", "9007199254740992", "hello"]) expect(parseDiagnosticId(input)).toBeNull();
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
