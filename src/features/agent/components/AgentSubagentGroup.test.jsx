import { fireEvent, render, screen } from "@testing-library/react";
import { createInstance } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { describe, expect, it, vi } from "vitest";
import zh from "@/locales/zh";
import en from "@/locales/en";
import AgentSubagentGroup from "./AgentSubagentGroup";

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

describe("AgentSubagentGroup", () => {
    it("groups consecutive running subagents in Codex style and triggers panel open on click", () => {
        const onSelect = vi.fn();
        const items = [
            {
                id: "trace-1",
                kind: "trace",
                tool: "delegate_subtask",
                invocationId: "inv-1",
                status: "running",
                args: { name: "Runtime review", objective: "检查并发与取消恢复" },
            },
            {
                id: "trace-2",
                kind: "trace",
                tool: "delegate_subtask",
                invocationId: "inv-2",
                status: "running",
                args: { name: "Frontend integration", objective: "补齐页面交互测试" },
            },
            {
                id: "trace-3",
                kind: "trace",
                tool: "delegate_subtask",
                invocationId: "inv-3",
                status: "running",
                args: { name: "Tool recovery", objective: "验证断线重连防重" },
            },
        ];

        const { container } = render(
            <I18nextProvider i18n={makeI18n("zh")}>
                <AgentSubagentGroup
                    items={items}
                    activeSubagentId="inv-2"
                    onSelectSubagent={onSelect}
                />
            </I18nextProvider>,
        );

        expect(container.querySelector(".rounded-card")).toBeNull();
        expect(
            screen.getByText("Runtime review、Frontend integration 和 Tool recovery 开始工作"),
        ).toBeInTheDocument();

        const rows = container.querySelectorAll("[data-subagent-id]");
        expect(rows).toHaveLength(3);
        expect(rows[0]).toHaveTextContent("Runtime review");
        expect(rows[0]).toHaveTextContent("开始工作");
        expect(rows[1].className).toContain("bg-white/[0.07]");

        fireEvent.click(rows[1]);
        expect(onSelect).toHaveBeenCalledTimes(1);
        expect(onSelect.mock.calls[0][0].invocationId).toBe("inv-2");
        expect(onSelect.mock.calls[0][0].name).toBe("Frontend integration");
    });

    it("shows completed status, duration, and lets the user collapse or expand rows", () => {
        const items = [
            {
                id: "trace-done",
                kind: "trace",
                tool: "delegate_subtask",
                invocationId: "inv-done",
                status: "done",
                result: {
                    tool: "delegate_subtask",
                    result: {
                        ok: true,
                        name: "Frontend integration",
                        objective: "核查页面交互",
                        completed: true,
                        durationMs: 12000,
                        findings: "已完成全部测试核查。",
                    },
                },
            },
        ];

        render(
            <I18nextProvider i18n={makeI18n("zh")}>
                <AgentSubagentGroup items={items} />
            </I18nextProvider>,
        );

        expect(screen.getByText("Frontend integration 已完成")).toBeInTheDocument();
        expect(screen.getByText("已完成 · 12s")).toBeInTheDocument();

        const toggle = screen.getByRole("button", { name: "收起子智能体列表" });
        fireEvent.click(toggle);
        expect(screen.queryByText("已完成 · 12s")).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "展开子智能体列表" }));
        expect(screen.getByText("已完成 · 12s")).toBeInTheDocument();
    });
});
