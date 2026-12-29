import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import SharedAgentConversation from "./SharedAgentConversation";
import { agentConversationService } from "../services/agentConversationService";

const route = vi.hoisted(() => ({ shareToken: "token-a" }));
const toast = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("react-router-dom", async (original) => ({
    ...(await original()),
    useParams: () => route,
}));
vi.mock("@shared/hooks/useToast", () => ({ useToast: () => toast }));
vi.mock("../services/agentConversationService", async (original) => ({
    ...(await original()),
    agentConversationService: { getShared: vi.fn() },
}));
const detail = (title) => ({
    conversation: { title },
    messages: [
        { id: 1, role: "user", kind: "message", content: "A question" },
        {
            id: 2,
            role: "assistant",
            kind: "answer",
            content: "A public answer",
        },
    ],
});
const page = () => (
    <MemoryRouter>
        <SharedAgentConversation />
    </MemoryRouter>
);
beforeEach(() => {
    vi.clearAllMocks();
    route.shareToken = "token-a";
    agentConversationService.getShared.mockResolvedValue(
        detail("Shared title"),
    );
});

it("reads the public token and renders messages without editing or sending controls", async () => {
    render(page());
    await screen.findByRole("heading", { name: "Shared title" });
    expect(screen.getByText("A question")).toBeInTheDocument();
    expect(screen.getByText("A public answer")).toBeInTheDocument();
    expect(agentConversationService.getShared).toHaveBeenCalledWith(
        "token-a",
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(
        screen.queryByRole("button", { name: /Edit|Regenerate|Send/ }),
    ).not.toBeInTheDocument();
});

it("shows an expired link state and never renders a load error as an answer", async () => {
    agentConversationService.getShared.mockRejectedValueOnce(
        Object.assign(new Error("missing"), { status: 404 }),
    );
    render(page());
    await screen.findByRole("heading", {
        name: "This share link is unavailable",
    });
    expect(screen.queryByText(/Sorry/)).not.toBeInTheDocument();
    expect(
        screen.queryByRole("button", { name: "Reload" }),
    ).not.toBeInTheDocument();
});

it("retries transient failures and cancels stale token loads", async () => {
    let resolve;
    agentConversationService.getShared.mockImplementationOnce(
        () =>
            new Promise((done) => {
                resolve = done;
            }),
    );
    const { rerender } = render(page());
    const signal = agentConversationService.getShared.mock.calls[0][1].signal;
    route.shareToken = "token-b";
    agentConversationService.getShared.mockRejectedValueOnce(
        Object.assign(new Error("offline"), { status: 503 }),
    );
    rerender(page());
    await screen.findByRole("heading", {
        name: "Could not load the conversation",
    });
    expect(signal.aborted).toBe(true);
    await act(async () => resolve(detail("Stale title")));
    expect(screen.queryByText("Stale title")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reload" }));
    await waitFor(() =>
        expect(
            screen.getByRole("heading", { name: "Shared title" }),
        ).toBeInTheDocument(),
    );
});
