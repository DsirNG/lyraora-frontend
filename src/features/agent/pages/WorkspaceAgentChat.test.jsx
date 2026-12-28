import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { toastMock, setSearchParamsMock, routeState } = vi.hoisted(() => ({
    setSearchParamsMock: vi.fn(),
    routeState: { search: "" },
    toastMock: { warning: vi.fn(), success: vi.fn(), error: vi.fn() },
}));

const hookState = { current: {} };

vi.mock("react-router-dom", () => ({
    useNavigate: () => vi.fn(),
    useParams: () => ({ conversationId: "1" }),
    useSearchParams: () => [
        new URLSearchParams(routeState.search),
        setSearchParamsMock,
    ],
    useOutletContext: () => hookState.current,
}));

vi.mock("@shared/hooks/useToast", () => ({ useToast: () => toastMock }));
vi.mock("@shared/hooks/useIsMobile", () => ({ default: () => false }));

vi.mock("@features/auth", () => ({
    useAuthSession: () => ({
        userInfo: { nickname: "tester" },
        sessionStatus: "authenticated",
    }),
}));

// 附件上传是这条用例唯一要打桩的服务调用；parseToolPayload 要保留真实现，
// agentTrace 归并消息时依赖它。
vi.mock("../services/agentConversationService", async (importOriginal) => {
    const actual = await importOriginal();
    return {
        ...actual,
        agentConversationService: {
            getConfig: vi.fn(async () => ({})),
            uploadAttachment: vi.fn(async (file) => ({
                url: `https://cdn.example.com/${file.name}`,
                name: file.name,
                contentType: file.type || "text/plain",
            })),
        },
    };
});

// ./AgentChat 被整页导入（借它的 QuizMessage / PlanCard 等），顺带拖进这些依赖。
vi.mock("@/features/agent/components/AgentSessionList", () => ({
    default: () => null,
}));
vi.mock("@features/profile", () => ({
    ProfileModal: () => null,
}));
vi.mock("../components/WorkspaceAgentSidebar", () => ({ default: () => null }));

import WorkspaceAgentChat from "./WorkspaceAgentChat";

// jsdom 没实现 scrollIntoView，对话区"滚到底部"的 effect 会踩到它。
Element.prototype.scrollIntoView = vi.fn();

const QUIZ = {
    type: "quiz",
    id: "quiz-1",
    title: "JavaScript",
    questions: [
        {
            id: "q1",
            prompt: "Which value is truthy?",
            options: ["false", "true"],
        },
    ],
};

const quizMessage = {
    id: 11,
    role: "assistant",
    kind: "quiz",
    content: JSON.stringify(QUIZ),
};

const baseState = {
    sessions: [],
    conversation: { id: 1, title: "对话", status: "ready" },
    messages: [],
    loading: false,
    creating: false,
    running: false,
    approvals: [],
    decidingApprovalId: null,
    reconnecting: false,
    errorMessage: "",
    liveSteps: [],
    deepThinking: false,
    setDeepThinking: vi.fn(),
    sendMessage: vi.fn(),
    cancelTurn: vi.fn(),
    decideApproval: vi.fn(),
    createConversation: vi.fn(),
    setConversationPinned: vi.fn(),
    reset: vi.fn(),
};

const makeFiles = (count) =>
    Array.from(
        { length: count },
        (_, index) => new File(["x"], `f${index}.txt`, { type: "text/plain" }),
    );

