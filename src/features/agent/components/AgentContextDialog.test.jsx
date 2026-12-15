import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import AgentContextDialog from "./AgentContextDialog";

const { api, toast } = vi.hoisted(() => ({
    api: { getContext: vi.fn(), compactContext: vi.fn() }, toast: { error: vi.fn(), success: vi.fn() },
}));
vi.mock("../services/agentConversationService", () => ({ agentConversationService: api }));
vi.mock("@shared/hooks/useToast", () => ({ useToast: () => toast }));
vi.mock("@api", () => ({ isRequestCancelled: () => false }));
vi.mock("react-i18next", () => {
    const t = key => key;
    return { useTranslation: () => ({ t }) };
});

it("shows last-call usage, renders plain text, locks duplicate compression and aborts on close", async () => {
    const data = { usage: { actual: 301, estimated: 450, window: 8192, output: 1024 }, canCompact: true };
    api.getContext.mockResolvedValue(data);
    let finish;
    api.compactContext.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const view = render(<AgentContextDialog conversationId="7" onClose={vi.fn()} />);
    expect(await screen.findByText("301")).toBeInTheDocument();
    const action = screen.getByRole("button", { name: "workspace.agent.context.compact" });
    fireEvent.click(action);
    fireEvent.click(action);
    expect(api.compactContext).toHaveBeenCalledTimes(1);
    finish({ ...data, summary: "<em>user text</em>", compacted: true, canCompact: false });
    expect(await screen.findByText("<em>user text</em>")).toBeInTheDocument();
    expect(action).toBeDisabled();
    expect(toast.success).toHaveBeenCalledOnce();
    api.getContext.mockImplementationOnce(() => new Promise(() => {}));
    fireEvent.click(screen.getByRole("button", { name: "common.refresh" }));
    view.unmount();
    expect(api.getContext.mock.calls.at(-1)[1].signal.aborted).toBe(true);
});
