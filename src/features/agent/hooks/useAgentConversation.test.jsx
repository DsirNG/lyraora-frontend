import { act, renderHook, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toolCallSummary, compactToolResult } from "./useAgentConversation.js";
import { mergeLiveTraces } from "../components/agentTrace.js";
import { agentConversationService } from "../services/agentConversationService.js";

const { translationState } = vi.hoisted(() => ({
    translationState: { t: (key) => key },
}));

vi.mock("react-i18next", () => ({
    useTranslation: () => ({ t: translationState.t }),
}));

vi.mock("../services/agentConversationService.js", () => ({
    agentConversationService: {
        create: vi.fn(),
        fork: vi.fn(),
        list: vi.fn(),
        get: vi.fn(),
        sendMessageStream: vi.fn(),
        subscribeEvents: vi.fn(),
        cancel: vi.fn(),
        listApprovals: vi.fn(() => Promise.resolve([])),
        decideApproval: vi.fn(),
        markRead: vi.fn(() => Promise.resolve(null)),
        pin: vi.fn(() => Promise.resolve(null)),
        unpin: vi.fn(() => Promise.resolve(null)),
    },
    parseToolPayload: (content) => {
        if (!content) return null;
        try {
            return JSON.parse(content);
        } catch {
            return null;
        }
    },
}));

beforeEach(() => {
    translationState.t = (key) => key;
    vi.clearAllMocks();
    agentConversationService.list.mockResolvedValue([]);
});

describe("toolCallSummary", () => {
    it("extracts the tool name from the parsed payload", () => {
        const message = { content: '{"tool":"webSearch","query":"x"}' };
        const summary = toolCallSummary(message, vi.fn());
        expect(summary.tool).toBe("webSearch");
        expect(summary.payload).toEqual({ tool: "webSearch", query: "x" });
    });

    it("falls back to message.toolName when the payload has no tool", () => {
        const summary = toolCallSummary(
            { content: '{"a":1}', toolName: "readFile" },
            vi.fn(),
        );
        expect(summary.tool).toBe("readFile");
    });

    it("uses the translated unknown label when nothing is available", () => {
        const t = vi.fn((key) => `i18n:${key}`);
        const summary = toolCallSummary({ content: "bad json" }, t);
        expect(summary.tool).toBe("i18n:blog.agentChat.unknownTool");
        expect(t).toHaveBeenCalledWith("blog.agentChat.unknownTool");
    });

    it("returns null payload for empty content", () => {
        const summary = toolCallSummary({}, vi.fn());
        expect(summary.payload).toBe(null);
    });
});

describe("compactToolResult", () => {
    it("passes short strings through unchanged", () => {
        expect(compactToolResult("ok")).toBe("ok");
    });

    it("serializes objects", () => {
        expect(compactToolResult({ a: 1 })).toBe('{"a":1}');
    });

    it("truncates long strings to 200 chars with an ellipsis", () => {
        const long = "x".repeat(500);
        const compact = compactToolResult(long);
        expect(compact).toHaveLength(201);
        expect(compact.endsWith("…")).toBe(true);
    });

    it("serializes long objects and truncates the result", () => {
        const compact = compactToolResult({ data: "y".repeat(300) });
        expect(compact).toHaveLength(201);
    });

    it("returns undefined for nullish input", () => {
        expect(compactToolResult(null)).toBe("null");
        expect(compactToolResult(undefined)).toBeUndefined();
        expect(compactToolResult("")).toBe("");
    });
});

describe("useAgentConversation new conversation", () => {
    it("keeps the empty page state while the create request is pending", async () => {
        const { useAgentConversation } =
            await import("./useAgentConversation.js");
        let resolveCreate;
        agentConversationService.create.mockImplementation(
            () =>
                new Promise((resolve) => {
                    resolveCreate = resolve;
                }),
        );
        const { result } = renderHook(() =>
            useAgentConversation({ conversationId: null }),
        );

        let request;
        act(() => {
            request = result.current.createConversation("hello");
        });

        expect(result.current.creating).toBe(true);
        expect(result.current.liveSteps).toEqual([]);

        await act(async () => {
            resolveCreate({
                conversation: {
                    id: 42,
                    title: "hello",
                    status: "ready",
                    runVersion: 1,
                },
                messages: [],
            });
            await request;
        });
        expect(result.current.creating).toBe(false);
        expect(result.current.liveSteps).toContainEqual({
            type: "user",
            content: "hello",
        });
    });

    it("uses the created shell without entering recovery loading and streams the first message", async () => {
        const { useAgentConversation } =
            await import("./useAgentConversation.js");
        const calls = [];
        const shell = {
            conversation: { id: 42, status: "ready", runVersion: 0 },
            messages: [],
        };
        agentConversationService.create.mockImplementation(async () => {
            calls.push("create");
            return shell;
        });
        agentConversationService.sendMessageStream.mockImplementation(() => {
            calls.push("stream");
            return new Promise(() => {});
        });
        agentConversationService.get.mockImplementation(async () => {
            calls.push("get");
            return shell;
        });

        const wrapper = ({ children }) => <StrictMode>{children}</StrictMode>;
        const { result, rerender } = renderHook(
            ({ conversationId }) => useAgentConversation({ conversationId }),
            { initialProps: { conversationId: null }, wrapper },
        );

        await act(async () => {
            await result.current.createConversation("hello");
        });
        expect(agentConversationService.create).toHaveBeenCalledWith(
            "hello",
            expect.objectContaining({ _silent: true }),
        );
        expect(result.current.sessions).toContainEqual(shell.conversation);
        expect(result.current.liveSteps).toContainEqual({
            type: "user",
            content: "hello",
        });
        rerender({ conversationId: "42" });

        expect(result.current.loading).toBe(false);
        await waitFor(() =>
            expect(
                agentConversationService.sendMessageStream,
            ).toHaveBeenCalledWith(
                "42",
                "hello",
                [],
                expect.any(Function),
                expect.objectContaining({ _silent: true }),
                false,
            ),
        );
        expect(
            agentConversationService.sendMessageStream,
        ).toHaveBeenCalledTimes(1);
        expect(result.current.liveSteps).toContainEqual({
            type: "user",
            content: "hello",
        });
        expect(agentConversationService.get).not.toHaveBeenCalled();
    });
});

