import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import AgentConversationShare from "./AgentConversationShare";
import { agentConversationService } from "../services/agentConversationService";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@shared/hooks/useToast", () => ({ useToast: () => toast }));
vi.mock("../services/agentConversationService", () => ({
    agentConversationService: { enableShare: vi.fn() },
}));
beforeEach(() => {
    vi.clearAllMocks();
    agentConversationService.enableShare.mockResolvedValue("public-token");
    Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText: vi.fn().mockResolvedValue() },
    });
});

it("creates a public link once, copies it and restores focus on Escape", async () => {
    render(<AgentConversationShare conversationId="7" />);
    const trigger = screen.getByRole("button", { name: "Share" });
    fireEvent.click(trigger);
    const input = await screen.findByRole("textbox", {
        name: "Share conversation link",
    });
    expect(input.value).toBe(`${window.location.origin}/share/public-token`);
    await waitFor(() => expect(screen.getByRole("button", { name: "Close" })).toHaveFocus());
    fireEvent.click(screen.getByRole("button", { name: "Copy share link" }));
    await waitFor(() =>
        expect(navigator.clipboard.writeText).toHaveBeenCalledExactlyOnceWith(
            input.value,
        ),
    );
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    fireEvent.click(trigger);
    expect(agentConversationService.enableShare).toHaveBeenCalledTimes(1);
});

it("closes on an outside pointer action", async () => {
    render(<AgentConversationShare conversationId="7" />);
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    await screen.findByRole("textbox");
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("blocks repeated creation and ignores results after unmount", async () => {
    let resolve;
    agentConversationService.enableShare.mockImplementation(
        () =>
            new Promise((done) => {
                resolve = done;
            }),
    );
    const { unmount } = render(<AgentConversationShare conversationId="7" />);
    const trigger = screen.getByRole("button", { name: "Share" });
    fireEvent.click(trigger);
    fireEvent.click(trigger);
    fireEvent.click(trigger);
    expect(agentConversationService.enableShare).toHaveBeenCalledTimes(1);
    const signal = agentConversationService.enableShare.mock.calls[0][1].signal;
    unmount();
    expect(signal.aborted).toBe(true);
    await act(async () => resolve("old-token"));
    expect(toast.error).not.toHaveBeenCalled();
});

it("reports generation and copy failures with toast and keeps retry available", async () => {
    agentConversationService.enableShare.mockRejectedValueOnce(
        new Error("offline"),
    );
    render(<AgentConversationShare conversationId="7" />);
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getAllByRole("button", { name: "Share" }).at(-1));
    await screen.findByRole("textbox");
    navigator.clipboard.writeText.mockRejectedValueOnce(new Error("denied"));
    fireEvent.click(screen.getByRole("button", { name: "Copy share link" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("textbox")).toBeInTheDocument();
});
