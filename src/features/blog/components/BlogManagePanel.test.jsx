import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import BlogManagePanel from "./BlogManagePanel";
import { blogService } from "../services/blogService";

vi.mock("react-i18next", () => ({
    useTranslation: () => ({ t: (key) => key }),
    initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("@features/platformIntegrations", async (importOriginal) => {
    const actual = await importOriginal();
    return {
        ...actual,
        wechatMpService: {
            getConfig: vi.fn(() => Promise.resolve({ accountType: "personal" })),
        },
    };
});
vi.mock("@shared/hooks/useToast", () => ({
    useToast: () => ({ success: vi.fn() }),
}));
vi.mock("../services/blogService", () => ({
    BLOG_STATUS: { DRAFT: 0, PUBLISHED: 1 },
    blogService: {
        getMyBlogs: vi.fn(),
        getPlatformArticles: vi.fn(),
        unsyncFrom: vi.fn(),
        deletePlatformArticle: vi.fn(),
    },
}));
vi.mock("./manage/ArticleSyncModal", () => ({ default: ({ post }) => <div>Sync:{post.id}</div> }));
vi.mock("./manage/BlogPreviewModal", () => ({ default: () => null }));
vi.mock("./PlatformArticleList", () => ({
    default: ({ records, onOpenPost, onUnsync, onDeletePlatform }) => (
        <div>
            {records.map((record) => (
                <div key={record.externalId}>
                    {record.title}
                    {record.postId ? (
                        <>
                            <button onClick={() => onOpenPost(record.postId)}>
                                open
                            </button>
                            <button onClick={() => onUnsync(record)}>
                                unsync
                            </button>
                        </>
                    ) : null}
                    {!record.postId && onDeletePlatform ? (
                        <button onClick={() => onDeletePlatform(record)}>
                            delete-on-platform
                        </button>
                    ) : null}
                </div>
            ))}
        </div>
    ),
}));
vi.mock("./BlogManageTable", () => ({
    default: ({ posts, onEdit, onSync, onPageChange }) => (
        <div>
            {posts.map((post) => (
                <div key={post.id}>
                    {post.title}
                    <button onClick={() => onEdit(post)}>edit</button>
                    <button onClick={() => onSync(post)}>sync</button>
                </div>
            ))}
            <button onClick={() => onPageChange(2)}>page2</button>
        </div>
    ),
}));
const Location = () => <output>{useLocation().search}</output>;
const mount = () =>
    render(
        <MemoryRouter>
            <BlogManagePanel />
            <Location />
        </MemoryRouter>,
    );
beforeEach(() => {
    vi.clearAllMocks();
    blogService.getMyBlogs.mockResolvedValue({
        records: [{ id: 17, title: "Saved article" }],
        total: 21,
    });
    blogService.getPlatformArticles.mockResolvedValue({
        records: [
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
                kind: "published",
                status: "已发布",
                publishedAt: "2026-12-10T00:00:00.000Z",
                postId: 17,
            },
        ],
        cursor: null,
        hasMore: false,
    });
    blogService.unsyncFrom.mockResolvedValue({});
    blogService.deletePlatformArticle.mockResolvedValue({
        platform: "csdn",
        externalId: "9001",
    });
});

describe("article library", () => {
    it("loads persisted articles and resets pagination when filtering drafts", async () => {
        mount();
        await screen.findByText("Saved article");
        fireEvent.click(screen.getByText("page2"));
        await waitFor(() =>
            expect(blogService.getMyBlogs).toHaveBeenLastCalledWith(
                expect.objectContaining({ page: 2 }),
                expect.anything(),
            ),
        );
        fireEvent.click(
            screen.getByRole("button", {
                name: "profile.blogManage.status.draft",
            }),
        );
        await waitFor(() =>
            expect(blogService.getMyBlogs).toHaveBeenLastCalledWith(
                expect.objectContaining({ status: 0, page: 1 }),
                expect.anything(),
            ),
        );
    });
    it("opens the platform selection dialog for the saved article and preserves its edit ID", async () => {
        mount();
        await screen.findByText("Saved article");
        fireEvent.click(screen.getByText("sync"));
        expect(screen.getByText("Sync:17")).toBeInTheDocument();
        fireEvent.click(screen.getByText("edit"));
        expect(screen.getByText("?tab=publish&id=17")).toBeInTheDocument();
    });
    it("switches to a platform account and marks the articles synced from this site", async () => {
        mount();
        await screen.findByText("Saved article");
        fireEvent.click(screen.getByRole("button", { name: "CSDN" }));
        await screen.findByText("Platform only");
        expect(blogService.getPlatformArticles).toHaveBeenCalledWith({
            platform: "csdn",
            kind: undefined,
            cursor: "",
            size: 20,
        });
        // 非本站同步的文章没有站内入口，本站同步的才给「打开」与「取消同步」。
        expect(screen.getAllByText("open")).toHaveLength(1);
        fireEvent.click(screen.getByText("open"));
        expect(screen.getByText("?tab=publish&id=17")).toBeInTheDocument();
        fireEvent.click(screen.getByText("unsync"));
        fireEvent.click(
            screen.getByRole("button", { name: "articleSync.unsync" }),
        );
        await waitFor(() =>
            expect(blogService.unsyncFrom).toHaveBeenCalledWith(17, "csdn"),
        );
    });

    it("deletes a platform-only article straight from the console", async () => {
        mount();
        await screen.findByText("Saved article");
        fireEvent.click(screen.getByRole("button", { name: "CSDN" }));
        await screen.findByText("Platform only");
        fireEvent.click(screen.getByText("delete-on-platform"));
        fireEvent.click(
            screen.getByRole("button", {
                name: "articleSync.deleteOnPlatform",
            }),
        );
        await waitFor(() =>
            expect(blogService.deletePlatformArticle).toHaveBeenCalledWith({
                platform: "csdn",
                externalId: "9001",
                kind: "published",
            }),
        );
        // 删除后必须重拉平台列表，否则被删的文章还挂在界面上。
        await waitFor(() =>
            expect(blogService.getPlatformArticles).toHaveBeenCalledTimes(2),
        );
    });

    it("opens the WeChat source on the draft box and disables published for an unverified account", async () => {
        mount();
        await screen.findByText("Saved article");
        fireEvent.click(
            screen.getByRole("button", {
                name: "profile.platformConnections.platforms.wechat_mp",
            }),
        );
        await waitFor(() =>
            expect(blogService.getPlatformArticles).toHaveBeenCalledWith({
                platform: "wechat_mp",
                kind: "draft",
                cursor: "",
                size: 20,
            }),
        );
        // 未认证账号没有群发接口，已发布那一栏必须点不动。
        expect(
            screen.getByRole("button", { name: "articleSync.kindPublished" }),
        ).toBeDisabled();
        expect(
            screen.getByText("articleSync.wechatPublishUnsupported"),
        ).toBeInTheDocument();
        // 公众号的 external_id 可能是草稿 media_id，站内删除不可靠，入口只在后台。
        expect(screen.queryByText("delete-on-platform")).toBeNull();
    });
    it("finds WeChat picture drafts beyond an article-only page and switches back to articles", async () => {
        blogService.getPlatformArticles.mockImplementation(async ({ cursor }) => cursor ? {
            records: [{ externalId: "p2", title: "Episode two", articleType: "newspic" }], hasMore: false,
        } : {
            records: [{ externalId: "p1", title: "Long read", articleType: "news" }], cursor: "20", hasMore: true,
        });
        mount();
        await screen.findByText("Saved article");
        fireEvent.click(screen.getByRole("button", { name: "profile.platformConnections.platforms.wechat_mp" }));
        await screen.findByText("Long read");
        fireEvent.click(screen.getByRole("button", { name: "articleSync.pictureType" }));
        await screen.findByText("Episode two");
        expect(screen.queryByText("Long read")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "articleSync.articleType" }));
        await screen.findByText("Long read");
        expect(screen.queryByText("Episode two")).toBeNull();
    });
});
