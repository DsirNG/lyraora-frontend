import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import PlatformArticleList from "./PlatformArticleList";

const t = (key) => key;

const base = {
    t,
    platform: "juejin",
    loading: false,
    loadingMore: false,
    error: false,
    hasMore: false,
    onRefresh: vi.fn(),
    onLoadMore: vi.fn(),
    onOpenPost: vi.fn(),
    onUnsync: vi.fn(),
};

const records = [
    {
        externalId: "9001",
        title: "Platform only",
        url: "https://juejin.cn/post/9001",
        kind: "published",
        status: "已发布",
        publishedAt: "2026-12-10T00:00:00.000Z",
        postId: null,
    },
    {
        externalId: "9002",
        title: "Synced from site",
        url: "https://juejin.cn/post/9002",
        kind: "draft",
        status: "草稿",
        publishedAt: "2026-12-10T00:00:00.000Z",
        postId: 17,
    },
];

describe("platform article list", () => {
    it("links every article but only offers site actions for synced ones", () => {
        render(<PlatformArticleList {...base} records={records} />);
        expect(
            screen.getAllByRole("link", { name: /articleSync.viewOnPlatform/ }),
        ).toHaveLength(2);
        // 只有本站同步过去的文章才有「本站同步」标识、站内入口与取消同步。
        expect(screen.getAllByText("articleSync.syncedFromSite")).toHaveLength(1);
        expect(screen.getAllByText("articleSync.openLocalPost")).toHaveLength(1);
        expect(
            screen.getAllByRole("button", { name: "articleSync.unsync" }),
        ).toHaveLength(1);

        fireEvent.click(screen.getByText("articleSync.openLocalPost"));
        expect(base.onOpenPost).toHaveBeenCalledWith(17);
        fireEvent.click(
            screen.getByRole("button", { name: "articleSync.unsync" }),
        );
        expect(base.onUnsync).toHaveBeenCalledWith(records[1]);
    });

    it("renders the platform status instead of the derived kind label", () => {
        render(<PlatformArticleList {...base} records={records} />);
        expect(screen.getByText("已发布")).toBeInTheDocument();
        expect(screen.getByText("草稿")).toBeInTheDocument();
    });

    it("keeps an unlinked article without a jump affordance", () => {
        render(
            <PlatformArticleList
                {...base}
                records={[{ ...records[0], url: null }]}
            />,
        );
        expect(screen.queryAllByRole("link")).toHaveLength(0);
    });

    it("offers no delete affordance for a WeChat draft", () => {
        render(
            <PlatformArticleList
                {...base}
                platform="wechat_mp"
                onUnsync={undefined}
                records={[
                    {
                        externalId: "media-1",
                        title: "公众号草稿",
                        url: null,
                        kind: "draft",
                        status: "草稿箱",
                        publishedAt: "2026-12-10T00:00:00.000Z",
                        postId: 88,
                    },
                ]}
            />,
        );
        expect(screen.getByText("公众号草稿")).toBeInTheDocument();
        expect(screen.getByText("草稿箱")).toBeInTheDocument();
        // 站内入口还在（能跳回本站文章），但没有删除按钮。
        expect(screen.getByText("articleSync.openLocalPost")).toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "articleSync.unsync" }),
        ).toBeNull();
    });

    it("deletes a platform-only article without leaving the console", () => {
        const onDeletePlatform = vi.fn();
        render(
            <PlatformArticleList
                {...base}
                onDeletePlatform={onDeletePlatform}
                records={records}
            />,
        );
        // 只有没经过本站的那一篇可以直接删；本站同步过的走取消同步。
        const deleteButtons = screen.getAllByRole("button", {
            name: "articleSync.deleteOnPlatform",
        });
        expect(deleteButtons).toHaveLength(1);
        fireEvent.click(deleteButtons[0]);
        expect(onDeletePlatform).toHaveBeenCalledWith(records[0]);
        expect(onDeletePlatform).toHaveBeenCalledTimes(1);
    });

    it("hides the delete affordance when the platform cannot delete", () => {
        render(
            <PlatformArticleList
                {...base}
                onDeletePlatform={undefined}
                records={records}
            />,
        );
        expect(
            screen.queryByRole("button", {
                name: "articleSync.deleteOnPlatform",
            }),
        ).toBeNull();
    });
    it("labels native WeChat pictures independently of draft or published status", () => {
        const translate = (key, options) => options ? `${key}:${options.count}` : key;
        render(<PlatformArticleList {...base} platform="wechat_mp" t={translate} records={[
            { ...records[0], articleType: "newspic", imageCount: 6 },
            { ...records[1], articleType: "news" },
        ]} />);
        expect(screen.getByText(/articleSync.pictureType/)).toHaveTextContent("articleSync.pictureCount:6");
        expect(screen.getByText("articleSync.articleType")).toBeInTheDocument();
        expect(screen.getByText("已发布")).toBeInTheDocument();
    });
});
