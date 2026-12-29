import { fireEvent, render, screen } from "@testing-library/react";
import { createInstance } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { describe, expect, it, vi } from "vitest";
import zh from "@/locales/zh";
import en from "@/locales/en";
import AgentSubagentPanel from "./AgentSubagentPanel";
import {
    arrangeTimelineWithSubagents,
    collectConversationSubagents,
    normalizeSubagentRecord,
} from "./subagentModel";

function makeI18n(lng = "zh") {
    const i18n = createInstance();
    i18n.use(initReactI18next).init({
        lng,
        fallbackLng: "zh",
        resources: {
            zh: { translation: zh },
            en: { translation: en },
        },
        interpolation: { escapeValue: false },
    });
    return i18n;
}

describe("AgentSubagentPanel", () => {
    it("renders subagent transcript, model/effort badge, collapsible tool group, and list switching", () => {
        const availableModels = [
            {
                model: "gpt-6.3-astra",
                label: "GPT-6.3 Astra",
                reasoningEfforts: ["low", "medium", "high"],
            },
        ];

        const first = normalizeSubagentRecord(
            {
                id: "t-1",
                kind: "trace",
                tool: "delegate_subtask",
                invocationId: "inv-1",
                status: "running",
                model: "gpt-6.3-astra",
                reasoning: "high",
                subagent: {
                    name: "Frontend integration",
                    objective: "补齐页面交互测试",
                    step: 2,
                    maxSteps: 5,
                    status: "running",
                    entries: [
                        {
                            id: "s1-text",
                            kind: "text",
                            step: 1,
                            text: "我会按前端规范和项目测试技能补页面交互测试，覆盖中途发送、失败保留草稿和独立停止。",
                        },
                        {
                            id: "s1-t1",
                            kind: "tool",
                            step: 1,
                            tool: "query_posts",
                            args: { search: "交互测试" },
                            status: "done",
                            durationMs: 320,
                            summary: "找到 2 篇测试约定文档",
                        },
                        {
                            id: "s1-t2",
                            kind: "tool",
                            step: 1,
                            tool: "query_plans",
                            args: { search: "frontend" },
                            status: "done",
                            durationMs: 180,
                            summary: "找到 1 条前端计划",
                        },
                    ],
                },
                stepDeltas: {
                    1: "应忽略已落盘的旧草稿",
                    2: "正在继续核对剩余用例",
                },
            },
            0,
            { t: (key) => key },
        );

        const second = normalizeSubagentRecord(
            {
                id: "t-2",
                kind: "trace",
                tool: "delegate_subtask",
                invocationId: "inv-2",
                status: "done",
                result: {
                    result: {
                        ok: true,
                        name: "Runtime review",
                        objective: "检查运行时并发锁",
                        completed: true,
                        durationMs: 4100,
                        findings: "运行时锁校验通过。",
                    },
                },
            },
            1,
            { t: (key) => key },
        );

        const onSelect = vi.fn();
        const onShowOverview = vi.fn();
        const onClose = vi.fn();

        const { rerender } = render(
            <I18nextProvider i18n={makeI18n("zh")}>
                <AgentSubagentPanel
                    subagents={[first, second]}
                    activeSubagentId="inv-1"
                    viewMode="detail"
                    availableModels={availableModels}
                    onSelectSubagent={onSelect}
                    onShowOverview={onShowOverview}
                    onClose={onClose}
                />
            </I18nextProvider>,
        );

        expect(screen.getByText("子智能体")).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: "Frontend integration" })).toBeInTheDocument();
        expect(screen.getByTestId("subagent-model-meta")).toHaveTextContent("GPT-6.3 Astra · 高");
        expect(screen.getByText(/我会按前端规范和项目测试技能补页面交互测试/)).toBeInTheDocument();
        expect(screen.queryByText("应忽略已落盘的旧草稿")).toBeNull();
        expect(screen.getByText(/正在继续核对剩余用例/)).toBeInTheDocument();

        const toolToggle = screen.getByRole("button", { name: /已运行 2 个工具/ });
        expect(toolToggle).toHaveAttribute("aria-expanded", "false");
        fireEvent.click(toolToggle);
        expect(toolToggle).toHaveAttribute("aria-expanded", "true");
        expect(screen.getByText("query_posts")).toBeInTheDocument();
        expect(screen.getByText("query_plans")).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "返回子智能体列表" }));
        expect(onShowOverview).toHaveBeenCalledTimes(1);

        rerender(
            <I18nextProvider i18n={makeI18n("zh")}>
                <AgentSubagentPanel
                    subagents={[first, second]}
                    activeSubagentId="inv-1"
                    viewMode="overview"
                    availableModels={availableModels}
                    onSelectSubagent={onSelect}
                    onShowOverview={onShowOverview}
                    onClose={onClose}
                />
            </I18nextProvider>,
        );

        expect(screen.getByText("子智能体列表")).toBeInTheDocument();
        fireEvent.click(screen.getByText("Runtime review"));
        expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ invocationId: "inv-2" }));

        fireEvent.click(screen.getByRole("button", { name: "关闭子智能体面板" }));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("collectConversationSubagents merges live steps over durable timeline and groups consecutive entries", () => {
        const timeline = [
            {
                id: "m-1",
                kind: "trace",
                tool: "delegate_subtask",
                invocationId: "inv-a",
                status: "done",
                result: { ok: true, name: "Alpha", findings: "Done A" },
            },
            { id: "m-2", kind: "answer", role: "assistant", content: "Final answer" },
        ];
        const steps = [
            {
                id: "live-1",
                type: "trace",
                tool: "delegate_subtask",
                invocationId: "inv-b",
                status: "running",
                args: { name: "Beta", objective: "Live check" },
            },
        ];

        const grouped = arrangeTimelineWithSubagents(timeline);
        expect(grouped).toHaveLength(2);
        expect(grouped[0].kind).toBe("subagent_group");
        expect(grouped[0].items).toHaveLength(1);

        const subagents = collectConversationSubagents(timeline, steps);
        expect(subagents.map((item) => item.name)).toEqual(["Alpha", "Beta"]);
        expect(subagents[1].status).toBe("running");

        const ultraRecord = normalizeSubagentRecord(
            {
                id: "t-u",
                kind: "trace",
                tool: "delegate_subtask",
                invocationId: "inv-u",
                status: "running",
                model: "gpt-6.3-astra",
                reasoning: "ultra",
            },
            0,
        );
        expect(ultraRecord.reasoning).toBe("ultra");
    });

    it("formats Ultra reasoning badge cleanly in AgentSubagentPanel", () => {
        const ultraItem = normalizeSubagentRecord(
            {
                id: "t-ultra",
                kind: "trace",
                tool: "delegate_subtask",
                invocationId: "inv-ultra",
                status: "running",
                model: "gpt-6.3-astra",
                reasoning: "ultra",
                args: { name: "Evidence review", objective: "Parallel check" },
            },
            0,
        );
        render(
            <I18nextProvider i18n={makeI18n("zh")}>
                <AgentSubagentPanel
                    subagents={[ultraItem]}
                    activeSubagentId="inv-ultra"
                    viewMode="detail"
                />
            </I18nextProvider>,
        );
        expect(screen.getByTestId("subagent-model-meta")).toHaveTextContent(
            "GPT-6.3 Astra · Ultra",
        );
    });
});
