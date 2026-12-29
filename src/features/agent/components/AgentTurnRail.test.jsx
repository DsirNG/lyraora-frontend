import React, { createRef } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AgentTurnRail from "./AgentTurnRail";
import {
    buildConversationTurns,
    parseBoldSegments,
    stripMarkdownSnippet,
} from "../utils/turnNavigation";

const t = (key, vars = {}) => {
    const map = {
        "blog.agentChat.turnRail.label": "对话轮次导航",
        "blog.agentChat.turnRail.jumpToTurn": `跳转到第 ${vars.index} 轮：${vars.title}`,
        "blog.agentChat.turnRail.bookmark": "收藏此轮",
        "blog.agentChat.turnRail.unbookmark": "取消收藏",
        "blog.agentChat.turnRail.pendingReply": "等待回复…",
        "agentCards.submitted": "已提交测试答案",
    };
    return map[key] ?? key;
};

describe("turnNavigation utils", () => {
    it("strips block markdown and balances clipped bold markers", () => {
        const cleaned = stripMarkdownSnippet(
            "### 小结\n查了 [官方文档](https://example.com)，**建议采用 10,000 字符自动转附件**。\n```js\nconst a = 1;\n```",
        );
        expect(cleaned).toBe("小结 查了 官方文档，**建议采用 10,000 字符自动转附件**。");
        expect(parseBoldSegments(cleaned)).toEqual([
            { text: "小结 查了 官方文档，", bold: false },
            { text: "建议采用 10,000 字符自动转附件", bold: true },
            { text: "。", bold: false },
        ]);
    });

    it("groups persisted messages and live steps while skipping steering entries", () => {
        const timeline = [
            { id: 10, role: "user", content: "这个是什么情况？" },
            { id: 11, role: "assistant", kind: "answer", content: "这是 **后端限制** 导致。" },
            { id: 12, role: "user", steeringId: 99, content: "中途补充" },
            { id: 13, role: "user", content: "正常的3,000也太少了吧" },
        ];
        const steps = [
            { type: "user", content: "第三轮实时提问" },
            { type: "answer", content: "正在生成 **流式回复**" },
        ];
        const turns = buildConversationTurns(timeline, steps, t);
        expect(turns).toHaveLength(3);
        expect(turns[0]).toMatchObject({ id: "10", title: "这个是什么情况？", snippet: "这是 **后端限制** 导致。" });
        expect(turns[1]).toMatchObject({ id: "13", title: "正常的3,000也太少了吧", snippet: "" });
        expect(turns[2]).toMatchObject({ id: "live-0", title: "第三轮实时提问", snippet: "正在生成 **流式回复**" });
    });
});

describe("AgentTurnRail", () => {
    afterEach(() => {
        window.localStorage.clear();
        vi.useRealTimers();
    });

    it("hides when fewer than 2 turns exist", () => {
        const ref = createRef();
        const { container } = render(
            <AgentTurnRail
                turns={[{ id: "1", title: "单轮", snippet: "回复" }]}
                scrollContainerRef={ref}
                onJumpToTurn={vi.fn()}
                conversationId="42"
                t={t}
            />,
        );
        expect(container.firstChild).toBeNull();
    });

    it("previews hovered turn, bookmarks to localStorage, and delegates turn jump", async () => {
        const container = document.createElement("div");
        const anchor1 = document.createElement("div");
        anchor1.setAttribute("data-turn-anchor", "10");
        anchor1.getBoundingClientRect = () => ({ top: 40, height: 80 });
        const anchor2 = document.createElement("div");
        anchor2.setAttribute("data-turn-anchor", "20");
        anchor2.getBoundingClientRect = () => ({ top: 420, height: 80 });
        container.appendChild(anchor1);
        container.appendChild(anchor2);
        Object.defineProperty(container, "clientHeight", { value: 600 });
        container.scrollTop = 0;
        container.getBoundingClientRect = () => ({ top: 0, height: 600 });

        const scrollRef = { current: container };
        const onJumpToTurn = vi.fn();
        const turns = [
            { id: "10", title: "第一轮提问", snippet: "这里有 **关键结论**。" },
            { id: "20", title: "第二轮提问", snippet: "这是第二轮回复摘要。" },
        ];

        render(
            <AgentTurnRail
                turns={turns}
                scrollContainerRef={scrollRef}
                onJumpToTurn={onJumpToTurn}
                conversationId="88"
                t={t}
            />,
        );

        const firstTick = screen.getByRole("button", { name: "跳转到第 1 轮：第一轮提问" });
        const secondTick = screen.getByRole("button", { name: "跳转到第 2 轮：第二轮提问" });

        fireEvent.mouseEnter(firstTick);
        expect(await screen.findByText("第一轮提问")).toBeInTheDocument();
        expect(screen.getByText("关键结论").tagName).toBe("STRONG");

        const bookmarkBtn = screen.getByRole("button", { name: "收藏此轮" });
        fireEvent.click(bookmarkBtn);
        expect(screen.getByRole("button", { name: "取消收藏" })).toHaveAttribute("aria-pressed", "true");
        expect(JSON.parse(window.localStorage.getItem("dinqor.agent.turnBookmarks.88"))).toEqual(["10"]);

        fireEvent.click(secondTick);
        expect(onJumpToTurn).toHaveBeenCalledWith("20", false);
        expect(secondTick).toHaveAttribute("aria-current", "location");

        fireEvent.keyDown(screen.getByRole("navigation", { name: "对话轮次导航" }), { key: "Escape" });
        await waitFor(() => {
            expect(screen.queryByRole("region", { name: "第一轮提问" })).not.toBeInTheDocument();
        });
    });
});
