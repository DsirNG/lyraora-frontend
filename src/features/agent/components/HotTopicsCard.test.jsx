import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createInstance } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import zh from "@/locales/zh";
import en from "@/locales/en";
import http from "@api";
import HotTopicsCard from "./HotTopicsCard";
import AgentResultCard from "./AgentResultCard";

const toast = vi.hoisted(() => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
}));

vi.mock("@api", () => ({
    default: { post: vi.fn() },
    isRequestCancelled: (error) => error?.name === "CanceledError",
}));
vi.mock("@shared/hooks/useToast", () => ({ useToast: () => toast }));

const topic = {
    id: "weibo:示例热点",
    platform: "weibo",
    platformName: "微博",
    rank: 1,
    title: "示例热点标题",
    url: "https://example.com/hot/1",
    hot: 9475000,
    hotLabel: "947.5万",
    tag: "热",
    verdict: "recommend",
    verdictLabel: "推荐发",
    angle: "借用反差句式切入",
    category: "社会",
    lifecycle: "rising",
    lifecycleLabel: "上升期",
    rankDelta: 3,
    previousRank: 4,
    score: {
        total: 82,
        breakdown: {
            heat: 90,
            momentum: 70,
            platformFit: 80,
            differentiation: 75,
            emotion: 65,
            accountFit: 85,
        },
        confidence: "medium",
        confidenceReason: "基于榜单排名与历史快照，未含账号历史表现数据",
    },
    fetchedAt: "2026-12-14T02:28:00.000Z",
};

const result = {
    ok: true,
    topics: [topic],
    generatedAt: "2026-12-14T02:30:00.000Z",
    note: "评分仅为排序参考，不是爆款概率",
};

async function renderCard(props = {}, language = "zh") {
    const instance = createInstance();
    await instance.use(initReactI18next).init({
        lng: language,
        resources: { zh: { translation: zh }, en: { translation: en } },
        interpolation: { escapeValue: false },
    });
    return render(
        <I18nextProvider i18n={instance}>
            <MemoryRouter>
                <HotTopicsCard result={result} {...props} />
            </MemoryRouter>
        </I18nextProvider>,
    );
}