describe("useAgentConversation autonomy events", () => {
    // 拿到服务端流的 onEvent 回调，直接喂 plan/reflection 事件，不必真的起一条 SSE。
    const streamHarness = async () => {
        const { useAgentConversation } =
            await import("./useAgentConversation.js");
        const shell = {
            conversation: { id: 42, status: "ready", runVersion: 0 },
            messages: [],
        };
        let onEvent;
        agentConversationService.create.mockResolvedValue(shell);
        agentConversationService.get.mockResolvedValue(shell);
        agentConversationService.sendMessageStream.mockImplementation(
            (id, text, files, listener) => {
                onEvent = listener;
                return new Promise(() => {});
            },
        );

        const { result, rerender } = renderHook(
            ({ conversationId }) => useAgentConversation({ conversationId }),
            { initialProps: { conversationId: null } },
        );
        await act(async () => {
            await result.current.createConversation("hello");
        });
        rerender({ conversationId: "42" });
        await waitFor(() => expect(typeof onEvent).toBe("function"));

        return {
            result,
            emit: async (payload) => {
                await act(async () => {
                    onEvent(payload);
                });
            },
        };
    };

    it("consumes the Workers tool_result event as a completed live tool outcome", async () => {
        const { result, emit } = await streamHarness();
        await emit({
            id: 1,
            event: "tool_result",
            data: { tool: "blog_generate", result: { ok: true, taskId: 71 } },
        });
        expect(result.current.liveSteps).toContainEqual(
            expect.objectContaining({
                type: "tool",
                tool: "blog_generate",
                phase: "end",
                result: { ok: true, taskId: 71 },
            }),
        );
    });

    it("keeps one plan step and replaces it whenever the agent rewrites the plan", async () => {
        const { result, emit } = await streamHarness();

        await emit({
            id: 1,
            event: "plan",
            data: { items: [{ title: "查知识库", status: "IN_PROGRESS" }] },
        });
        await emit({ id: 2, event: "thought", data: "先看看素材库里有什么" });
        await emit({
            id: 3,
            event: "plan",
            data: {
                items: [
                    { title: "查知识库", status: "DONE" },
                    {
                        title: "整理复习清单",
                        status: "PENDING",
                        note: "按掌握度排序",
                    },
                ],
            },
        });

        const planSteps = result.current.liveSteps.filter(
            (step) => step.type === "plan",
        );
        expect(planSteps).toHaveLength(1);
        expect(planSteps[0].items).toEqual([
            { title: "查知识库", status: "DONE" },
            { title: "整理复习清单", status: "PENDING", note: "按掌握度排序" },
        ]);
        // 计划就地替换，但不能吃掉它之后到达的其他步骤。
        expect(result.current.liveSteps).toContainEqual({
            type: "thought",
            content: "先看看素材库里有什么",
        });
    });

    it("drops a malformed plan payload instead of rendering a broken card", async () => {
        const { result, emit } = await streamHarness();

        await emit({ id: 1, event: "plan", data: { items: "not-an-array" } });

        expect(result.current.liveSteps).toContainEqual({
            type: "plan",
            items: [],
        });
    });

    it("restores the persisted plan when an existing conversation is opened", async () => {
        const { useAgentConversation } =
            await import("./useAgentConversation.js");
        agentConversationService.get.mockResolvedValue({
            conversation: {
                id: 42,
                status: "ready",
                runVersion: 3,
                planJson: JSON.stringify([
                    { title: "设计连接协议", status: "DONE" },
                    { title: "编写客户端", status: "IN_PROGRESS" },
                ]),
            },
            messages: [],
        });

        const { result } = renderHook(() =>
            useAgentConversation({ conversationId: "42" }),
        );

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.messages).toContainEqual(
            expect.objectContaining({
                kind: "plan",
                content: JSON.stringify([
                    { title: "设计连接协议", status: "DONE" },
                    { title: "编写客户端", status: "IN_PROGRESS" },
                ]),
            }),
        );
    });

    it("keeps one historical plan card per user turn and uses its latest status", async () => {
        const { useAgentConversation } =
            await import("./useAgentConversation.js");
        agentConversationService.get.mockResolvedValue({
            conversation: { id: 42, status: "ready", runVersion: 3 },
            messages: [
                { id: 1, role: "user", kind: "message", content: "first" },
                { id: 2, role: "assistant", kind: "thought", content: "plan" },
                {
                    id: 3,
                    role: "assistant",
                    kind: "plan",
                    content: '[{"title":"first","status":"IN_PROGRESS"}]',
                },
                {
                    id: 4,
                    role: "assistant",
                    kind: "plan",
                    content: '[{"title":"first","status":"DONE"}]',
                },
                { id: 5, role: "user", kind: "message", content: "second" },
                {
                    id: 6,
                    role: "assistant",
                    kind: "plan",
                    content: '[{"title":"second","status":"IN_PROGRESS"}]',
                },
            ],
        });

        const { result } = renderHook(() =>
            useAgentConversation({ conversationId: "42" }),
        );
        await waitFor(() => expect(result.current.loading).toBe(false));

        const plans = result.current.messages.filter(
            (message) => message.kind === "plan",
        );
        expect(plans).toHaveLength(2);
        expect(plans[0].id).toBe(3);
        expect(plans[0].content).toContain('"DONE"');
        expect(plans[1].id).toBe(6);
    });

    it("withdraws the streamed answer draft when the self-check rejects the reply", async () => {
        const { result, emit } = await streamHarness();

        await emit({ id: 1, event: "answer_delta", data: "都办好了" });
        await waitFor(() =>
            expect(result.current.liveSteps).toContainEqual({
                type: "answer_delta",
                content: "都办好了",
            }),
        );

        await emit({
            id: 2,
            event: "reflection",
            data: { round: 1, critique: "还有 1 个步骤没有收口" },
        });

        expect(
            result.current.liveSteps.some(
                (step) => step.type === "answer_delta",
            ),
        ).toBe(false);
        expect(result.current.liveSteps).toContainEqual({
            type: "reflection",
            round: 1,
            content: "还有 1 个步骤没有收口",
        });

        // 缓冲里的草稿也必须清掉，否则下一帧会把"已完成"重新画回来。
        await emit({
            id: 3,
            event: "answer_delta",
            data: "实际结论是查询失败",
        });
        await waitFor(() =>
            expect(result.current.liveSteps).toContainEqual({
                type: "answer_delta",
                content: "实际结论是查询失败",
            }),
        );
    });

    it("shows the code deliverable as soon as it streams and replaces a revised one", async () => {
        const { result, emit } = await streamHarness();
        const first = {
            type: "artifact",
            id: "artifact-42-1",
            files: [{ path: "server.js", content: "const ws = 1;" }],
        };

        await emit({ id: 1, event: "artifact", data: first });
        await emit({ id: 2, event: "thought", data: "两个文件都写好了" });
        await emit({
            id: 3,
            event: "artifact",
            data: {
                ...first,
                files: [{ path: "server.js", content: "const ws = 2;" }],
            },
        });

        const artifacts = result.current.liveSteps.filter(
            (step) => step.type === "artifact",
        );
        // 同一张卡改了一版就地替换，否则时间线上并排堆两份源码。
        expect(artifacts).toHaveLength(1);
        expect(artifacts[0].payload.files[0].content).toBe("const ws = 2;");
        // 替换不能吃掉它之后到达的其他步骤。
        expect(result.current.liveSteps).toContainEqual({
            type: "thought",
            content: "两个文件都写好了",
        });

        // 另一张卡（新的 id）是新的交付物，要另开一张。
        await emit({
            id: 4,
            event: "artifact",
            data: { ...first, id: "artifact-42-2" },
        });

        expect(
            result.current.liveSteps.filter((step) => step.type === "artifact"),
        ).toHaveLength(2);
    });

    it("shows the answer card as soon as the quiz event arrives", async () => {
        // 回归：后端 emit_quiz 会发一个 quiz 事件（AgentConversationService 里和 artifact 成对），
        // 但 hook 只接了 artifact、没接 quiz —— 事件被整条丢掉，答题卡只能等收口后的快照刷新
        // 才可能出现，而那时候它又因为负载解析不到 questions 而渲染成空。
        const { result, emit } = await streamHarness();
        const quiz = {
            type: "quiz",
            id: "quiz-42-1",
            title: "JavaScript",
            questions: [
                {
                    id: "q1",
                    prompt: "Which value is truthy?",
                    options: ["false", "true"],
                },
            ],
        };

        await emit({ id: 1, event: "quiz", data: quiz });
        await emit({ id: 2, event: "thought", data: "先让用户答一题" });

        const quizzes = result.current.liveSteps.filter(
            (step) => step.type === "quiz",
        );
        expect(quizzes).toHaveLength(1);
        expect(quizzes[0].payload.questions).toHaveLength(1);
        expect(result.current.liveSteps).toContainEqual({
            type: "thought",
            content: "先让用户答一题",
        });

        // 同一张卡再发一次就地替换，不并排堆两张。
        await emit({
            id: 3,
            event: "quiz",
            data: { ...quiz, title: "JavaScript 基础" },
        });

        const replaced = result.current.liveSteps.filter(
            (step) => step.type === "quiz",
        );
        expect(replaced).toHaveLength(1);
        expect(replaced[0].payload.title).toBe("JavaScript 基础");
    });
});