describe("WorkspaceAgentChat steering", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        hookState.current = {
            ...baseState,
            conversation: { ...baseState.conversation, status: "running", runVersion: 2 },
            running: true,
            messages: [{ id: 21, runVersion: 2, role: "user", content: "Draft an outline" }],
            steerMessage: vi.fn().mockResolvedValue(true),
        };
    });

    it("sends Enter to the running turn and clears the acknowledged draft", async () => {
        render(<WorkspaceAgentChat />);
        const editor = screen.getByRole("textbox");
        fireEvent.change(editor, { target: { value: "  Keep it short  " } });
        fireEvent.keyDown(editor, { key: "Enter" });
        expect(hookState.current.steerMessage).toHaveBeenCalledExactlyOnceWith("Keep it short");
        await waitFor(() => expect(editor).toHaveValue(""));
        expect(hookState.current.sendMessage).not.toHaveBeenCalled();
        expect(hookState.current.cancelTurn).not.toHaveBeenCalled();
    });

    it("keeps instructions available for retry when delivery fails", async () => {
        hookState.current.steerMessage.mockRejectedValueOnce(new Error("offline"));
        render(<WorkspaceAgentChat />);
        const editor = screen.getByRole("textbox");
        fireEvent.change(editor, { target: { value: "Add a conclusion" } });
        const send = screen.getByRole("button", { name: "Send instructions" });
        fireEvent.click(send);
        await waitFor(() => expect(toastMock.error).toHaveBeenCalledOnce());
        expect(editor).toHaveValue("Add a conclusion");
        fireEvent.click(send);
        await waitFor(() => expect(editor).toHaveValue(""));
        expect(hookState.current.steerMessage).toHaveBeenCalledTimes(2);
        expect(hookState.current.sendMessage).not.toHaveBeenCalled();
    });

    it("explains a closed steering window without silently creating a new turn", async () => {
        hookState.current.steerMessage.mockRejectedValueOnce({ status: 409 });
        render(<WorkspaceAgentChat />);
        const editor = screen.getByRole("textbox");
        fireEvent.change(editor, { target: { value: "Please wait" } });
        fireEvent.keyDown(editor, { key: "Enter" });
        await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith(expect.stringContaining("12 updates")));
        expect(editor).toHaveValue("Please wait");
        expect(hookState.current.sendMessage).not.toHaveBeenCalled();
    });

    it("keeps stop available while sending instructions", () => {
        hookState.current.steering = true;
        render(<WorkspaceAgentChat />);
        fireEvent.change(screen.getByRole("textbox"), { target: { value: "Revise" } });
        expect(screen.getByRole("button", { name: "Sending…" })).toBeDisabled();
        fireEvent.click(screen.getByRole("button", { name: "Stop" }));
        expect(hookState.current.cancelTurn).toHaveBeenCalledOnce();
        expect(hookState.current.steerMessage).not.toHaveBeenCalled();
        expect(hookState.current.sendMessage).not.toHaveBeenCalled();
    });
});