describe("HotTopicsCard", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("renders topic details, verdict stamp, score breakdown and disclaimer", async () => {
        await renderCard();
        expect(screen.getByText("今日爆款选题")).toBeInTheDocument();
        expect(
            screen.getByText("评分仅为排序参考，不是爆款概率"),
        ).toBeInTheDocument();
        expect(screen.getByText(/生成于/)).toBeInTheDocument();
        expect(screen.getByText("微博")).toBeInTheDocument();
        expect(screen.getByText("#1")).toBeInTheDocument();
        expect(screen.getByText(/热度 947\.5万/)).toBeInTheDocument();
        expect(screen.getByText("推荐发")).toBeInTheDocument();
        expect(screen.getByText(/上升期/)).toBeInTheDocument();
        expect(screen.getByText("▲3")).toBeInTheDocument();
        expect(screen.getByText(/发法：借用反差句式切入/)).toBeInTheDocument();
        expect(screen.getByText("评分 82")).toBeInTheDocument();
        expect(screen.getByText(/置信度：中/)).toBeInTheDocument();
        expect(
            screen.getByText("基于榜单排名与历史快照，未含账号历史表现数据"),
        ).toBeInTheDocument();
        for (const label of [
            "热度",
            "势头",
            "平台适配",
            "差异化",
            "情绪共鸣",
            "账号适配",
        ])
            expect(screen.getByText(label)).toBeInTheDocument();
        expect(screen.getByText(/抓取于/)).toBeInTheDocument();
        const titleLink = screen.getByRole("link", { name: "示例热点标题" });
        expect(titleLink).toHaveAttribute("href", "https://example.com/hot/1");
        expect(titleLink).toHaveAttribute("target", "_blank");
        expect(titleLink).toHaveAttribute("rel", "noopener noreferrer");
        expect(screen.getByRole("link", { name: /原帖/ })).toHaveAttribute(
            "href",
            "https://example.com/hot/1",
        );
    });

    it("is dispatched by AgentResultCard for query_hot_topics", async () => {
        const instance = createInstance();
        await instance.use(initReactI18next).init({
            lng: "zh",
            resources: { zh: { translation: zh } },
            interpolation: { escapeValue: false },
        });
        render(
            <I18nextProvider i18n={instance}>
                <MemoryRouter>
                    <AgentResultCard
                        tool="query_hot_topics"
                        result={{ tool: "query_hot_topics", result }}
                    />
                </MemoryRouter>
            </I18nextProvider>,
        );
        expect(screen.getByText("示例热点标题")).toBeInTheDocument();
    });

    it("saves a topic via the API, toasts success and disables the button", async () => {
        http.post.mockResolvedValue({
            saved: true,
            alreadySaved: false,
            topic,
        });
        await renderCard();
        fireEvent.click(screen.getByRole("button", { name: "存选题" }));
        await waitFor(() =>
            expect(
                screen.getByRole("button", { name: "已保存" }),
            ).toBeDisabled(),
        );
        expect(http.post).toHaveBeenCalledWith(
            "/api/hot-topics/saved",
            { topic },
            { _silent: true },
        );
        expect(toast.success).toHaveBeenCalledWith("选题已保存");
    });

    it("treats alreadySaved as saved and toasts info", async () => {
        http.post.mockResolvedValue({
            saved: true,
            alreadySaved: true,
            topic,
        });
        await renderCard();
        fireEvent.click(screen.getByRole("button", { name: "存选题" }));
        await waitFor(() =>
            expect(
                screen.getByRole("button", { name: "已保存" }),
            ).toBeDisabled(),
        );
        expect(toast.info).toHaveBeenCalledWith("该选题已在选题库中");
    });

    it("toasts an error on save failure and keeps the button usable", async () => {
        http.post.mockRejectedValue(new Error("boom"));
        await renderCard();
        const button = screen.getByRole("button", { name: "存选题" });
        fireEvent.click(button);
        await waitFor(() =>
            expect(toast.error).toHaveBeenCalledWith("保存选题失败，请重试"),
        );
        expect(button).not.toBeDisabled();
    });

    it("does not toast when the save request is cancelled", async () => {
        const cancelled = new Error("Request cancelled");
        cancelled.name = "CanceledError";
        http.post.mockRejectedValue(cancelled);
        await renderCard();
        fireEvent.click(screen.getByRole("button", { name: "存选题" }));
        await waitFor(() =>
            expect(
                screen.getByRole("button", { name: "存选题" }),
            ).not.toBeDisabled(),
        );
        expect(toast.error).not.toHaveBeenCalled();
    });

    it("sends the contract prompt into the conversation via onPrompt", async () => {
        const onPrompt = vi.fn().mockResolvedValue(true);
        await renderCard({ onPrompt });
        fireEvent.click(screen.getByRole("button", { name: "指定生成" }));
        await waitFor(() =>
            expect(onPrompt).toHaveBeenCalledWith(
                "按这条热点帮我生成内容：示例热点标题。发法参考：借用反差句式切入。请先问我目标平台和形式，或按我的账号方向直接给一版草稿，发布前让我确认。",
            ),
        );
    });

    it("toasts an error when onPrompt reports the prompt was not sent", async () => {
        const onPrompt = vi.fn().mockResolvedValue(false);
        await renderCard({ onPrompt });
        fireEvent.click(screen.getByRole("button", { name: "指定生成" }));
        await waitFor(() =>
            expect(toast.error).toHaveBeenCalledWith("指定生成失败，请重试"),
        );
    });

    it("links to the full hot-topics page from the card footer", async () => {
        await renderCard();
        const link = screen.getByRole("link", { name: "查看全部榜单" });
        expect(link).toHaveAttribute("href", "/workspace/hot-topics");
    });

    it("renders empty and error states gracefully", async () => {
        const { unmount } = await renderCard({
            result: { ok: true, topics: [], generatedAt: result.generatedAt },
        });
        expect(
            screen.getByText(/暂时没有可推荐的热点选题/),
        ).toBeInTheDocument();
        unmount();
        await renderCard({
            result: { ok: false, error: "热点服务未启用" },
        });
        expect(screen.getByRole("alert")).toHaveTextContent("热点服务未启用");
    });
});