/**
 * 工具事件的配对键。
 *
 * <p>并行批次里同一步可以出现两个**同名**工具（一次查两个主题的知识点）。
 * 早先按工具名归并，第二次的 start 会覆盖第一张卡的槽位、第一个 end 落到第二张卡上，
 * 用户看到一张转不完的卡和一张结果错位的卡。现在键是 `invocationId ?? 工具名`。</p>
 */
describe("useAgentConversation tool trace pairing", () => {
    const streamHarness = async () => {
        const { useAgentConversation } =
            await import("./useAgentConversation.js");
        const shell = {
            conversation: { id: 42, status: "ready", runVersion: 0 },
            messages: [],
        };
        let onEvent;
        agentConversationService.create.mockResolvedValue(shell);
        agentConversationService.get.mockResolvedValue(shell);
        agentConversationService.sendMessageStream.mockImplementation(
            (id, text, files, listener) => {
                onEvent = listener;
                return new Promise(() => {});
            },
        );

        const { result, rerender } = renderHook(
            ({ conversationId }) => useAgentConversation({ conversationId }),
            { initialProps: { conversationId: null } },
        );
        await act(async () => {
            await result.current.createConversation("hello");
        });
        rerender({ conversationId: "42" });
        await waitFor(() => expect(typeof onEvent).toBe("function"));

        return {
            result,
            emit: async (payload) => {
                await act(async () => {
                    onEvent(payload);
                });
            },
        };
    };

    /** 后端对一次调用发四条事件：start → progress → delta → end，全都带同一个身份。 */
    const startOf = (id, invocationId, keyword) => ({
        id,
        event: "tool_start",
        data: { tool: "query_knowledge", invocationId, args: { keyword } },
    });

    /** liveSteps 里还混着消息、思考等非工具步骤，这里只取归并出来的轨迹卡。 */
    const tracesOf = (result) =>
        mergeLiveTraces(result.current.liveSteps).filter(
            (step) => step.kind === "trace",
        );

    it("keeps two same-named calls on their own cards", async () => {
        const { result, emit } = await streamHarness();

        await emit(startOf(1, "inv-1", "a"));
        await emit(startOf(2, "inv-2", "b"));
        await emit({
            id: 3,
            event: "tool_end",
            data: {
                tool: "query_knowledge",
                invocationId: "inv-1",
                result: { ok: true, count: 1 },
            },
        });
        await emit({
            id: 4,
            event: "tool_end",
            data: {
                tool: "query_knowledge",
                invocationId: "inv-2",
                result: { ok: true, count: 2 },
            },
        });

        const traces = tracesOf(result);

        expect(traces).toHaveLength(2);
        expect(traces[0]).toMatchObject({
            invocationId: "inv-1",
            args: { keyword: "a" },
            status: "done",
        });
        expect(traces[0].result).toMatchObject({ count: 1 });
        expect(traces[1]).toMatchObject({
            invocationId: "inv-2",
            args: { keyword: "b" },
            status: "done",
        });
        expect(traces[1].result).toMatchObject({ count: 2 });
    });

    it("buffers each call's streamed draft under its own key", async () => {
        const { result, emit } = await streamHarness();

        await emit(startOf(1, "inv-1", "a"));
        await emit(startOf(2, "inv-2", "b"));
        await emit({
            id: 3,
            event: "tool_delta",
            data: {
                tool: "query_knowledge",
                invocationId: "inv-1",
                delta: "甲",
            },
        });
        await emit({
            id: 4,
            event: "tool_delta",
            data: {
                tool: "query_knowledge",
                invocationId: "inv-2",
                delta: "乙",
            },
        });

        // 增量是按时间窗合并推送的（requestAnimationFrame），所以等它落地再断言。
        await waitFor(() => {
            const drafts = result.current.liveSteps.filter(
                (step) => step.type === "tool_delta",
            );
            expect(drafts).toHaveLength(2);
        });

        const traces = tracesOf(result);
        expect(traces.map((trace) => trace.output)).toEqual(["甲", "乙"]);
    });

    it("clears only the finished call's draft, not its same-named sibling", async () => {
        const { result, emit } = await streamHarness();

        await emit(startOf(1, "inv-1", "a"));
        await emit(startOf(2, "inv-2", "b"));
        await emit({
            id: 3,
            event: "tool_delta",
            data: {
                tool: "query_knowledge",
                invocationId: "inv-1",
                delta: "甲",
            },
        });
        await emit({
            id: 4,
            event: "tool_delta",
            data: {
                tool: "query_knowledge",
                invocationId: "inv-2",
                delta: "乙",
            },
        });
        await waitFor(() => {
            expect(
                result.current.liveSteps.filter(
                    (step) => step.type === "tool_delta",
                ),
            ).toHaveLength(2);
        });

        await emit({
            id: 5,
            event: "tool_end",
            data: {
                tool: "query_knowledge",
                invocationId: "inv-1",
                result: { ok: true },
            },
        });

        // 按工具名清理会把两个同名草稿一起删掉——这正是这条用例守着的。
        const drafts = result.current.liveSteps.filter(
            (step) => step.type === "tool_delta",
        );
        expect(drafts).toHaveLength(1);
        expect(drafts[0].invocationId).toBe("inv-2");
        expect(drafts[0].content).toBe("乙");
    });

    /** 没有身份的路径（审批恢复等）必须回退到工具名，行为与改动前一致。 */
    it("falls back to the tool name when the events carry no invocation id", async () => {
        const { result, emit } = await streamHarness();

        await emit({
            id: 1,
            event: "tool_start",
            data: { tool: "query_posts", args: {} },
        });
        await emit({
            id: 2,
            event: "tool_end",
            data: { tool: "query_posts", result: { ok: true } },
        });

        const traces = tracesOf(result);

        expect(traces).toHaveLength(1);
        expect(traces[0]).toMatchObject({
            tool: "query_posts",
            status: "done",
        });
        expect(traces[0].invocationId).toBeNull();
    });
});

