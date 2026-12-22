import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ArtifactCard from "./ArtifactCard";
import AgentArtifactPreviewPanel from "./AgentArtifactPreviewPanel";
import {
    AgentImagePreviewProvider,
    useAgentImagePreview,
} from "./AgentImagePreview";
import { parseArtifactPayload } from "./artifactPayload";
import { agentConversationService } from "../services/agentConversationService";

const { translate } = vi.hoisted(() => ({
    // 断言不跟着界面语言走：key 直出，插值拼在后面。
    translate: (key, options) =>
        options ? `${key}:${Object.values(options).join(",")}` : key,
}));

vi.mock("react-i18next", () => ({
    initReactI18next: { type: "3rdParty", init: () => {} },
    useTranslation: () => ({ t: translate }),
}));

// 高亮组件很重，而这里要断言的只是"哪个文件的源码在展示"，换成可读的替身。
vi.mock("@shared/ui/data-display/CodeBlock", () => ({
    default: ({ code, language }) => (
        <div data-testid="code-block" data-language={language}>
            {code}
        </div>
    ),
}));

vi.mock("@shared/ui/data-display/SyntaxHighlighter", () => ({
    default: ({ children, language }) => (
        <pre data-testid="syntax-highlighter" data-language={language}>
            {children}
        </pre>
    ),
}));

vi.mock("@features/htmlPreview", () => ({
    HtmlSandboxPreview: ({ code }) => (
        <div data-testid="html-sandbox-preview">{code}</div>
    ),
}));

const payload = {
    type: "artifact",
    id: "artifact-7-3",
    name: "WebSocket 聊天示例",
    framework: "node",
    runHint: "npm install && node server.js",
    entry: "public/index.html",
    files: [
        {
            path: "server.js",
            language: "javascript",
            content: "const ws = 1;",
            truncated: true,
        },
        {
            path: "public/index.html",
            language: "html",
            content: "<!doctype html>",
            truncated: false,
        },
    ],
};

describe("parseArtifactPayload", () => {
    it("reads the payload back out of a persisted artifact message", () => {
        // 刷新后负载是 content 里的 JSON 字符串，认不出来代码就"刚才还在、刷新就没了"。
        expect(
            parseArtifactPayload({
                id: 91,
                kind: "artifact",
                content: JSON.stringify(payload),
            }),
        ).toEqual(payload);
    });

    it("also accepts the live event shape and the tool result wrapper", () => {
        expect(parseArtifactPayload({ type: "artifact", payload })).toEqual(
            payload,
        );
        expect(parseArtifactPayload(payload)).toEqual(payload);
        expect(
            parseArtifactPayload({
                content: JSON.stringify({ ok: true, artifact: payload }),
            }),
        ).toEqual(payload);
    });

    it("drops file entries that have nothing to render", () => {
        const parsed = parseArtifactPayload({
            kind: "artifact",
            content: JSON.stringify({
                type: "artifact",
                files: [
                    { path: "a.js", content: "x" },
                    { path: "   ", content: "y" },
                    { path: "b.js" },
                ],
            }),
        });

        expect(parsed.files).toEqual([{ path: "a.js", content: "x" }]);
    });

    it("returns null for anything that is not a deliverable", () => {
        // 页面拿它当判断条件：返回空壳会让消息既不是卡片也不是正文，直接从时间线上消失。
        expect(parseArtifactPayload(null)).toBe(null);
        expect(
            parseArtifactPayload({
                kind: "answer",
                content: "已完成 WebSocket 示例",
            }),
        ).toBe(null);
        expect(parseArtifactPayload({ kind: "artifact", content: "{" })).toBe(
            null,
        );
        expect(
            parseArtifactPayload({
                kind: "artifact",
                content: JSON.stringify({ type: "artifact", files: [] }),
            }),
        ).toBe(null);
    });
});