describe("WorkspaceAgentChat message editing", () => {
    const attachment = { name: "dance.m4a", url: "https://cdn.example.com/dance.m4a", contentType: "audio/mp4" };

    beforeEach(() => {
        vi.clearAllMocks();
        hookState.current = {
            ...baseState,
            conversation: { ...baseState.conversation, runVersion: 2 },
            workspaceResults: [],
            messages: [{ id: 21, runVersion: 2, role: "user", content: "Make a score", attachments: [attachment] }],
            errorMessage: "The agent failed this turn",
            sendMessage: vi.fn(async (_, opts) => { opts.onEditAccepted(); return true; }),
            forkConversation: vi.fn().mockResolvedValue(23),
        };
    });

    it("requires confirmation before replacing later messages in this chat", async () => {
        hookState.current.messages.push({id:22,role:"assistant",kind:"answer",content:"Old reply"});
        render(<WorkspaceAgentChat />);
        fireEvent.click(screen.getByRole("button", { name: "Edit message" }));
        const editor = screen.getByRole("textbox", { name: "Edit message" });
        fireEvent.keyDown(editor, { key: "Enter", ctrlKey: true });
        expect(hookState.current.sendMessage).not.toHaveBeenCalled();
        fireEvent.click(await screen.findByRole("button", {name:"Confirm and send"}));
        expect(hookState.current.sendMessage).toHaveBeenCalledTimes(1);
        expect(hookState.current.forkConversation).not.toHaveBeenCalled();
    });

    it("does not offer edits during a run", () => {
        hookState.current.running = true;
        render(<WorkspaceAgentChat />);
        expect(screen.queryByRole("button", { name: "Edit message" })).toBeNull();
    });

    it("locks the draft and ignores repeated submits until the edit is accepted", async () => {
        let finish;
        hookState.current.sendMessage.mockImplementation((_, opts) => new Promise(resolve => { finish = () => { opts.onEditAccepted(); resolve(true); }; }));
        render(<WorkspaceAgentChat />);
        fireEvent.click(screen.getByRole("button", { name: "Edit message" }));
        const editor = screen.getByRole("textbox", { name: "Edit message" });
        fireEvent.keyDown(editor, { key: "Enter", ctrlKey: true });
        expect(screen.getByRole("button", { name: "Sending…" })).toBeDisabled();
        expect(editor).toHaveAttribute("readonly");
        fireEvent.keyDown(editor, { key: "Enter", ctrlKey: true });
        expect(hookState.current.sendMessage).toHaveBeenCalledTimes(1);
        finish(23);
        await waitFor(() => expect(editor).not.toBeInTheDocument());
    });

    it("opens an editor after a failed turn and sends edited text with its audio", async () => {
        render(<WorkspaceAgentChat />);
        fireEvent.click(screen.getByRole("button", { name: "Edit message" }));
        const editor = screen.getByRole("textbox", { name: "Edit message" });
        expect(editor).toHaveValue("Make a score");
        expect(editor).toHaveFocus();
        expect(screen.getByText("dance.m4a")).toBeInTheDocument();
        fireEvent.change(editor, { target: { value: "Make a violin score" } });
        fireEvent.keyDown(editor, { key: "Enter", ctrlKey: true });
        await waitFor(() => expect(hookState.current.sendMessage).toHaveBeenCalledWith("Make a violin score", expect.objectContaining({attachments:[attachment], edit:{messageId:21, version:2, anchorVersion:2}})));
        expect(hookState.current.forkConversation).not.toHaveBeenCalled();
        expect(screen.queryByRole("textbox", { name: "Edit message" })).not.toBeInTheDocument();
    });

    it("keeps the edit and source when the edit submission is rejected", async () => {
        hookState.current.sendMessage.mockRejectedValueOnce(new Error("402"));
        render(<WorkspaceAgentChat />);
        fireEvent.click(screen.getByRole("button", { name: "Edit message" }));
        const editor = screen.getByRole("textbox", { name: "Edit message" });
        fireEvent.change(editor, { target: { value: "Edited score" } });
        fireEvent.keyDown(editor, { key: "Enter", ctrlKey: true });
        await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith("402"));
        expect(editor).toHaveValue("Edited score");
        expect(hookState.current.forkConversation).not.toHaveBeenCalled();
    });

    it("cancels editing without sending or changing the original message", () => {
        render(<WorkspaceAgentChat />);
        fireEvent.click(screen.getByRole("button", { name: "Edit message" }));
        const editor = screen.getByRole("textbox", { name: "Edit message" });
        fireEvent.change(editor, { target: { value: "Discard this" } });
        fireEvent.keyDown(editor, { key: "Escape" });
        expect(screen.getByText("Make a score")).toBeInTheDocument();
        expect(hookState.current.sendMessage).not.toHaveBeenCalled();
        expect(screen.queryByRole("textbox", { name: "Edit message" })).not.toBeInTheDocument();
    });
});

describe("WorkspaceAgentChat Storybook", () => {
    it.each(["", "A cat and a lantern"])("submits one storybook request for draft %s", (topic) => {
        const sendMessage = vi.fn().mockResolvedValue(true);
        hookState.current = { ...baseState, messages: [quizMessage], sendMessage };
        render(<WorkspaceAgentChat />);
        if (topic) fireEvent.change(screen.getByRole("textbox"), { target: { value: topic } });
        fireEvent.click(screen.getByRole("button", { name: /Storybook/i }));
        expect(sendMessage).toHaveBeenCalledTimes(1);
        const [text] = sendMessage.mock.calls[0];
        expect(text).toMatch(/^@create_storybook .+/);
        expect(text).toContain(topic);
    });
});

describe("WorkspaceAgentChat 答题卡提交", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        hookState.current = {
            ...baseState,
            messages: [quizMessage],
            sendMessage: vi.fn().mockResolvedValue(true),
        };
    });

    it("sends the quiz payload without echoing the raw JSON as a user message", () => {
        // 回归：这条入口（/workspace/ai，主入口）漏了 displayUserMessage:false，
        // 提交后 {"type":"submit_quiz",…} 会当成用户消息显示在对话里。
        render(<WorkspaceAgentChat />);

        fireEvent.click(screen.getByRole("button", { name: /true/ }));
        fireEvent.click(
            screen.getByRole("button", {
                name: /Submit all answers|提交全部答案/,
            }),
        );

        expect(hookState.current.sendMessage).toHaveBeenCalledTimes(1);
        expect(hookState.current.sendMessage).toHaveBeenCalledWith(
            JSON.stringify({
                type: "submit_quiz",
                quiz_id: "quiz-1",
                answers: [{ question_id: "q1", answer: "true" }],
            }),
            { displayUserMessage: false },
        );
    });
});