describe("useAgentConversation approvals", () => {
    it("loads durable pending approvals after the stream pauses", async () => {
        const { useAgentConversation } =
            await import("./useAgentConversation.js");
        const shell = {
            conversation: { id: 42, status: "ready", runVersion: 0 },
            messages: [],
        };
        let onEvent;
        agentConversationService.create.mockResolvedValue(shell);
        agentConversationService.get.mockResolvedValue(shell);
        agentConversationService.sendMessageStream.mockImplementation(
            (id, text, files, listener) => {
                onEvent = listener;
                return new Promise(() => {});
            },
        );
        agentConversationService.listApprovals.mockResolvedValue([
            { id: 9, status: "PENDING", toolName: "publish_post" },
        ]);
        const { result, rerender } = renderHook(
            ({ conversationId }) => useAgentConversation({ conversationId }),
            { initialProps: { conversationId: null } },
        );
        await act(async () => {
            await result.current.createConversation("publish this");
        });
        rerender({ conversationId: "42" });
        await waitFor(() => expect(typeof onEvent).toBe("function"));

        await act(async () => {
            onEvent({
                id: 1,
                event: "approval_required",
                data: { approvalId: 9, tool: "publish_post" },
            });
        });

        await waitFor(() =>
            expect(result.current.approvals).toEqual([
                { id: 9, status: "PENDING", toolName: "publish_post" },
            ]),
        );
        expect(result.current.running).toBe(false);
    });

    it("resubscribes when an approved action resumes the same run", async () => {
        const { useAgentConversation } =
            await import("./useAgentConversation.js");
        const paused = {
            conversation: {
                id: 42,
                status: "awaiting_approval",
                runVersion: 3,
            },
            messages: [],
        };
        const running = {
            conversation: { id: 42, status: "running", runVersion: 3 },
            messages: [],
        };
        agentConversationService.get
            .mockResolvedValueOnce(paused)
            .mockResolvedValue(running);
        agentConversationService.decideApproval.mockResolvedValue({
            id: 9,
            status: "APPROVED",
        });
        agentConversationService.list.mockResolvedValue([]);
        agentConversationService.subscribeEvents.mockImplementation(
            () => new Promise(() => {}),
        );
        const { result } = renderHook(() =>
            useAgentConversation({ conversationId: "42" }),
        );
        await waitFor(() => expect(result.current.loading).toBe(false));

        await act(async () => {
            await result.current.decideApproval(9, true);
        });

        await waitFor(() =>
            expect(
                agentConversationService.subscribeEvents,
            ).toHaveBeenCalledWith(
                "42",
                undefined,
                expect.any(Function),
                expect.objectContaining({
                    _silent: true,
                    params: { runVersion: "3" },
                }),
            ),
        );
        expect(result.current.running).toBe(true);
    });
});

