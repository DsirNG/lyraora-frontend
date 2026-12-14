import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createInstance } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import zh from "@/locales/zh";
import en from "@/locales/en";
import http from "@api";
import HotTopicsPage from "./HotTopicsPage";

const toast = vi.hoisted(() => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
}));

vi.mock("@api", () => ({
    default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
    isRequestCancelled: (error) => error?.name === "CanceledError",
}));
vi.mock("@shared/hooks/useToast", () => ({ useToast: () => toast }));

const makeTopic = (overrides = {}) => ({
    id: "xiaohongshu:示例热点",
    platform: "xiaohongshu",
    platformName: "小红书",
    rank: 1,
    title: "示例热点标题",
    url: "https://example.com/hot/1",
    hot: 9475000,
    hotLabel: "947.5万",
    tag: "热",
    verdict: "recommend",
    verdictLabel: "推荐发",
    angle: "借用反差句式切入",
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
    },
    fetchedAt: "2026-12-14T02:28:00.000Z",
    ...overrides,
});

const cautionTopic = makeTopic({
    id: "weibo:时政热点",
    platform: "weibo",
    platformName: "微博",
    rank: 2,
    title: "时政热点标题",
    verdict: "caution",
    verdictLabel: "慎蹭",
});
const savedTopic = makeTopic({
    id: "douyin:已存热点",
    platform: "douyin",
    platformName: "抖音",
    title: "已存热点标题",
    savedId: "saved-1",
});

const boardsData = {
    boards: [
        {
            platform: "xiaohongshu",
            platformName: "小红书",
            boardName: "热榜",
            fetchedAt: "2026-12-14T02:28:00.000Z",
            items: [makeTopic()],
        },
        {
            platform: "weibo",
            platformName: "微博",
            boardName: "热搜",
            fetchedAt: "2026-12-14T02:28:00.000Z",
            items: [cautionTopic],
        },
    ],
    generatedAt: "2026-12-14T02:30:00.000Z",
};

function AgentProbe() {
    const location = useLocation();
    return <div>agent:{decodeURIComponent(location.search)}</div>;
}

async function renderPage() {
    const instance = createInstance();
    await instance.use(initReactI18next).init({
        lng: "zh",
        resources: { zh: { translation: zh }, en: { translation: en } },
        interpolation: { escapeValue: false },
    });
    return render(
        <I18nextProvider i18n={instance}>
            <MemoryRouter initialEntries={["/workspace/hot-topics"]}>
                <Routes>
                    <Route
                        path="/workspace/hot-topics"
                        element={<HotTopicsPage />}
                    />
                    <Route path="/workspace/agent" element={<AgentProbe />} />
                </Routes>
            </MemoryRouter>
        </I18nextProvider>,
    );
}

describe("HotTopicsPage", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        http.get.mockImplementation((url) =>
            Promise.resolve(
                url.endsWith("/boards") ? boardsData : { topics: [savedTopic] },
            ),
        );
        http.post.mockResolvedValue({
            saved: true,
            alreadySaved: false,
            topic: makeTopic(),
        });
        http.delete.mockResolvedValue({ deleted: true });
    });

    it("renders boards and filters by platform and verdict", async () => {
        await renderPage();
        expect(await screen.findByText("示例热点标题")).toBeInTheDocument();
        expect(screen.getByText("时政热点标题")).toBeInTheDocument();
        expect(
            screen.getByText("评分仅为排序参考，不是爆款概率"),
        ).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "微博" }));
        expect(screen.queryByText("示例热点标题")).not.toBeInTheDocument();
        expect(screen.getByText("时政热点标题")).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "全部平台" }));
        fireEvent.click(screen.getByRole("button", { name: "推荐发" }));
        expect(screen.getByText("示例热点标题")).toBeInTheDocument();
        expect(screen.queryByText("时政热点标题")).not.toBeInTheDocument();
    });

    it("saves a topic and marks it saved", async () => {
        await renderPage();
        await screen.findByText("示例热点标题");
        fireEvent.click(screen.getAllByRole("button", { name: "存选题" })[0]);
        await waitFor(() =>
            expect(http.post).toHaveBeenCalledWith(
                "/api/hot-topics/saved",
                { topic: expect.objectContaining({ title: "示例热点标题" }) },
                { _silent: true },
            ),
        );
        expect(toast.success).toHaveBeenCalled();
        await waitFor(() =>
            expect(
                screen.getByRole("button", { name: "已保存" }),
            ).toBeDisabled(),
        );
    });

    it("lists saved topics and deletes after confirmation", async () => {
        await renderPage();
        await screen.findByText("示例热点标题");
        fireEvent.click(screen.getByRole("tab", { name: /我的选题/ }));
        expect(screen.getByText("已存热点标题")).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: /删除/ }));
        expect(
            await screen.findByText(/确定要从选题库删除/),
        ).toBeInTheDocument();
        const confirmButtons = screen.getAllByRole("button", {
            name: /删除/,
        });
        fireEvent.click(confirmButtons[confirmButtons.length - 1]);

        await waitFor(() =>
            expect(http.delete).toHaveBeenCalledWith(
                "/api/hot-topics/saved/saved-1",
                {},
                { _silent: true },
            ),
        );
        await waitFor(() =>
            expect(screen.queryByText("已存热点标题")).not.toBeInTheDocument(),
        );
    });

    it("navigates to the agent with the generate prompt in ?q=", async () => {
        await renderPage();
        await screen.findByText("示例热点标题");
        fireEvent.click(screen.getAllByRole("button", { name: "指定生成" })[0]);
        expect(
            await screen.findByText(
                /agent:\?q=按这条热点帮我生成内容：示例热点标题/,
            ),
        ).toBeInTheDocument();
    });

    it("shows a friendly message when the feature is disabled (503)", async () => {
        http.get.mockRejectedValue(
            Object.assign(new Error("disabled"), { status: 503 }),
        );
        await renderPage();
        expect(
            await screen.findByText(/爆款选题功能尚未启用/),
        ).toBeInTheDocument();
    });
});
