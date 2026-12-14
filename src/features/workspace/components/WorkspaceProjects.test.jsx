import { describe, it, expect, vi, beforeEach } from "vitest";
import {
    act,
    render,
    screen,
    fireEvent,
    waitFor,
} from "@testing-library/react";
import WorkspaceProjects from "./WorkspaceProjects";
const { list, success, error } = vi.hoisted(() => ({
    list: vi.fn(),
    success: vi.fn(),
    error: vi.fn(),
}));
vi.mock("@features/agent", () => ({ agentConversationService: { list } }));
vi.mock("@shared/hooks/useToast", () => ({
    useToast: () => ({ success, error }),
}));
vi.mock("react-i18next", () => ({
    useTranslation: () => ({ t: (key, params) => key + (params?.name ?? "") }),
}));
const projects = {
    items: [
        { id: 1, name: "吊脚饭" },
        { id: 2, name: "另一部" },
    ],
    revision: 0,
    move: vi.fn(),
    create: vi.fn(),
};
const props = {
    projects,
    sessions: [],
    onNew: vi.fn(),
    onClose: vi.fn(),
    renderSession: (s) => <span key={s.id}>{s.title}</span>,
};
beforeEach(() => {
    vi.clearAllMocks();
    list.mockResolvedValue({ items: [] });
});
describe("project sidebar", () => {
    it("ignores stale folder responses and scopes new chats to the selected project", async () => {
        let resolve;
        list.mockImplementationOnce(
            () =>
                new Promise((r) => {
                    resolve = r;
                }),
        ).mockResolvedValueOnce({
            items: [
                { id: 5, title: "B only", projectId: 2 },
                { id: 6, title: "wrong", projectId: 1 },
            ],
        });
        render(<WorkspaceProjects {...props} />);
        fireEvent.click(screen.getByText("吊脚饭"));
        fireEvent.click(screen.getByText("另一部"));
        expect(await screen.findByText("B only")).toBeTruthy();
        await act(async () =>
            resolve({ items: [{ id: 7, title: "late A", projectId: 1 }] }),
        );
        expect(screen.queryByText("late A")).toBeNull();
        expect(screen.queryByText("wrong")).toBeNull();
        fireEvent.click(
            screen.getByLabelText("workspace.projects.newIn另一部"),
        );
        expect(props.onNew).toHaveBeenCalledWith(2);
    });
    it.each([
        ["outside", null],
        ["2", 2],
    ])("moves once to %s using the original session", async (value, id) => {
        const moving = { id: 42, title: "first", projectId: 1 };
        render(<WorkspaceProjects {...props} moving={moving} />);
        fireEvent.change(screen.getByLabelText("workspace.projects.target"), {
            target: { value },
        });
        const form = screen
            .getByText("workspace.projects.apply")
            .closest("form");
        fireEvent.submit(form);
        fireEvent.submit(form);
        await waitFor(() => expect(success).toHaveBeenCalledTimes(1));
        expect(projects.move).toHaveBeenCalledExactlyOnceWith(moving, id);
    });
    it("retains selection after a conflict", async () => {
        projects.move.mockRejectedValueOnce(new Error("409"));
        render(
            <WorkspaceProjects
                {...props}
                moving={{ id: 42, title: "first", projectId: null }}
            />,
        );
        const select = screen.getByLabelText("workspace.projects.target");
        fireEvent.change(select, { target: { value: "1" } });
        fireEvent.click(screen.getByText("workspace.projects.apply"));
        await waitFor(() => expect(error).toHaveBeenCalled());
        expect(props.onClose).not.toHaveBeenCalled();
        expect(select.value).toBe("1");
    });
});