describe("useAgentConversation deep thinking preference", () => {
    const openReadyConversation = async () => {
        const { useAgentConversation } =
            await import("./useAgentConversation.js");
        agentConversationService.get.mockResolvedValue({
            conversation: { id: 42, status: "ready", runVersion: 3 },
            messages: [],
        });
        agentConversationService.sendMessageStream.mockImplementation(
            () => new Promise(() => {}),
        );
        const { result } = renderHook(() =>
            useAgentConversation({ conversationId: "42" }),
        );
        await waitFor(() => expect(result.current.loading).toBe(false));
        return result;
    };

    beforeEach(() => {
        window.localStorage.removeItem("agent.deepThinking");
    });

    it("defaults to off so a normal turn is not slowed down by self-checks", async () => {
        const result = await openReadyConversation();

        expect(result.current.deepThinking).toBe(false);

        await act(async () => {
            result.current.sendMessage("帮我写点东西");
        });

        expect(agentConversationService.sendMessageStream).toHaveBeenCalledWith(
            "42",
            "帮我写点东西",
            [],
            expect.any(Function),
            expect.objectContaining({ _silent: true }),
            false,
        );
    });

    it("forwards the flag and remembers the choice once the user turns it on", async () => {
        const result = await openReadyConversation();

        act(() => {
            result.current.setDeepThinking(true);
        });
        expect(result.current.deepThinking).toBe(true);
        expect(window.localStorage.getItem("agent.deepThinking")).toBe("1");

        await act(async () => {
            result.current.sendMessage("帮我把计划做完");
        });

        expect(agentConversationService.sendMessageStream).toHaveBeenCalledWith(
            "42",
            "帮我把计划做完",
            [],
            expect.any(Function),
            expect.objectContaining({ _silent: true }),
            true,
        );
    });

    it("restores the stored preference on mount", async () => {
        window.localStorage.setItem("agent.deepThinking", "1");

        const result = await openReadyConversation();

        expect(result.current.deepThinking).toBe(true);
    });
});

