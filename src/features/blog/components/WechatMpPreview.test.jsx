import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import WechatMpPreview, { PreviewStyleSwitch } from "./WechatMpPreview";
import {
    extractWechatPreviewMeta,
    MAX_WECHAT_CONTENT_CHARS,
    MAX_WECHAT_INLINE_IMAGES,
} from "./wechatMpPreviewUtils";

vi.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key, params) => {
            if (!params) return key;
            return `${key}:${JSON.stringify(params)}`;
        },
    }),
}));

describe("extractWechatPreviewMeta", () => {
    it("collects unique external footnote links, skips mp.weixin.qq.com and code blocks, and counts remote images", () => {
        const markdown = [
            "Read [Docs](https://example.com/docs) and [Again](https://example.com/docs).",
            "Follow [WeChat](https://mp.weixin.qq.com/s/abc123).",
            "![diagram](https://cdn.example.com/a.png)",
            "![dup](https://cdn.example.com/a.png)",
            "![second](https://cdn.example.com/b.png)",
            "```md",
            "[ignored](https://ignored.example.com/x)",
            "```",
        ].join("\n\n");

        const meta = extractWechatPreviewMeta(markdown);
        expect(meta.references).toEqual([
            { label: "Docs", href: "https://example.com/docs" },
        ]);
        expect(meta.referenceIndex.get("https://example.com/docs")).toBe(1);
        expect(meta.imageCount).toBe(2);
    });
});

describe("WechatMpPreview", () => {
    it("renders numbered H2 badges, footnote references, and WeChat links without hardcoded AI footer", () => {
        const markdown = [
            "## 背景介绍",
            "",
            "正文包含 **重点** 和 [外部文档](https://example.com/guide) 以及 [公众号原文](https://mp.weixin.qq.com/s/xyz)。",
            "",
            "## 3、总结与展望",
            "",
            "> 一段引用内容",
        ].join("\n");

        render(
            <WechatMpPreview
                title="测试公众号文章"
                author="Lyraora"
                content={markdown}
            />,
        );

        expect(screen.getByText("测试公众号文章")).toBeInTheDocument();
        expect(screen.getByText("01")).toBeInTheDocument();
        expect(screen.getByText("背景介绍")).toBeInTheDocument();
        expect(screen.getByText("03")).toBeInTheDocument();
        expect(screen.getByText("总结与展望")).toBeInTheDocument();
        expect(screen.getByText("[1]")).toBeInTheDocument();
        expect(
            screen.getByText("[1] 外部文档: https://example.com/guide"),
        ).toBeInTheDocument();

        const mpLink = screen.getByRole("link", { name: "公众号原文" });
        expect(mpLink).toHaveAttribute(
            "href",
            "https://mp.weixin.qq.com/s/xyz",
        );
        expect(screen.queryByText("— END —")).not.toBeInTheDocument();
        expect(
            screen.queryByText("blog.wechatPreview.endCredit"),
        ).not.toBeInTheDocument();
    });

    it("shows limit warnings when content length or image count exceeds WeChat draft limits", () => {
        const images = Array.from(
            { length: MAX_WECHAT_INLINE_IMAGES + 1 },
            (_, idx) => `![img${idx}](https://cdn.example.com/${idx}.png)`,
        ).join("\n\n");
        const longBody = `${images}\n\n${"a".repeat(MAX_WECHAT_CONTENT_CHARS + 10)}`;

        render(<WechatMpPreview title="超限测试" content={longBody} />);

        const alert = screen.getByRole("status");
        expect(alert.textContent).toContain("blog.wechatPreview.lengthWarning");
        expect(alert.textContent).toContain(
            "blog.wechatPreview.imageLimitWarning",
        );
    });

    it("renders safe Agent-authored inline HTML styles and blocks unsafe attributes or tags", () => {
        const markdown = [
            `<section data-wechat-only="1"><p style="color:#71717a;">公众号专属关注引导</p></section>`,
            "",
            `<img src="https://api.xiaodongding.dpdns.org/api/public/blog/media/1/demo.png" alt="示意图" style="display:block;width:100%;height:auto;" />`,
            "",
            `<p style="color:#ea580c;font-style:italic;background-image:url(https://evil.test/x.png)" onclick="alert(1)">每周更新导语</p>`,
            "",
            `<p>来源：<a href="https://www.anything.com/docs/closure">Anything 官方关闭说明</a></p>`,
            "",
            `文末提醒：<span style="color:#dc2626;font-weight:700">重点标红</span> <script>alert(1)</script>`,
        ].join("\n");

        const { container } = render(
            <WechatMpPreview title="自定义样式测试" content={markdown} />,
        );

        expect(screen.getByText("公众号专属关注引导")).toBeInTheDocument();
        expect(
            screen.getByText(
                "[1] Anything 官方关闭说明: https://www.anything.com/docs/closure",
            ),
        ).toBeInTheDocument();
        const inlineImg = container.querySelector(
            'img[src="https://api.xiaodongding.dpdns.org/api/public/blog/media/1/demo.png"]',
        );
        expect(inlineImg).not.toBeNull();
        const lead = screen.getByText("每周更新导语");
        expect(lead).toHaveStyle({ color: "#ea580c", fontStyle: "italic" });
        expect(lead.getAttribute("onclick")).toBeNull();

        const redSpan = screen.getByText("重点标红");
        expect(redSpan).toHaveStyle({ color: "#dc2626", fontWeight: "700" });

        expect(container.querySelector("script")).toBeNull();
    });
});

describe("PreviewStyleSwitch", () => {
    it("switches between web and wechat styles", () => {
        const handleChange = vi.fn();
        render(<PreviewStyleSwitch value="web" onChange={handleChange} />);

        fireEvent.click(screen.getByText("blog.wechatPreview.wechatStyle"));
        expect(handleChange).toHaveBeenCalledWith("wechat");
    });
});
