import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as blog from "@features/blog";
import { agentPresentationService } from "../services/agentPresentationService";
import { agentConversationService } from "../services/agentConversationService";
import { presentationReference, readPresentationReferences, withPresentationReferences } from "../utils/presentationReferences";

const { toastMock, setSearchParamsMock, routeState } = vi.hoisted(() => ({
    setSearchParamsMock: vi.fn(),
    routeState: { search: "", conversationId: "1" },
    toastMock: { warning: vi.fn(), success: vi.fn(), error: vi.fn() },
}));

const hookState = { current: {} };

vi.mock("react-router-dom", () => ({
    useNavigate: () => vi.fn(),
    useParams: () => ({ conversationId: routeState.conversationId }),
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
            readAttachment: vi.fn(async () => new TextEncoder().encode("Source material")),
            getProjectKnowledge: vi.fn(),
            getProjectDocument: vi.fn(),
            saveProjectDocument: vi.fn(),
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

    it("switches the same action from pause to resume only after server confirmation", () => {
        const { rerender } = render(<WorkspaceAgentChat />);
        const button = screen.getByRole("button", { name: "Pause task" });
        fireEvent.click(button);
        expect(hookState.current.cancelTurn).toHaveBeenCalledOnce();
        hookState.current.cancelling = true;
        rerender(<WorkspaceAgentChat />);
        expect(button).toBeDisabled();
        hookState.current.cancelling = false;
        hookState.current.running = false;
        hookState.current.conversation = { ...baseState.conversation, cancelRequested: 1 };
        rerender(<WorkspaceAgentChat />);
        expect(button).toHaveAccessibleName("Resume task");
        const editor = screen.getByRole("textbox");
        fireEvent.keyDown(editor, { key: "Enter" });
        expect(hookState.current.sendMessage).not.toHaveBeenCalled();
        fireEvent.change(editor, { target: { value: "Revise" } });
        expect(button).toHaveAccessibleName("Send");
        fireEvent.change(editor, { target: { value: "" } });
        fireEvent.click(button);
        expect(hookState.current.sendMessage).toHaveBeenCalledExactlyOnceWith(
            "Continue from where you left off, without repeating completed actions.", { attachments: [] },
        );
    });

    it("restores resume on paused conversations only and prioritizes new text", () => {
        hookState.current.running = false;
        hookState.current.conversation = { ...baseState.conversation, cancelRequested: 1 };
        render(<WorkspaceAgentChat />);
        expect(screen.getByRole("button", { name: "Resume task" })).toBeEnabled();
        fireEvent.change(screen.getByRole("textbox"), { target: { value: "Revise" } });
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        expect(hookState.current.sendMessage).toHaveBeenCalledExactlyOnceWith("Revise", { attachments: [] });
    });

    it("keeps send disabled after normal completion instead of resuming", () => {
        hookState.current.running = false;
        hookState.current.conversation = { ...baseState.conversation, cancelRequested: 0 };
        render(<WorkspaceAgentChat />);
        expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
        expect(screen.queryByRole("button", { name: "Resume task" })).toBeNull();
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

describe("WorkspaceAgentChat inaccessible conversations", () => {
    it.each([
        [403, "You do not have access to this conversation"],
        [404, "Conversation not found"],
        [503, "Could not load the conversation"],
    ])("shows an HTTP %s page state without assistant actions or a composer", (status, heading) => {
        hookState.current = { ...baseState, conversation: { id: 1, status: "load_failed", loadErrorStatus: status }, errorMessage: "会话不存在", retryOpen: vi.fn() };
        render(<WorkspaceAgentChat />);
        expect(screen.getByRole("heading", { name: heading })).toBeInTheDocument();
        expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
        expect(screen.queryByText(/Sorry/)).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Share" })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Copy/ })).not.toBeInTheDocument();
        if (status === 503) {
            fireEvent.click(screen.getByRole("button", { name: "Reload" }));
            expect(hookState.current.retryOpen).toHaveBeenCalledOnce();
        } else {
            expect(screen.queryByRole("button", { name: "Reload" })).not.toBeInTheDocument();
        }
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
        // 回归：AgentChat 早有这条提示，这份漏了 —— 一次拖 11 个附件会被静默截成 10 个，
        // 用户以为第 11 个也传上去了。
        const { container } = render(<WorkspaceAgentChat />);

        fireEvent.change(container.querySelector('input[type="file"]'), {
            target: { files: makeFiles(11) },
        });

        await waitFor(() =>
            expect(toastMock.warning).toHaveBeenCalledWith(
                expect.stringMatching(/最多上传 10 个附件|up to 10 attachments/),
            ),
        );
    });

    it("stays quiet when everything fits", async () => {
        const { container } = render(<WorkspaceAgentChat />);

        fireEvent.change(container.querySelector('input[type="file"]'), {
            target: { files: makeFiles(10) },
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

    it("opens the subagent split inspector panel when clicking a delegated subagent row and closes it cleanly", async () => {
        hookState.current = {
            ...baseState,
            conversation: { ...baseState.conversation, status: "running", runVersion: 2 },
            running: true,
            messages: [{ id: 1, runVersion: 2, role: "user", content: "检查前端" }],
            availableModels: [
                {
                    model: "gpt-6.3-astra",
                    label: "GPT-6.3 Astra",
                    reasoningEfforts: ["medium", "high"],
                },
            ],
            liveSteps: [
                {
                    type: "tool",
                    tool: "delegate_subtask",
                    invocationId: "sub-1",
                    phase: "progress",
                    args: {
                        name: "Frontend integration",
                        objective: "核查页面交互",
                    },
                    subagent: {
                        name: "Frontend integration",
                        objective: "核查页面交互",
                        model: "gpt-6.3-astra",
                        reasoning: "high",
                        step: 1,
                        maxSteps: 5,
                        status: "running",
                        entries: [
                            {
                                id: "s1-text",
                                kind: "text",
                                step: 1,
                                text: "正在按前端规范审查页面交互路径。",
                            },
                            {
                                id: "s1-t1",
                                kind: "tool",
                                step: 1,
                                tool: "query_posts",
                                args: { search: "交互测试" },
                                status: "done",
                                durationMs: 210,
                            },
                        ],
                    },
                },
            ],
        };

        render(<WorkspaceAgentChat />);

        expect(screen.queryByTestId("agent-subagent-panel")).toBeNull();
        const row = screen.getByText("Frontend integration").closest("button");
        expect(row).not.toBeNull();
        fireEvent.click(row);

        const panel = screen.getByTestId("agent-subagent-panel");
        expect(panel).toBeInTheDocument();
        expect(screen.getByTestId("subagent-model-meta")).toHaveTextContent(
            /GPT-6\.3 Astra · (高|High)/,
        );
        expect(
            screen.getByText(/正在按前端规范审查页面交互路径/),
        ).toBeInTheDocument();

        fireEvent.click(
            screen.getByRole("button", { name: /Close subagent panel|关闭子智能体面板/ }),
        );
        await waitFor(() =>
            expect(screen.queryByTestId("agent-subagent-panel")).toBeNull(),
        );
    });
});

describe("workspace preview switching", () => {
    const id = "f".repeat(32);
    const deck = {
        id, conversationId: 1, version: 4, currentVersion: 4, status: "completed",
        deck: {
            title: "A short talk",
            slides: [1, 2, 3].map(page => ({
                title: "Slide " + page, bullets: ["Text"], notes: "", layout: "bullets", sources: [],
            })),
        },
        files: { previews: [1, 2, 3].map(page => ({ url: "https://files.test/" + page + ".png" })) },
    };
    const click = name => fireEvent.click(screen.getByRole("button", { name }));
    beforeEach(() => {
        vi.clearAllMocks();
        routeState.search = "presentation=" + id;
        hookState.current = {
            ...baseState,
            messages: [{
                id: 31, role: "user", content: "Draft a talk",
                attachments: [{ id: 178, name: "sample.png", url: "https://files.test/sample.png", contentType: "image/png" }],
            }],
        };
        vi.spyOn(agentPresentationService, "get").mockResolvedValue(deck);
        vi.spyOn(agentPresentationService, "action").mockResolvedValue({ ...deck, currentVersion: 5, version: 5 });
    });
    afterEach(() => {
        routeState.search = "";
        routeState.conversationId = "1";
        vi.restoreAllMocks();
    });

    it("pins previews, reuses a single temporary tab, and restores the most recent selection", async () => {
        hookState.current.messages[0].attachments.push(
            { id: 179, name: "brief.txt", contentType: "text/plain" },
            { id: 180, name: "notes.txt", contentType: "text/plain" },
        );
        render(<WorkspaceAgentChat />);
        const tab = name => screen.getByRole("tab", { name });
        fireEvent.click(await screen.findByRole("button", { name: "Page 3" }));
        click("sample.png");
        click("Pin preview");
        click("brief.txt");
        expect(screen.getAllByRole("tab")).toHaveLength(3);
        click("notes.txt");
        expect(screen.queryByRole("tab", { name: "brief.txt" })).toBeNull();
        expect(tab("sample.png")).toHaveAccessibleDescription("Pinned");
        fireEvent.click(tab("A short talk"));
        expect(screen.getByRole("button", { name: "Page 3" })).toHaveAttribute("aria-current", "page");
        fireEvent.keyDown(tab("A short talk"), { key: "ArrowRight" });
        expect(tab("sample.png")).toHaveAttribute("aria-selected", "true");
        click("Close preview");
        expect(tab("A short talk")).toHaveAttribute("aria-selected", "true");
        click("Close tab “notes.txt”");
        expect(screen.getAllByRole("tab")).toHaveLength(1);
        expect(setSearchParamsMock).not.toHaveBeenCalled();
    });

    it("protects drafts from tab deletion and restores the collapsed editor without writing", async () => {
        render(<WorkspaceAgentChat />);
        fireEvent.click(await screen.findByRole("button", { name: "Page 3" }));
        click("Edit this page");
        fireEvent.change(screen.getByRole("textbox", { name: "Slide title" }), { target: { value: "Original draft" } });
        const tab = screen.getByRole("tab", { name: "A short talk" });
        expect(tab).toHaveAccessibleDescription("Unsaved draft");
        fireEvent.keyDown(tab, { key: "Delete" });
        expect(tab).toBeVisible();
        click("Collapse workspace");
        expect(screen.queryByRole("separator")).toBeNull();
        expect(screen.queryByRole("textbox", { name: "Slide title" })).toBeNull();
        click("Open workspace (1)");
        expect(screen.getByRole("textbox", { name: "Slide title" })).toHaveValue("Original draft");
        expect(agentPresentationService.action).not.toHaveBeenCalled();
        expect(setSearchParamsMock).not.toHaveBeenCalled();
    });

    it("returns to the last slide after a temporary image preview", async () => {
        render(<WorkspaceAgentChat />);
        fireEvent.click(await screen.findByRole("button", { name: "Page 3" }));
        click("sample.png");
        expect(screen.queryByRole("button", { name: "Page 3" })).toBeNull();
        expect(agentPresentationService.get.mock.calls[0][1].signal.aborted).toBe(true);
        click("Close preview");
        expect(await screen.findByRole("button", { name: "Page 3" })).toHaveAttribute("aria-current", "page");
        expect(agentPresentationService.action).not.toHaveBeenCalled();
    });

    it("keeps the unsaved slide and composer draft until the user explicitly saves", async () => {
        render(<WorkspaceAgentChat />);
        fireEvent.click(await screen.findByRole("button", { name: "Page 3" }));
        const composer = screen.getByRole("textbox");
        fireEvent.change(composer, { target: { value: "Add a footnote" } });
        click("Edit this page");
        const title = () => screen.getByRole("textbox", { name: "Slide title" });
        title().focus();
        fireEvent.change(title(), { target: { value: "An unfinished title" } });
        click("sample.png");
        expect(screen.queryByRole("textbox", { name: "Slide title" })).toBeNull();
        expect(screen.getByRole("button", { name: "Close preview" })).toBeEnabled();
        click("Close preview");
        expect(await screen.findByRole("textbox", { name: "Slide title" })).toHaveValue("An unfinished title");
        expect(title()).toHaveFocus();
        expect(composer).toHaveValue("Add a footnote");
        expect(screen.getByRole("button", { name: "Page 3" })).toHaveAttribute("aria-current", "page");
        expect(agentPresentationService.action).not.toHaveBeenCalled();
        click("Save as a new version");
        await screen.findByRole("button", { name: "Edit this page" });
        expect(agentPresentationService.action).toHaveBeenCalledExactlyOnceWith(id, "revise", expect.objectContaining({
            expectedVersion: 4, slideIndex: 2, slide: expect.objectContaining({ title: "An unfinished title" }),
        }));
    });

    it("brings a draft to the front directly from its result card without adding duplicate history", async () => {
        hookState.current.messages.push(
            { id: 32, kind: "tool_result", role: "tool", content: JSON.stringify({ tool: "create_presentation", result: deck }) },
            { id: 33, kind: "answer", role: "assistant", content: "A deck for your talk" },
        );
        render(<WorkspaceAgentChat />);
        fireEvent.click(await screen.findByRole("button", { name: "Page 3" }));
        click("Edit this page");
        fireEvent.change(screen.getByRole("textbox", { name: "Slide title" }), { target: { value: "Keep this title" } });
        click("sample.png");
        expect(screen.queryByRole("textbox", { name: "Slide title" })).toBeNull();
        click("Open preview and editor");
        expect(screen.getByRole("textbox", { name: "Slide title" })).toHaveValue("Keep this title");
        expect(screen.getByRole("button", { name: "Page 3" })).toHaveAttribute("aria-current", "page");
        expect(screen.getByRole("button", { name: "Close preview" })).toBeDisabled();
        expect(setSearchParamsMock).not.toHaveBeenCalled();
        expect(agentPresentationService.action).not.toHaveBeenCalled();
    });

    it("restores unsaved text blocks and notes after previewing a document with Escape", async () => {
        hookState.current.messages[0].attachments.push({
            id: 182, name: "notes.txt", url: "https://files.test/notes.txt", contentType: "text/plain",
        });
        const createUrl = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:notes");
        const revokeUrl = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
        render(<WorkspaceAgentChat />);
        fireEvent.click(await screen.findByRole("button", { name: "Page 2" }));
        click("Edit this page");
        const body = () => screen.getByRole("textbox", { name: /Text blocks/ });
        const notes = () => screen.getByRole("textbox", { name: "Speaker notes" });
        fireEvent.change(body(), { target: { value: "One\nTwo" } });
        fireEvent.change(notes(), { target: { value: "Explain the chart" } });
        click("notes.txt");
        await screen.findByText("Source material");
        expect(createUrl).toHaveBeenCalledOnce();
        expect(screen.queryByRole("textbox", { name: "Speaker notes" })).toBeNull();
        fireEvent.keyDown(screen.getByRole("button", { name: "Close preview" }), { key: "Escape" });
        expect(revokeUrl).toHaveBeenCalledWith("blob:notes");
        expect(body()).toHaveValue("One\nTwo");
        expect(notes()).toHaveValue("Explain the chart");
        expect(screen.getByRole("button", { name: "Page 2" })).toHaveAttribute("aria-current", "page");
        expect(agentPresentationService.action).not.toHaveBeenCalled();
    });

    it("drops the previous conversation's editor, page and input even for the same presentation URL", async () => {
        const { rerender } = render(<WorkspaceAgentChat />);
        fireEvent.click(await screen.findByRole("button", { name: "Page 3" }));
        fireEvent.change(screen.getByRole("textbox"), { target: { value: "A private instruction" } });
        click("Edit this page");
        fireEvent.change(screen.getByRole("textbox", { name: "Slide title" }), { target: { value: "Private draft" } });
        click("sample.png");
        routeState.conversationId = "2";
        hookState.current.conversation = { ...baseState.conversation, id: 2 };
        rerender(<WorkspaceAgentChat />);
        expect(await screen.findByRole("button", { name: "Page 1" })).toHaveAttribute("aria-current", "page");
        expect(screen.getByRole("textbox")).toHaveValue("");
        expect(screen.queryByDisplayValue("Private draft")).toBeNull();
        click("Edit this page");
        expect(screen.getByRole("textbox", { name: "Slide title" })).toHaveValue("Slide 1");
        expect(agentPresentationService.action).not.toHaveBeenCalled();
    });

    it("returns to an edited knowledge document without using a refreshed version as its base", async () => {
        const project = { projectId: 7, projectName: "Launch", path: "Plan" };
        const document = { path: "Plan", version: 2, state: "proposal", content: "Existing draft" };
        hookState.current.projectKnowledge = project;
        agentConversationService.getProjectKnowledge.mockResolvedValue({ documents: [document] });
        agentConversationService.getProjectDocument.mockResolvedValue({ document, versions: [document] });
        agentConversationService.saveProjectDocument.mockResolvedValue({ revision: { path: "Plan", version: 3 } });
        const { rerender } = render(<WorkspaceAgentChat />);
        fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
        fireEvent.change(screen.getByDisplayValue("Existing draft"), { target: { value: "Edited plan" } });
        click("sample.png");
        expect(screen.getByDisplayValue("Edited plan")).not.toBeVisible();
        const latest = { ...document, version: 3, content: "Someone else's plan" };
        agentConversationService.getProjectDocument.mockResolvedValue({ document: latest, versions: [latest] });
        click("Close preview");
        await waitFor(() => expect(screen.getByDisplayValue("Edited plan")).toBeVisible());
        hookState.current.projectKnowledge = null;
        rerender(<WorkspaceAgentChat />);
        expect(await screen.findByRole("button", { name: "Page 1" })).toBeVisible();
        hookState.current.projectKnowledge = { ...project };
        rerender(<WorkspaceAgentChat />);
        await waitFor(() => expect(screen.getByDisplayValue("Edited plan")).toBeVisible());
        expect(agentConversationService.saveProjectDocument).not.toHaveBeenCalled();
        click("Save revision");
        await waitFor(() => expect(agentConversationService.saveProjectDocument).toHaveBeenCalledExactlyOnceWith(7,
            expect.objectContaining({ path: "Plan", content: "Edited plan", expectedVersion: 2 }),
        ));
    });

    it("keeps a pending article save locked across preview changes and releases it on failure", async () => {
        routeState.search = "blogTaskId=71";
        hookState.current.workspaceResults = [{ id: 91, dataContent: { tool: "blog_generate", result: { ok: true, taskId: 71 } } }];
        vi.spyOn(blog, "getBlogAgentTask").mockResolvedValue({
            task: { id: 71, status: "ready", title: "Opening", content: "Rough copy", categoryId: "news" }, versions: [],
        });
        vi.spyOn(blog, "listArticleCategories").mockResolvedValue([]);
        const pending = Promise.withResolvers();
        const save = vi.spyOn(blog, "saveArticleDraft").mockReturnValueOnce(pending.promise);
        render(<WorkspaceAgentChat />);
        fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
        fireEvent.change(screen.getByDisplayValue("Rough copy"), { target: { value: "Revised copy" } });
        click("Save to article library");
        click("sample.png");
        click("Close preview");
        const submit = screen.getByRole("button", { name: "Save to article library" });
        expect(submit).toBeDisabled();
        expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
        expect(screen.getByDisplayValue("Revised copy")).toBeDisabled();
        expect(save).toHaveBeenCalledOnce();
        pending.reject(new Error("offline"));
        await waitFor(() => expect(submit).toBeEnabled());
        expect(screen.getByDisplayValue("Revised copy")).toBeEnabled();
        expect(toastMock.error).toHaveBeenCalledWith("offline");
        expect(setSearchParamsMock).not.toHaveBeenCalled();
    });

    it("preserves an article being edited while a picture occupies the same column", async () => {
        routeState.search = "blogTaskId=71";
        hookState.current.workspaceResults = [{ id: 91, dataContent: { tool: "blog_generate", result: { ok: true, taskId: 71 } } }];
        vi.spyOn(blog, "getBlogAgentTask").mockResolvedValue({
            task: { id: 71, status: "ready", title: "Opening", content: "Rough copy" }, versions: [],
        });
        const categories = vi.spyOn(blog, "listArticleCategories").mockResolvedValue([]);
        const save = vi.spyOn(blog, "saveArticleDraft").mockResolvedValue({ id: 91 });
        const { rerender } = render(<WorkspaceAgentChat />);
        fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
        fireEvent.change(screen.getByDisplayValue("Rough copy"), { target: { value: "Updated copy" } });
        click("sample.png");
        await waitFor(() => expect(categories.mock.calls[0][0].signal.aborted).toBe(true));
        expect(screen.getByDisplayValue("Updated copy")).not.toBeVisible();
        hookState.current.workspaceResults = [{ id: 92, dataContent: { tool: "blog_generate", result: { ok: true, taskId: 72 } } }];
        rerender(<WorkspaceAgentChat />);
        click("Close preview");
        await waitFor(() => expect(screen.getByDisplayValue("Updated copy")).toBeVisible());
        expect(categories).toHaveBeenCalledTimes(2);
        expect(blog.getBlogAgentTask).toHaveBeenCalledOnce();
        expect(setSearchParamsMock).not.toHaveBeenCalled();
        expect(save).not.toHaveBeenCalled();
    });
});

describe("PPT reference delivery", () => {
    const id = "b".repeat(32);
    const deck = { id, version: 3, currentVersion: 3, status: "completed", deck: {
        title: "Reference deck", slides: [{ title: "Opening", bullets: ["An idea"], notes: "Private notes", layout: "bullets", sources: [] }],
    }, files: {} };
    const ref = presentationReference(deck, 0, false, { kind: "page" });
    const request = withPresentationReferences("Please revise", [ref]);
    beforeEach(() => {
        vi.clearAllMocks();
        routeState.search = "presentation=" + id;
        hookState.current = {
            ...baseState,
            conversation: { ...baseState.conversation, runVersion: 3 },
            messages: [{ id: 11, role: "user", runVersion: 3, content: "Draft a talk" }],
            sendMessage: vi.fn().mockResolvedValue(true),
            steerMessage: vi.fn().mockResolvedValue(true),
        };
        vi.spyOn(agentPresentationService, "get").mockResolvedValue(structuredClone(deck));
    });
    afterEach(() => {
        routeState.search = "";
        vi.restoreAllMocks();
    });
    const addQuote = async () => fireEvent.click(await screen.findByRole("button", { name: "Quote page" }));

    it("sends a quote with actual page text and clears only the submitted chips", async () => {
        render(<WorkspaceAgentChat />);
        await addQuote();
        const editor = screen.getByRole("textbox");
        fireEvent.change(editor, { target: { value: "Please revise" } });
        fireEvent.keyDown(editor, { key: "Enter" });
        expect(hookState.current.sendMessage).toHaveBeenCalledExactlyOnceWith(request, { attachments: [] });
        expect(readPresentationReferences(hookState.current.sendMessage.mock.calls[0][0]).references).toEqual([ref]);
        await waitFor(() => expect(screen.queryByRole("button", { name: /Remove reference/ })).toBeNull());
    });

    it("retains the input and quote when steering fails, then clears them after acknowledgment", async () => {
        hookState.current.running = true;
        hookState.current.conversation.status = "running";
        hookState.current.steerMessage.mockRejectedValueOnce(new Error("offline"));
        render(<WorkspaceAgentChat />);
        await addQuote();
        const editor = screen.getByRole("textbox");
        fireEvent.change(editor, { target: { value: "Please revise" } });
        fireEvent.keyDown(editor, { key: "Enter" });
        await waitFor(() => expect(toastMock.error).toHaveBeenCalledOnce());
        expect(editor).toHaveValue("Please revise");
        expect(screen.getByRole("button", { name: /Remove reference/ })).toBeInTheDocument();
        fireEvent.keyDown(editor, { key: "Enter" });
        await waitFor(() => expect(editor).toHaveValue(""));
        expect(hookState.current.steerMessage).toHaveBeenLastCalledWith(request);
        expect(screen.queryByRole("button", { name: /Remove reference/ })).toBeNull();
    });

    it("counts reference text against the steering limit and retains an oversized submission", async () => {
        hookState.current.running = true;
        hookState.current.conversation.status = "running";
        render(<WorkspaceAgentChat />);
        await addQuote();
        fireEvent.change(screen.getByRole("textbox"), { target: { value: "x".repeat(1990) } });
        fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });
        expect(hookState.current.steerMessage).not.toHaveBeenCalled();
        expect(toastMock.warning).toHaveBeenCalledOnce();
        expect(screen.getByRole("button", { name: /Remove reference/ })).toBeInTheDocument();
    });

    it("restores a rejected submission as editable text and a removable reference", async () => {
        hookState.current.messages = [];
        hookState.current.failedSubmission = { id: "1", content: request, attachments: [] };
        render(<WorkspaceAgentChat />);
        expect(await screen.findByDisplayValue("Please revise")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: /Remove reference/ }));
        fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });
        expect(hookState.current.sendMessage).toHaveBeenCalledExactlyOnceWith("Please revise", { attachments: [] });
    });

    it("keeps references when editing a persisted question without exposing the protocol in the editor", async () => {
        hookState.current.messages[0].content = request;
        render(<WorkspaceAgentChat />);
        fireEvent.click(screen.getByRole("button", { name: "Edit message" }));
        const editor = screen.getByRole("textbox", { name: "Edit message" });
        expect(editor).toHaveValue("Please revise");
        fireEvent.change(editor, { target: { value: "Make it concise" } });
        fireEvent.keyDown(editor, { key: "Enter", ctrlKey: true });
        expect(hookState.current.sendMessage).toHaveBeenCalledWith(withPresentationReferences("Make it concise", [ref]), expect.objectContaining({
            edit: { messageId: 11, version: 3, anchorVersion: 3 }, attachments: [],
        }));
    });

    it("reopens the historical reference page from its chip", async () => {
        routeState.search = "";
        hookState.current.messages[0].content = request;
        render(<WorkspaceAgentChat />);
        fireEvent.click(screen.getByRole("button", { name: /Go to source/ }));
        expect(await screen.findByRole("button", { name: "Page 1" })).toHaveAttribute("aria-current", "page");
        expect(agentPresentationService.get).toHaveBeenCalledWith(id, expect.objectContaining({ signal: expect.any(AbortSignal) }));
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