describe("useAgentConversation cancellation state", () => {
    it("shows stopping immediately and clears it after a terminal snapshot", async () => {
        const { useAgentConversation } =
            await import("./useAgentConversation.js");
        const ready = {
            conversation: { id: 42, status: "ready", runVersion: 3 },
            messages: [],
        };
        let finishStream;
        agentConversationService.get
            .mockResolvedValueOnce(ready)
            .mockResolvedValue({
                ...ready,
                messages: [
                    {
                        id: 2,
                        role: "assistant",
                        kind: "answer",
                        content: "好的，已停止当前任务。",
                    },
                ],
            });
        agentConversationService.sendMessageStream.mockImplementation(
            () =>
                new Promise((resolve) => {
                    finishStream = resolve;
                }),
        );
        agentConversationService.cancel.mockResolvedValue({
            id: 42,
            status: "running",
            cancelRequested: 1,
        });

        const { result } = renderHook(() =>
            useAgentConversation({ conversationId: "42" }),
        );
        await waitFor(() => expect(result.current.loading).toBe(false));

        let sendRequest;
        act(() => {
            sendRequest = result.current.sendMessage("继续执行任务");
        });
        await waitFor(() =>
            expect(
                agentConversationService.sendMessageStream,
            ).toHaveBeenCalled(),
        );

        let cancelRequest;
        act(() => {
            cancelRequest = result.current.cancelTurn();
        });
        expect(result.current.cancelling).toBe(true);
        await act(async () => {
            await cancelRequest;
        });
        expect(result.current.cancelling).toBe(true);
        const sent =
            agentConversationService.sendMessageStream.mock.calls[0][4];
        expect(sent.clientTurnId).toEqual(expect.any(String));
        expect(agentConversationService.cancel).toHaveBeenCalledWith(
            "42",
            { clientTurnId: sent.clientTurnId },
            expect.any(Object),
        );

        await act(async () => {
            finishStream();
            await sendRequest;
        });
        await waitFor(() => expect(result.current.cancelling).toBe(false));
        expect(result.current.running).toBe(false);
        expect(result.current.messages).toContainEqual(
            expect.objectContaining({ content: "好的，已停止当前任务。" }),
        );
    });
});

it("keeps existing messages and an active stream when the UI language changes", async () => {
    const { useAgentConversation } = await import("./useAgentConversation.js");
    const originalMessages = [
        { id: 1, role: "user", kind: "message", content: "历史中文消息" },
    ];
    agentConversationService.get.mockResolvedValue({
        conversation: { id: 7, status: "ready", runVersion: 0 },
        messages: originalMessages,
    });
    agentConversationService.sendMessageStream.mockImplementation(
        () => new Promise(() => {}),
    );
    const { result, rerender } = renderHook(() =>
        useAgentConversation({ conversationId: "7" }),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => {
        void result.current.sendMessage("Continue in English");
    });
    await waitFor(() =>
        expect(
            agentConversationService.sendMessageStream,
        ).toHaveBeenCalledTimes(1),
    );
    const call = agentConversationService.sendMessageStream.mock.calls[0];
    const signal = call[4].signal;
    const messages = result.current.messages;
    const getCalls = agentConversationService.get.mock.calls.length;
    translationState.t = (key) => `en:${key}`;
    rerender();
    expect(agentConversationService.get).toHaveBeenCalledTimes(getCalls);
    expect(signal.aborted).toBe(false);
    expect(result.current.messages).toEqual(messages);
    expect(result.current.messages[0].content).toBe("历史中文消息");
    expect(result.current.running).toBe(true);
});