describe("WorkspaceAgentChat 附件数量", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        hookState.current = {
            ...baseState,
            sendMessage: vi.fn().mockResolvedValue(true),
        };
    });

    it("warns when the picked files exceed the remaining slots", async () => {
        // 回归：AgentChat 早有这条提示，这份漏了 —— 一次拖 6 个附件会被静默截成 5 个，
        // 用户以为第 6 个也传上去了。
        const { container } = render(<WorkspaceAgentChat />);

        fireEvent.change(container.querySelector('input[type="file"]'), {
            target: { files: makeFiles(6) },
        });

        await waitFor(() =>
            expect(toastMock.warning).toHaveBeenCalledWith(
                expect.stringMatching(/最多上传 5 个附件|up to 5 attachments/),
            ),
        );
    });

    it("stays quiet when everything fits", async () => {
        const { container } = render(<WorkspaceAgentChat />);

        fireEvent.change(container.querySelector('input[type="file"]'), {
            target: { files: makeFiles(3) },
        });

        await waitFor(() =>
            expect(
                container.querySelectorAll("img, div").length,
            ).toBeGreaterThan(0),
        );
        expect(toastMock.warning).not.toHaveBeenCalled();
    });
});

describe("WorkspaceAgentChat actual workspace outputs", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        routeState.search = "";
        hookState.current = { ...baseState, workspaceResults: [] };
    });

    it("opens the persisted generated task in the conversation route", async () => {
        hookState.current.workspaceResults = [
            {
                id: 91,
                dataContent: JSON.stringify({
                    tool: "blog_generate",
                    result: { ok: true, taskId: 71 },
                }),
            },
        ];
        render(<WorkspaceAgentChat />);
        await waitFor(() => expect(setSearchParamsMock).toHaveBeenCalled());
        expect(setSearchParamsMock.mock.calls[0][0].get("blogTaskId")).toBe(
            "71",
        );
    });

    it("respects an explicitly closed article across refresh", () => {
        routeState.search = "closedTaskId=71&draftPostId=91";
        hookState.current.workspaceResults = [
            {
                id: 91,
                dataContent: JSON.stringify({
                    tool: "blog_generate",
                    result: { ok: true, taskId: 71 },
                }),
            },
        ];
        render(<WorkspaceAgentChat />);
        expect(setSearchParamsMock).not.toHaveBeenCalled();
    });

    it("does not create a work panel from an assistant claim without a service outcome", () => {
        hookState.current.messages = [
            {
                id: 1,
                role: "assistant",
                kind: "answer",
                content: "I created task 71",
            },
        ];
        render(<WorkspaceAgentChat />);
        expect(setSearchParamsMock).not.toHaveBeenCalled();
    });

    it("renders a draggable split divider when a side preview panel is open and resets on double-click", () => {
        window.localStorage.removeItem("dinqor.agent.sidePanelWidthPct");
        hookState.current.messages = [
            {
                id: 31,
                role: "user",
                content: "Check image",
                attachments: [
                    {
                        id: 178,
                        name: "clean.png",
                        url: "https://cdn.example.com/clean.png",
                        contentType: "image/png",
                    },
                ],
            },
        ];
        const { container } = render(<WorkspaceAgentChat />);
        expect(screen.queryByRole("separator")).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "clean.png" }));
        const separator = screen.getByRole("separator");
        expect(separator).toBeInTheDocument();

        const splitRoot = container.firstElementChild;
        vi.spyOn(splitRoot, "getBoundingClientRect").mockReturnValue({
            left: 0,
            right: 1200,
            top: 0,
            bottom: 800,
            width: 1200,
            height: 800,
            x: 0,
            y: 0,
            toJSON: () => {},
        });

        fireEvent.pointerDown(separator, { button: 0, clientX: 600 });
        fireEvent.pointerMove(window, { clientX: 480 });
        fireEvent.pointerUp(window);
        expect(splitRoot.style.getPropertyValue("--agent-side-panel-width")).toBe(
            "60%",
        );

        fireEvent.pointerDown(separator, { button: 0, clientX: 600 });
        fireEvent.pointerMove(window, { clientX: 660 });
        fireEvent.pointerUp(window);
        expect(splitRoot.style.getPropertyValue("--agent-side-panel-width")).toBe(
            "45%",
        );

        fireEvent.doubleClick(separator);
        expect(splitRoot.style.getPropertyValue("--agent-side-panel-width")).toBe(
            "",
        );
    });
});