describe("ArtifactCard", () => {
    let blobs;
    let clicks;
    let revoked;

    beforeEach(() => {
        blobs = [];
        clicks = [];
        revoked = [];
        // jsdom 没有 Blob URL，换成能断言的替身。
        URL.createObjectURL = vi.fn((blob) => {
            blobs.push(blob);
            return "blob:artifact";
        });
        URL.revokeObjectURL = vi.fn((url) => revoked.push(url));
        vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
            function record() {
                clicks.push({
                    href: this.getAttribute("href"),
                    download: this.download,
                });
            },
        );
    });

    afterEach(() => {
        vi.restoreAllMocks();
        delete URL.createObjectURL;
        delete URL.revokeObjectURL;
    });

    it("renders compactly by default and lists every file as a tab when expanded inline", () => {
        render(<ArtifactCard payload={payload} />);

        // 对话流内默认折叠为紧凑卡片，不直接堆叠代码/标签栏。
        expect(screen.queryByRole("tab")).not.toBeInTheDocument();
        expect(
            screen.getByRole("region", { name: "WebSocket 聊天示例" }),
        ).toBeInTheDocument();
        expect(screen.getByText("node")).toBeInTheDocument();
        expect(
            screen.getByText("blog.agentChat.artifactFileCount:2"),
        ).toBeInTheDocument();

        fireEvent.click(
            screen.getByRole("button", {
                name: "blog.agentChat.artifactOpenPreview",
            }),
        );

        const tabs = screen.getAllByRole("tab");
        expect(tabs.map((tab) => tab.getAttribute("title"))).toEqual([
            "server.js",
            "public/index.html",
        ]);
        expect(tabs[1]).toHaveAttribute("aria-selected", "true");
        expect(tabs[1]).toHaveTextContent("blog.agentChat.artifactEntry");
        expect(tabs[0]).not.toHaveTextContent("blog.agentChat.artifactEntry");
        expect(screen.getByTestId("code-block")).toHaveTextContent(
            "<!doctype html>",
        );
        expect(screen.getByTestId("code-block")).toHaveAttribute(
            "data-language",
            "html",
        );
        expect(
            screen.getByText("npm install && node server.js"),
        ).toBeInTheDocument();
    });

    it("swaps the shown source when another file is picked", () => {
        render(<ArtifactCard payload={payload} />);
        fireEvent.click(
            screen.getByRole("button", {
                name: "blog.agentChat.artifactOpenPreview",
            }),
        );

        // 预览提示只对当前展示的文件有意义：入口是 html 才提示能预览。
        expect(
            screen.getByText(/blog\.agentChat\.artifactPreviewHint/),
        ).toBeInTheDocument();
        expect(
            screen.queryByText("blog.agentChat.artifactTruncated"),
        ).not.toBeInTheDocument();

        fireEvent.click(screen.getAllByRole("tab")[0]);

        expect(screen.getByTestId("code-block")).toHaveTextContent(
            "const ws = 1;",
        );
        expect(screen.getAllByRole("tab")[0]).toHaveAttribute(
            "aria-selected",
            "true",
        );
        expect(
            screen.queryByText(/blog\.agentChat\.artifactPreviewHint/),
        ).not.toBeInTheDocument();
        // 截断是按文件标的：只有被截断的那个文件展示时才该提示。
        expect(
            screen.getByText("blog.agentChat.artifactTruncated"),
        ).toBeInTheDocument();
    });

    it("hands the shown file to the browser as a download", async () => {
        render(<ArtifactCard payload={payload} />);

        fireEvent.click(
            screen.getByRole("button", {
                name: "blog.agentChat.artifactDownloadFile:index.html",
            }),
        );

        expect(blobs).toHaveLength(1);
        expect(await blobs[0].text()).toBe("<!doctype html>");
        // 文件名取路径最后一段，用户存下来的是 index.html 而不是 public/index.html。
        expect(clicks).toEqual([
            { href: "blob:artifact", download: "index.html" },
        ]);
        expect(revoked).toEqual(["blob:artifact"]);
    });

    it("renders nothing when there is no file to show", () => {
        // 空卡片比没有卡片更糟：用户以为交付了，点开什么也没有。
        expect(
            render(<ArtifactCard payload={{ type: "artifact", files: [] }} />)
                .container,
        ).toBeEmptyDOMElement();
        expect(
            render(<ArtifactCard payload={null} />).container,
        ).toBeEmptyDOMElement();
    });

    it("falls back to a generic title and to the extension as the language", () => {
        render(
            <ArtifactCard
                payload={{
                    type: "artifact",
                    files: [{ path: "scripts/run.py", content: "print(1)" }],
                }}
            />,
        );

        expect(
            screen.getByRole("region", {
                name: "blog.agentChat.artifactTitle",
            }),
        ).toBeInTheDocument();

        fireEvent.click(
            screen.getByRole("button", {
                name: "blog.agentChat.artifactOpenPreview",
            }),
        );

        expect(screen.getByTestId("code-block")).toHaveAttribute(
            "data-language",
            "py",
        );
        // 只有一个文件时不显示多余文件 tab 与"入口"徽标。
        expect(screen.queryByRole("tab")).not.toBeInTheDocument();
        expect(
            screen.queryByText("blog.agentChat.artifactEntry"),
        ).not.toBeInTheDocument();
    });

    it("keeps showing a file after the payload is replaced mid-run", () => {
        // 模型改了一版会重发同一张卡：选中的文件可能已经不在新负载里，卡片不能因此空掉。
        const { rerender } = render(<ArtifactCard payload={payload} />);
        fireEvent.click(
            screen.getByRole("button", {
                name: "blog.agentChat.artifactOpenPreview",
            }),
        );

        rerender(
            <ArtifactCard
                payload={{
                    ...payload,
                    entry: "server.js",
                    files: [payload.files[0]],
                }}
            />,
        );

        expect(screen.queryByRole("tab")).not.toBeInTheDocument();
        expect(screen.getByTestId("code-block")).toHaveTextContent(
            "const ws = 1;",
        );
    });
    it.each([
        { format: "docx", path: "report.md" },
        { format: " PDF ", path: "report.txt", url: "   " },
        { format: "document", path: "report.DOCX" },
        { path: "report.PDF" },
        { kind: "document", path: "report" },
        { path: "report", fileFormat: "DOCX" },
        { path: "report", contentType: "application/pdf" },
    ])("blocks historical documents without a URL: %j", ({ path, url, fileFormat, contentType, ...metadata }) => {
        const saved = parseArtifactPayload({
            content: JSON.stringify({
                type: "artifact", ...metadata,
                files: [{ path, url, format: fileFormat, contentType, content: "# 中文文档\n**正文**" }],
            }),
        });
        render(<ArtifactCard payload={saved} />);
        fireEvent.click(screen.getByRole("button", { name: /artifactDownloadFile/ }));
        expect(screen.getByRole("alert")).toHaveTextContent("blog.agentChat.artifactDocumentUnavailable");
        expect(blobs).toHaveLength(0);
        expect(clicks).toHaveLength(0);
    });

    it.each([
        ["docx", undefined, "folder/report.md", "report.docx"],
        ["PDF", undefined, "folder/report", "report.pdf"],
        ["document", "PDF", "folder/report.docx", "report.pdf"],
        [undefined, undefined, "folder/report.DOCX", "report.docx"],
    ])("downloads server documents using the format (%s, %s)", (format, fileFormat, path, filename) => {
        render(<ArtifactCard payload={{ format, files: [{ path, format: fileFormat, url: "https://files.example/document", content: "ignored source" }] }} />);
        expect(screen.getByText(filename)).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: `blog.agentChat.artifactDownloadFile:${filename}` }));
        expect(clicks).toEqual([{ href: "https://files.example/document", download: filename }]);
        expect(blobs).toHaveLength(0);
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(document.querySelector("a[download]")).toBeNull();
    });

    it.each([undefined, "document"])("preserves Markdown downloads with legacy kind %s", async (kind) => {
        const content = "# 中文标题\n**正文** 😀";
        render(<ArtifactCard payload={{ kind, files: [{ path: "notes/readme.md", content }] }} />);
        fireEvent.click(screen.getByRole("button", { name: /artifactDownloadFile/ }));
        expect(await blobs[0].text()).toBe(content);
        expect(blobs[0].type).toBe("text/plain;charset=utf-8");
        expect(clicks[0].download).toBe("readme.md");
    });

    it("reports download failures and clears the error after a successful retry", () => {
        render(<ArtifactCard payload={payload} />);
        URL.createObjectURL.mockImplementationOnce(() => { throw new Error("blocked"); });
        const button = screen.getByRole("button", { name: /artifactDownloadFile/ });
        fireEvent.click(button);
        expect(screen.getByRole("alert")).toHaveTextContent("blog.agentChat.artifactDownloadFailed");
        expect(clicks).toHaveLength(0);
        fireEvent.click(button);
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(clicks).toHaveLength(1);
    });

    it("releases the Blob URL when the browser rejects the download", () => {
        render(<ArtifactCard payload={payload} />);
        HTMLAnchorElement.prototype.click.mockImplementationOnce(() => { throw new Error("blocked"); });
        fireEvent.click(screen.getByRole("button", { name: /artifactDownloadFile/ }));
        expect(screen.getByRole("alert")).toBeInTheDocument();
        expect(revoked).toEqual(["blob:artifact"]);
        expect(document.querySelector("a[download]")).toBeNull();
    });

    it.each(["text", "document", "pdf"])("downloads each mixed-card file independently of payload format %s", async (format) => {
        const content = "# 中文源文件\n**Markdown**";
        const mixed = {
            kind: "document", format,
            files: [
                { path: "report.txt", format: "pdf", url: "https://files.example/report.pdf" },
                { path: "source.md", content },
            ],
        };
        const { rerender } = render(<ArtifactCard payload={mixed} />);
        fireEvent.click(
            screen.getByRole("button", {
                name: "blog.agentChat.artifactOpenPreview",
            }),
        );
        fireEvent.click(screen.getByRole("button", { name: "blog.agentChat.artifactDownloadFile:report.pdf" }));
        expect(clicks).toEqual([{ href: "https://files.example/report.pdf", download: "report.pdf" }]);
        expect(blobs).toHaveLength(0);
        fireEvent.click(screen.getAllByRole("tab")[1]);
        fireEvent.click(screen.getByRole("button", { name: "blog.agentChat.artifactDownloadFile:source.md" }));
        expect(clicks[1]).toEqual({ href: "blob:artifact", download: "source.md" });
        expect(await blobs[0].text()).toBe(content);
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();

        // A historical PDF in the same mixed card must still require a server URL.
        rerender(<ArtifactCard payload={{ ...mixed, files: [{ ...mixed.files[0], url: undefined, content }, mixed.files[1]] }} />);
        fireEvent.click(screen.getAllByRole("tab")[0]);
        fireEvent.click(screen.getByRole("button", { name: "blog.agentChat.artifactDownloadFile:report.pdf" }));
        expect(screen.getByRole("alert")).toHaveTextContent("blog.agentChat.artifactDocumentUnavailable");
        expect(clicks).toHaveLength(2);
        expect(blobs).toHaveLength(1);
    });

    it("opens the side preview drawer when rendered inside AgentImagePreviewProvider", () => {
        function Host() {
            const { artifact } = useAgentImagePreview();
            return (
                <>
                    <ArtifactCard payload={payload} />
                    {artifact ? (
                        <AgentArtifactPreviewPanel artifact={artifact} />
                    ) : null}
                </>
            );
        }

        render(
            <AgentImagePreviewProvider>
                <Host />
            </AgentImagePreviewProvider>,
        );

        expect(screen.queryByRole("complementary")).not.toBeInTheDocument();

        fireEvent.click(
            screen.getByRole("button", {
                name: "blog.agentChat.artifactOpenPreview",
            }),
        );

        const drawer = screen.getByRole("complementary", {
            name: "WebSocket 聊天示例",
        });
        expect(drawer).toBeInTheDocument();
        expect(
            screen.getByRole("button", {
                name: "blog.agentChat.artifactViewing",
            }),
        ).toBeInTheDocument();
        expect(screen.getByTestId("html-sandbox-preview")).toHaveTextContent(
            "<!doctype html>",
        );

        // Switch from preview to source code inside the side drawer.
        fireEvent.click(
            screen.getByRole("button", {
                name: "blog.agentChat.artifactViewCode",
            }),
        );
        expect(screen.getByTestId("syntax-highlighter")).toHaveTextContent(
            "<!doctype html>",
        );

        // Close drawer with Escape.
        fireEvent.keyDown(drawer, { key: "Escape" });
        expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
    });

    it("does not loop when parent recreates payload with the same id and closes cleanly via the close button", () => {
        const artifactWithId = { ...payload, id: "art-loop-1" };

        function Host() {
            const { artifact } = useAgentImagePreview();
            const freshPayload = {
                ...artifactWithId,
                files: artifactWithId.files.map((file) => ({ ...file })),
            };
            return (
                <>
                    <ArtifactCard payload={freshPayload} />
                    {artifact ? (
                        <AgentArtifactPreviewPanel artifact={artifact} />
                    ) : null}
                </>
            );
        }

        render(
            <AgentImagePreviewProvider>
                <Host />
            </AgentImagePreviewProvider>,
        );

        fireEvent.click(
            screen.getByRole("button", {
                name: "blog.agentChat.artifactOpenPreview",
            }),
        );
        expect(
            screen.getByRole("complementary", { name: "WebSocket 聊天示例" }),
        ).toBeInTheDocument();

        fireEvent.click(
            screen.getByRole("button", { name: "presentation.close" }),
        );
        expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
    });

    it("previews and downloads attachmentId-backed PDFs via authenticated API instead of expiring OSS URLs", async () => {
        const pdfBytes = new TextEncoder().encode("%PDF-1.7 edited").buffer;
        const readSpy = vi
            .spyOn(agentConversationService, "readAttachment")
            .mockResolvedValue(pdfBytes);

        const pdfPayload = {
            id: "sandbox-286-3",
            kind: "document",
            name: "合同_签定日期2026年09月30日.pdf",
            summary: "仅修改右上角签定日期，原有印章、签名保持不变。",
            entry: "合同_签定日期2026年09月30日.pdf",
            files: [
                {
                    path: "合同_签定日期2026年09月30日.pdf",
                    content: "",
                    contentType: "application/pdf",
                    attachmentId: 144,
                    url: "https://expired.oss.example/agent-attachments/1/file.pdf?x-oss-expires=300",
                },
            ],
        };

        function Host() {
            const { file } = useAgentImagePreview();
            return (
                <>
                    <ArtifactCard payload={pdfPayload} />
                    {file ? (
                        <div data-testid="opened-doc-preview">
                            {`${file.id}:${file.name}:${file.contentType}`}
                        </div>
                    ) : null}
                </>
            );
        }

        render(
            <AgentImagePreviewProvider>
                <Host />
            </AgentImagePreviewProvider>,
        );

        fireEvent.click(
            screen.getByRole("button", {
                name: "blog.agentChat.artifactOpenPreview",
            }),
        );
        expect(screen.getByTestId("opened-doc-preview")).toHaveTextContent(
            "144:合同_签定日期2026年09月30日.pdf:application/pdf",
        );
        expect(
            screen.getByRole("button", {
                name: "blog.agentChat.artifactViewing",
            }),
        ).toBeInTheDocument();

        fireEvent.click(
            screen.getByRole("button", {
                name: "blog.agentChat.artifactDownloadFile:合同_签定日期2026年09月30日.pdf",
            }),
        );
        await waitFor(() => expect(readSpy).toHaveBeenCalledWith(144, { timeout: 120000, _skipRetry: true }));
        await waitFor(() =>
            expect(clicks).toEqual([
                {
                    href: "blob:artifact",
                    download: "合同_签定日期2026年09月30日.pdf",
                },
            ]),
        );
        expect(blobs).toHaveLength(1);
        expect(blobs[0].type).toBe("application/pdf");
    });

    it("previews and marks viewing state for attachmentId-backed image artifacts", async () => {
        const pngBytes = new Uint8Array([137, 80, 78, 71]).buffer;
        const readSpy = vi
            .spyOn(agentConversationService, "readAttachment")
            .mockResolvedValue(pngBytes);

        const imagePayload = {
            id: "sandbox-178-1",
            name: "已去掉答案的练习图片",
            entry: "数学练习_已去除答案.png",
            files: [
                {
                    path: "数学练习_已去除答案.png",
                    content: "",
                    contentType: "image/png",
                    attachmentId: 178,
                    url: "https://media.example/clean-math.png",
                },
            ],
        };

        function Host() {
            const { file } = useAgentImagePreview();
            return (
                <>
                    <ArtifactCard payload={imagePayload} />
                    {file ? (
                        <div data-testid="opened-image-file-preview">
                            {`${file.id}:${file.name}:${file.contentType}`}
                        </div>
                    ) : null}
                </>
            );
        }

        render(
            <AgentImagePreviewProvider>
                <Host />
            </AgentImagePreviewProvider>,
        );

        fireEvent.click(
            screen.getByRole("button", {
                name: "blog.agentChat.artifactOpenPreview",
            }),
        );
        expect(
            screen.getByTestId("opened-image-file-preview"),
        ).toHaveTextContent("178:数学练习_已去除答案.png:image/png");
        expect(
            screen.getByRole("button", {
                name: "blog.agentChat.artifactViewing",
            }),
        ).toBeInTheDocument();

        fireEvent.click(
            screen.getByRole("button", {
                name: "blog.agentChat.artifactDownloadFile:数学练习_已去除答案.png",
            }),
        );
        await waitFor(() => expect(readSpy).toHaveBeenCalledWith(178, { timeout: 120000, _skipRetry: true }));
    });

    it("previews attachmentId-backed PDF and PNG tabs inside AgentArtifactPreviewPanel instead of blank code lines", async () => {
        const pdfBytes = new TextEncoder().encode("%PDF-1.7 exam").buffer;
        const pngBytes = new Uint8Array([137, 80, 78, 71]).buffer;
        let blobCounter = 0;
        URL.createObjectURL = vi.fn((blob) => {
            blobs.push(blob);
            blobCounter += 1;
            return `blob:artifact-${blobCounter}`;
        });
        const readSpy = vi
            .spyOn(agentConversationService, "readAttachment")
            .mockImplementation(async (id) => (id === 301 ? pdfBytes : pngBytes));

        const multiPayload = {
            id: "sandbox-exam-1",
            name: "无答案试卷.pdf",
            entry: "无答案试卷.pdf",
            files: [
                {
                    path: "无答案试卷.pdf",
                    content: "",
                    contentType: "application/pdf",
                    attachmentId: 301,
                },
                {
                    path: "无答案试卷.png",
                    content: "",
                    contentType: "image/png",
                    attachmentId: 302,
                },
            ],
        };

        function Host() {
            const { artifact } = useAgentImagePreview();
            return (
                <>
                    <ArtifactCard payload={multiPayload} />
                    {artifact ? (
                        <AgentArtifactPreviewPanel artifact={artifact} />
                    ) : null}
                </>
            );
        }

        render(
            <AgentImagePreviewProvider>
                <Host />
            </AgentImagePreviewProvider>,
        );

        const stack = screen.getByTestId("file-artifact-icon-stack");
        expect(stack).toHaveAttribute("data-types", "pdf,img");

        fireEvent.click(
            screen.getByRole("button", {
                name: "blog.agentChat.artifactOpenPreview",
            }),
        );

        await waitFor(() =>
            expect(readSpy).toHaveBeenCalledWith(
                301,
                expect.objectContaining({ signal: expect.any(AbortSignal) }),
            ),
        );
        const tabpanel = screen.getByRole("tabpanel", { name: "无答案试卷.pdf" });
        const iframe = await within(tabpanel).findByTitle("无答案试卷.pdf");
        expect(iframe).toHaveAttribute(
            "src",
            "blob:artifact-1#toolbar=0&navpanes=0&view=FitH",
        );
        expect(
            screen.queryByTestId("syntax-highlighter"),
        ).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("tab", { name: /无答案试卷\.png/ }));
        await waitFor(() =>
            expect(readSpy).toHaveBeenCalledWith(
                302,
                expect.objectContaining({ signal: expect.any(AbortSignal) }),
            ),
        );
        const img = await screen.findByRole("img", { name: "无答案试卷.png" });
        expect(img).toHaveAttribute("src", "blob:artifact-2");
        expect(
            screen.queryByTestId("syntax-highlighter"),
        ).not.toBeInTheDocument();

        // Switching back and forth between already-loaded tabs must not refetch or recreate Blob URLs.
        fireEvent.click(screen.getByRole("tab", { name: /无答案试卷\.pdf/ }));
        const pdfPanelAgain = screen.getByRole("tabpanel", {
            name: "无答案试卷.pdf",
        });
        expect(within(pdfPanelAgain).getByTitle("无答案试卷.pdf")).toBe(iframe);
        fireEvent.click(screen.getByRole("tab", { name: /无答案试卷\.png/ }));
        expect(screen.getByRole("img", { name: "无答案试卷.png" })).toBe(img);
        expect(readSpy).toHaveBeenCalledTimes(2);
        expect(URL.createObjectURL).toHaveBeenCalledTimes(2);
        expect(revoked).toHaveLength(0);
    });

    it("previews remote URL PDF and image files in AgentArtifactPreviewPanel", () => {
        const remotePayload = {
            id: "remote-exam-1",
            name: "空白试卷_修正版.pdf",
            entry: "空白试卷_修正版.pdf",
            files: [
                {
                    path: "空白试卷_修正版.pdf",
                    url: "https://files.example/blank-exam.pdf",
                    contentType: "application/pdf",
                },
                {
                    path: "空白试卷_修正版.png",
                    url: "https://files.example/blank-exam.png",
                    contentType: "image/png",
                },
            ],
        };

        render(
            <AgentImagePreviewProvider>
                <AgentArtifactPreviewPanel artifact={remotePayload} />
            </AgentImagePreviewProvider>,
        );

        const remotePanel = screen.getByRole("tabpanel", {
            name: "空白试卷_修正版.pdf",
        });
        expect(
            within(remotePanel).getByTitle("空白试卷_修正版.pdf"),
        ).toHaveAttribute(
            "src",
            "https://files.example/blank-exam.pdf#toolbar=0&navpanes=0&view=FitH",
        );

        fireEvent.click(
            screen.getByRole("tab", { name: /空白试卷_修正版\.png/ }),
        );
        expect(
            screen.getByRole("img", { name: "空白试卷_修正版.png" }),
        ).toHaveAttribute("src", "https://files.example/blank-exam.png");
    });
});