describe("approval snapshot reconciliation", () => {
    it("removes optimistic user messages and running traces after the durable approval snapshot", async () => {
        const { useAgentConversation } =
            await import("./useAgentConversation.js");
        const shell = {
            conversation: { id: 42, status: "ready", runVersion: 0 },
            messages: [],
        };
        let listener;
        let finish;
        agentConversationService.create.mockResolvedValue(shell);
        agentConversationService.get.mockResolvedValue(shell);
        agentConversationService.listApprovals.mockResolvedValue([
            { id: 9, status: "PENDING", toolName: "activate_plan_series" },
        ]);
        agentConversationService.sendMessageStream.mockImplementation(
            (_id, _text, _files, onEvent) => {
                listener = onEvent;
                return new Promise((resolve) => {
                    finish = resolve;
                });
            },
        );
        const { result, rerender } = renderHook(
            ({ conversationId }) => useAgentConversation({ conversationId }),
            { initialProps: { conversationId: null } },
        );
        await act(async () => {
            await result.current.createConversation("Activate the series");
        });
        rerender({ conversationId: "42" });
        await waitFor(() => expect(typeof listener).toBe("function"));
        await act(async () => {
            listener({ id: 1, event: "started", data: { runVersion: 1 } });
            listener({
                id: 2,
                event: "tool_start",
                data: {
                    tool: "activate_plan_series",
                    invocationId: "approval-tool",
                },
            });
        });
        expect(
            result.current.liveSteps.some((step) => step.type === "tool"),
        ).toBe(true);
        agentConversationService.get.mockResolvedValue({
            conversation: {
                id: 42,
                status: "awaiting_approval",
                runVersion: 1,
            },
            messages: [
                { id: 11, role: "user", content: "Activate the series" },
            ],
        });
        await act(async () => {
            listener({
                id: 3,
                event: "approval_required",
                data: { approvalId: 9, tool: "activate_plan_series" },
            });
            finish();
        });
        await waitFor(() =>
            expect(result.current.conversation.status).toBe(
                "awaiting_approval",
            ),
        );
        await waitFor(() =>
            expect(
                result.current.liveSteps.filter((step) =>
                    ["user", "tool", "tool_delta"].includes(step.type),
                ),
            ).toEqual([]),
        );
        expect(
            result.current.messages.filter(
                (message) => message.role === "user",
            ),
        ).toHaveLength(1);
        expect(result.current.running).toBe(false);
    });
});

describe("durable turn identity", () => {
    it("stops the acknowledged version rather than the last loaded version", async () => {
        const { useAgentConversation } =
            await import("./useAgentConversation.js");
        const ready = {
            conversation: { id: 42, status: "ready", runVersion: 5 },
            messages: [],
        };
        agentConversationService.get.mockResolvedValue(ready);
        let finish;
        agentConversationService.sendMessageStream.mockImplementationOnce(
            (_id, _text, _files, emit) => {
                emit({ event: "accepted", data: { runVersion: 6 } });
                return new Promise((resolve) => {
                    finish = resolve;
                });
            },
        );
        agentConversationService.cancel.mockResolvedValueOnce({
            id: 42,
            status: "ready",
            runVersion: 6,
        });
        const { result } = renderHook(() =>
            useAgentConversation({ conversationId: "42" }),
        );
        await waitFor(() => expect(result.current.loading).toBe(false));
        let sending;
        act(() => {
            sending = result.current.sendMessage("run");
        });
        await act(async () => {
            await result.current.cancelTurn();
        });
        expect(agentConversationService.cancel).toHaveBeenCalledWith(
            "42",
            { runVersion: 6 },
            expect.any(Object),
        );
        await act(async () => {
            finish();
            await sending;
        });
    });

    it("retries a stop that overtook the submit only on that stream's acknowledgement", async () => {
        const { useAgentConversation } =
            await import("./useAgentConversation.js");
        agentConversationService.get.mockResolvedValue({
            conversation: { id: 42, status: "ready", runVersion: 2 },
            messages: [],
        });
        let finish, emit;
        agentConversationService.sendMessageStream.mockImplementationOnce(
            (_id, _text, _files, listener) => {
                emit = listener;
                return new Promise((resolve) => {
                    finish = resolve;
                });
            },
        );
        agentConversationService.cancel
            .mockRejectedValueOnce({ status: 409 })
            .mockResolvedValueOnce({ id: 42, status: "ready", runVersion: 3 });
        const { result } = renderHook(() =>
            useAgentConversation({ conversationId: "42" }),
        );
        await waitFor(() => expect(result.current.loading).toBe(false));
        let sending, stopping;
        act(() => {
            sending = result.current.sendMessage("run");
            stopping = result.current.cancelTurn();
        });
        const { clientTurnId } =
            agentConversationService.sendMessageStream.mock.calls[0][4];
        expect(agentConversationService.cancel).toHaveBeenCalledTimes(1);
        await act(async () => {
            emit({ event: "accepted", data: { runVersion: 3 } });
            await stopping;
        });
        expect(agentConversationService.cancel).toHaveBeenLastCalledWith(
            "42",
            { clientTurnId, runVersion: 3 },
            expect.any(Object),
        );
        await act(async () => {
            finish();
            await sending;
        });
    });

    it("never rewrites the original on a 402 and reuses the fork on retry", async () => {
        const { useAgentConversation } =
            await import("./useAgentConversation.js");
        const original = {
            conversation: { id: 42, status: "ready", runVersion: 3 },
            messages: [{ id: 12, role: "user", content: "original" }],
        };
        agentConversationService.get.mockResolvedValue(original);
        agentConversationService.fork.mockResolvedValue({
            conversation: { id: 88, status: "ready" },
        });
        agentConversationService.sendMessageStream
            .mockRejectedValueOnce(
                Object.assign(new Error("unavailable"), { status: 402 }),
            )
            .mockImplementationOnce(async (_id, _text, _files, emit) =>
                emit({ event: "accepted", data: { runVersion: 4 } }),
            );
        const { result } = renderHook(() =>
            useAgentConversation({ conversationId: "42" }),
        );
        await waitFor(() => expect(result.current.loading).toBe(false));
        await act(async () => {
            await expect(
                result.current.forkConversation(12, "edit", []),
            ).rejects.toMatchObject({ status: 402 });
        });
        expect(result.current.conversation.id).toBe(42);
        expect(result.current.messages[0].content).toBe("original");
        await act(async () => {
            expect(await result.current.forkConversation(12, "edit", [])).toBe(
                88,
            );
        });
        const key = agentConversationService.fork.mock.calls[0][2];
        expect(agentConversationService.fork.mock.calls[1][2]).toBe(key);
        expect(
            agentConversationService.sendMessageStream,
        ).toHaveBeenCalledTimes(2);
        for (const call of agentConversationService.sendMessageStream.mock
            .calls) {
            expect(call[0]).toBe(88);
            expect(call[4].clientTurnId).toBe(key);
        }
    });
});