describe("conversation ownership and retry", () => {
    const file = { url: "https://cdn.example.com/first.txt", name: "first.txt", contentType: "text/plain" };
    beforeEach(() => {
        vi.clearAllMocks();
        hookState.current = {
            ...baseState,
            conversation: { ...baseState.conversation, runVersion: 2 },
            messages: [
                { id: 11, role: "user", runVersion: 1, content: "First prompt", attachments: [file] },
                { id: 12, role: "assistant", runVersion: 1, kind: "answer", content: "Same answer" },
                { id: 21, role: "user", runVersion: 2, content: "Later prompt" },
                { id: 22, role: "assistant", runVersion: 2, kind: "answer", content: "Same answer" },
            ],
            sendMessage: vi.fn().mockResolvedValue(true),
        };
    });

    it("replaces the latest answer using the persisted question", () => {
        render(<WorkspaceAgentChat />);
        fireEvent.click(screen.getAllByRole("button", { name: "Regenerate" }).at(-1));
        expect(hookState.current.sendMessage).toHaveBeenCalledTimes(1);
        expect(hookState.current.sendMessage).toHaveBeenCalledWith("Later prompt", {
            attachments: [], edit: { messageId: 21, version: 2, anchorVersion: 2 },
        });
    });

    it("retries a failed run without appending a second copy of the prompt", () => {
        hookState.current.messages = hookState.current.messages.slice(0, 1);
        hookState.current.errorMessage = "Failed";
        render(<WorkspaceAgentChat />);
        fireEvent.click(screen.getByRole("button", { name: "Regenerate" }));
        expect(hookState.current.sendMessage).toHaveBeenCalledWith("First prompt", {
            attachments: [file], edit: { messageId: 11, version: 2, anchorVersion: 1 },
        });
    });

    it("confirms before replacing an earlier answer and retains its file", async () => {
        render(<WorkspaceAgentChat />);
        fireEvent.click(screen.getAllByRole("button", { name: "Regenerate" })[0]);
        expect(hookState.current.sendMessage).not.toHaveBeenCalled();
        fireEvent.click(await screen.findByRole("button", {name:"Confirm and send"}));
        expect(hookState.current.sendMessage).toHaveBeenCalledWith("First prompt", expect.objectContaining({
            attachments: [file], edit: { messageId: 11, version: 2, anchorVersion: 1 },
        }));
    });

    it("restores the failed first turn and already uploaded files", async () => {
        hookState.current.messages = [];
        hookState.current.errorMessage = "Rejected";
        hookState.current.failedSubmission = { id: "1", content: "Failed prompt", attachments: [file] };
        render(<WorkspaceAgentChat />);
        expect(await screen.findByDisplayValue("Failed prompt")).toBeInTheDocument();
        expect(screen.getByText("first.txt")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Regenerate" }));
        expect(hookState.current.sendMessage).toHaveBeenCalledWith("Failed prompt", { attachments: [expect.objectContaining(file)] });
    });

    it("retains a newer draft while retrying the failed submission", () => {
        const { rerender } = render(<WorkspaceAgentChat />);
        fireEvent.change(screen.getByRole("textbox"), { target: { value: "My newer draft" } });
        hookState.current.errorMessage = "Rejected";
        hookState.current.failedSubmission = { id: "1", content: "Failed prompt", attachments: [file] };
        rerender(<WorkspaceAgentChat />);
        fireEvent.click(screen.getAllByRole("button", { name: "Regenerate" }).at(-1));
        expect(hookState.current.sendMessage).toHaveBeenCalledWith("Failed prompt", { attachments: [file] });
        expect(screen.getByDisplayValue("My newer draft")).toBeInTheDocument();
    });
});
