import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ArticleSyncModal from "./ArticleSyncModal";
import { blogService } from "../../services/blogService";
// 公众号配置服务会经由 @api 拉到 locales/index，那里要用 initReactI18next 初始化。
vi.mock("react-i18next", () => ({
    useTranslation: () => ({ t: (key) => key }),
    initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("@shared/hooks/useToast", () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock("../../services/blogService", () => ({ blogService: { updateBlog: vi.fn(), syncToCsdn: vi.fn(), syncToJuejin: vi.fn(), syncToWechatMp: vi.fn() } }));
vi.mock("@features/platformIntegrations", async (importOriginal) => {
    const actual = await importOriginal();
    return {
        ...actual,
        wechatMpService: {
            getConfig: vi.fn(() => Promise.resolve({ accountType: "personal", publishAction: "draft" })),
        },
    };
});
const mount = (post = {}, callbacks = {}) => render(<ArticleSyncModal post={{ id: 17, title: "Article", ...post }} onClose={vi.fn()} {...callbacks} />);
beforeEach(() => { vi.clearAllMocks(); blogService.syncToCsdn.mockResolvedValue({}); blogService.syncToJuejin.mockResolvedValue({}); blogService.syncToWechatMp.mockResolvedValue({ url: "https://mp.weixin.qq.com/" }); });
describe("platform sync selection", () => {
    it("disables source links for local drafts without disabling sync", () => {
        mount({ status: 0 });
        fireEvent.click(screen.getByRole("checkbox", { name: /CSDN/ }));
        expect(screen.getByLabelText("articleSync.includeSourceLink")).toBeDisabled();
        expect(screen.getByRole("button", { name: "articleSync.confirm" })).toBeEnabled();
    });
    it("opts into source links for both supported platforms", async () => {
        mount({ status: 1 });
        fireEvent.click(screen.getByRole("checkbox", { name: /CSDN/ }));
        fireEvent.click(screen.getByRole("checkbox", { name: /blogPlans.juejin/ }));
        const option = screen.getByLabelText("articleSync.includeSourceLink");
        expect(option).not.toBeChecked();
        fireEvent.click(option);
        fireEvent.click(screen.getByRole("button", { name: "articleSync.confirm" }));
        await waitFor(() => {
            for (const sync of [blogService.syncToCsdn, blogService.syncToJuejin]) {
                expect(sync).toHaveBeenCalledWith(17, expect.any(String), { _silent: true }, false, true);
            }
        });
    });
    it("saves a WeChat link against the current draft once without sending a new draft", async () => {
        const onCompleted = vi.fn();
        mount({ nativePicture: true, platformSync: [{platform: "wechat_mp", kind: "draft", externalId: "media1"}] }, {onCompleted});
        const url = "https://mp.weixin.qq.com/s/abc";
        const field = screen.getByLabelText("articleSync.wechatPublishedLink");
        fireEvent.change(field, {target: {value: url}});
        fireEvent.click(screen.getByRole("button", {name: "articleSync.saveLink"}));
        fireEvent.submit(field.form);
        await waitFor(() => expect(onCompleted).toHaveBeenCalledOnce());
        expect(blogService.updateBlog).toHaveBeenCalledOnce();
        expect(blogService.updateBlog).toHaveBeenCalledWith(17, {wechatPublishedUrl: url, wechatExternalId: "media1"}, {_silent: true});
        expect(blogService.syncToWechatMp).not.toHaveBeenCalled();
    });
    it("waits for explicit confirmation and disables platforms already synced", async () => {
        mount({ csdnSynced: true });
        expect(screen.getByRole("checkbox", { name: /CSDN/ })).toBeDisabled();
        expect(screen.getByRole("button", { name: "articleSync.confirm" })).toBeDisabled();
        fireEvent.click(screen.getByRole("checkbox", { name: /blogPlans.juejin/ }));
        expect(blogService.syncToJuejin).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole("button", { name: "articleSync.confirm" }));
        await waitFor(() => expect(screen.getByRole("checkbox", { name: /blogPlans.juejin/ })).toBeDisabled());
        expect(blogService.syncToCsdn).not.toHaveBeenCalled();
        expect(blogService.syncToJuejin).toHaveBeenCalledWith(17, "published", { _silent: true }, false);
    });
    it("syncs multiple selections and retries only the failed platform", async () => {
        blogService.syncToJuejin.mockRejectedValueOnce(new Error("vendor failed"));
        const onSynced = vi.fn();
        mount({}, { onSynced });
        fireEvent.click(screen.getByRole("checkbox", { name: /CSDN/ }));
        fireEvent.click(screen.getByRole("checkbox", { name: /blogPlans.juejin/ }));
        fireEvent.click(screen.getByRole("button", { name: "articleSync.confirm" }));
        await screen.findByRole("alert");
        await waitFor(() => expect(screen.getByRole("button", { name: "articleSync.confirm" })).toBeEnabled());
        expect(screen.getByRole("checkbox", { name: /CSDN/ })).toBeDisabled();
        fireEvent.click(screen.getByRole("button", { name: "articleSync.confirm" }));
        await waitFor(() => expect(screen.getByRole("checkbox", { name: /blogPlans.juejin/ })).toBeDisabled());
        expect(blogService.syncToCsdn).toHaveBeenCalledTimes(1);
        expect(blogService.syncToJuejin).toHaveBeenCalledTimes(2);
        expect(onSynced.mock.calls).toEqual([["csdn"], ["juejin"]]);
    });
    it("blocks duplicate confirmations and closing during synchronization", async () => {
        let finish;
        blogService.syncToCsdn.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
        const onClose = vi.fn();
        mount({}, { onClose });
        fireEvent.click(screen.getByRole("checkbox", { name: /CSDN/ }));
        const confirm = screen.getByRole("button", { name: "articleSync.confirm" });
        fireEvent.click(confirm); fireEvent.click(confirm);
        fireEvent.click(screen.getByRole("button", { name: "common.aria.close", exact: true }));
        expect(onClose).not.toHaveBeenCalled();
        expect(blogService.syncToCsdn).toHaveBeenCalledTimes(1);
        await act(async () => finish({}));
    });
    it("displays local extension track platforms and requires extension when not connected", async () => {
        mount({ content: "# Test markdown" });
        const zhihuBox = screen.getByRole("checkbox", {
            name: /profile\.platformConnections\.platforms\.zhihu/,
        });
        fireEvent.click(zhihuBox);
        fireEvent.click(screen.getByRole("button", { name: "articleSync.confirm" }));
        const alert = await screen.findByRole("alert");
        expect(alert).toHaveTextContent("articleSync.localExtensionRequired");
    });
    it("syncs WeChat Official Account via cloud draft API and disables when wechatMpSynced is true", async () => {
        const onSynced = vi.fn();
        mount({}, { onSynced });
        const wechatBox = screen.getByRole("checkbox", {
            name: /profile\.platformConnections\.platforms\.wechat_mp/,
        });
        fireEvent.click(wechatBox);
        fireEvent.click(screen.getByRole("button", { name: "articleSync.confirm" }));
        await waitFor(() => expect(wechatBox).toBeDisabled());
        expect(blogService.syncToWechatMp).toHaveBeenCalledWith(17, "draft", { _silent: true }, false);
        expect(onSynced).toHaveBeenCalledWith("wechat_mp");
    });
    it("offers the cloud delivery choice only where the platform can honour it", () => {
        mount();
        // 三个云端平台各一个「存草稿」，外加本地直连通道自己的那一个。
        const draftButtons = screen.getAllByRole("button", {
            name: "articleSync.localModeDraft",
        });
        expect(draftButtons).toHaveLength(4);
        // CSDN 的草稿语义已实测，四个「存草稿」都不该被置灰。
        expect(draftButtons.filter((button) => button.disabled)).toHaveLength(0);
        expect(screen.getByText("articleSync.wechatPublishUnsupported")).toBeInTheDocument();
    });

    it("sends the chosen delivery instead of assuming the platform default", async () => {
        mount();
        const draftButtons = screen.getAllByRole("button", {
            name: "articleSync.localModeDraft",
        });
        // 掘金那一组（第二个云端平台）改存草稿。
        fireEvent.click(draftButtons[1]);
        fireEvent.click(screen.getByRole("checkbox", { name: /blogPlans.juejin/ }));
        fireEvent.click(screen.getByRole("button", { name: "articleSync.confirm" }));
        await waitFor(() =>
            expect(
                screen.getByRole("checkbox", { name: /blogPlans.juejin/ }),
            ).toBeDisabled(),
        );
        expect(blogService.syncToJuejin).toHaveBeenCalledWith(17, "draft", {
            _silent: true,
        }, false);
    });

    it("re-syncs a synced draft in place and overwrites the existing one", async () => {
        mount({
            platformSync: [
                { platform: "juejin", kind: "draft", url: "https://juejin.cn/editor/drafts/1" },
            ],
        });
        const juejinBox = screen.getByRole("checkbox", { name: /blogPlans.juejin/ });
        // 草稿可以原地覆盖，所以重新勾选是允许的。
        expect(juejinBox).not.toBeDisabled();
        fireEvent.click(juejinBox);
        fireEvent.click(screen.getByRole("button", { name: "articleSync.confirm" }));
        await waitFor(() =>
            expect(blogService.syncToJuejin).toHaveBeenCalledWith(
                17,
                "draft",
                { _silent: true },
                true,
            ),
        );
    });

    it("refuses to re-sync a platform whose sync product cannot be overwritten", () => {
        mount({
            platformSync: [
                { platform: "csdn", kind: "published", url: "https://blog.csdn.net/x/article/details/1" },
                { platform: "juejin", kind: "published", url: "https://juejin.cn/post/1" },
            ],
        });
        expect(screen.getByRole("checkbox", { name: /CSDN/ })).toBeDisabled();
        expect(screen.getByRole("checkbox", { name: /blogPlans.juejin/ })).toBeDisabled();
        // 两处锁死的原因不同：CSDN 会多发一篇公开文章，掘金已发布是改不回草稿。
        expect(
            screen.getByText("articleSync.resyncUnsupported"),
        ).toBeInTheDocument();
        expect(
            screen.getByText("articleSync.resyncPublishedUnsupported"),
        ).toBeInTheDocument();
    });

    it.each([
        { postType: "picture", nativePicture: true, wechatMpStatus: "FAILED" },
        { postType: "picture", nativePicture: false },
        { content: "<!-- post_type: picture -->\n\n![](https://media.test/a.png)" },
    ])("keeps picture posts in the draft box even on a verified auto-publish account %j", async (post) => {
        const { wechatMpService } = await import("@features/platformIntegrations");
        wechatMpService.getConfig.mockResolvedValueOnce({ accountType: "verified", publishAction: "freepublish" });
        mount(post);
        await waitFor(() => expect(screen.queryByText("articleSync.wechatPublishUnsupported")).toBeNull());
        fireEvent.click(screen.getByRole("checkbox", { name: /wechat_mp/ }));
        fireEvent.click(screen.getByRole("button", { name: "articleSync.confirm" }));
        await waitFor(() => expect(blogService.syncToWechatMp).toHaveBeenCalledWith(17, "draft", { _silent: true }, false));
    });

    it("lets a verified WeChat account publish directly", async () => {
        const { wechatMpService } = await import("@features/platformIntegrations");
        wechatMpService.getConfig.mockResolvedValueOnce({
            accountType: "verified",
            publishAction: "freepublish",
        });
        mount();
        await waitFor(() =>
            expect(
                screen.queryByText("articleSync.wechatPublishUnsupported"),
            ).toBeNull(),
        );
        fireEvent.click(
            screen.getByRole("checkbox", {
                name: /profile\.platformConnections\.platforms\.wechat_mp/,
            }),
        );
        fireEvent.click(screen.getByRole("button", { name: "articleSync.confirm" }));
        await waitFor(() =>
            expect(blogService.syncToWechatMp).toHaveBeenCalledWith(
                17,
                "published",
                { _silent: true },
                false,
            ),
        );
    });
});