it("discards a slow project draft response after switching folders before the first send", async () => {
    const { useAgentConversation } = await import("./useAgentConversation.js");
    let resolve;
    agentConversationService.create.mockImplementationOnce(
        () =>
            new Promise((done) => {
                resolve = done;
            }),
    );
    const { result, rerender } = renderHook(
        (projectId) =>
            useAgentConversation({ conversationId: null, projectId }),
        { initialProps: 11 },
    );
    let pending;
    act(() => {
        pending = result.current.createConversation("first");
    });
    expect(agentConversationService.create).toHaveBeenCalledWith(
        "first",
        expect.objectContaining({
            projectId: 11,
            requestId: expect.any(String),
        }),
    );
    rerender(12);
    await act(async () => {
        resolve({ conversation: { id: 8, projectId: 11 }, messages: [] });
        expect(await pending).toBeNull();
    });
    expect(result.current.liveSteps).toEqual([]);
    expect(agentConversationService.sendMessageStream).not.toHaveBeenCalled();
});

it("streams compaction_start into compaction_end before continuing answer output and deduplicates durable compaction rows on replay", async () => {
    const { useAgentConversation } = await import("./useAgentConversation.js");
    agentConversationService.get.mockResolvedValueOnce({
        conversation: { id: 42, status: "ready", runVersion: 18 },
        messages: [],
    });
    let emit, finishStream;
    agentConversationService.sendMessageStream.mockImplementationOnce(
        (_id, _text, _files, listener) => {
            emit = listener;
            return new Promise((resolve) => {
                finishStream = resolve;
            });
        },
    );

    const { result } = renderHook(() =>
        useAgentConversation({ conversationId: "42" }),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));

    let pendingSend;
    act(() => {
        pendingSend = result.current.sendMessage("继续第19轮");
    });

    await act(async () => {
        emit({ id: 1, event: "accepted", data: { runVersion: 19 } });
        emit({ id: 2, event: "started", data: { runVersion: 19 } });
        emit({
            id: 3,
            event: "compaction_start",
            data: {
                compactionId: "compact-19-turn",
                trigger: "turn",
                beforeMessages: 38,
                archivedMessages: 22,
                beforeTokens: 64000,
            },
        });
    });

    expect(result.current.liveSteps).toEqual(
        expect.arrayContaining([
            expect.objectContaining({
                type: "compaction",
                compactionId: "compact-19-turn",
                status: "running",
                archivedMessages: 22,
            }),
        ]),
    );

    await act(async () => {
        emit({
            id: 4,
            event: "compaction_end",
            data: {
                compactionId: "compact-19-turn",
                trigger: "turn",
                mode: "semantic",
                archivedMessages: 22,
                beforeTokens: 64000,
                afterTokens: 18000,
                summary: "【主要目标与意图】\n用户目标：继续推进项目",
                elapsedMs: 1200,
            },
        });
        emit({
            id: 5,
            event: "answer",
            data: "压缩完成，继续处理第19轮内容。",
        });
    });

    expect(result.current.liveSteps).toEqual(
        expect.arrayContaining([
            expect.objectContaining({
                type: "compaction",
                compactionId: "compact-19-turn",
                status: "done",
                afterTokens: 18000,
                summary: "【主要目标与意图】\n用户目标：继续推进项目",
            }),
            expect.objectContaining({
                type: "answer",
                content: "压缩完成，继续处理第19轮内容。",
            }),
        ]),
    );

    agentConversationService.get.mockResolvedValueOnce({
        conversation: { id: 42, status: "ready", runVersion: 19 },
        messages: [
            {
                id: 101,
                runVersion: 19,
                role: "user",
                kind: "message",
                content: "继续第19轮",
            },
            {
                id: 102,
                runVersion: 19,
                role: "assistant",
                kind: "compaction",
                content: "【主要目标与意图】\n用户目标：继续推进项目",
                compactionMeta: {
                    archivedMessages: 22,
                    beforeTokens: 64000,
                    afterTokens: 18000,
                },
            },
            {
                id: 103,
                runVersion: 19,
                role: "assistant",
                kind: "answer",
                content: "压缩完成，继续处理第19轮内容。",
            },
        ],
    });

    await act(async () => {
        finishStream();
        await pendingSend;
    });

    expect(result.current.liveSteps).toEqual([]);
    expect(result.current.messages.some((m) => m.kind === "compaction")).toBe(
        true,
    );
});
