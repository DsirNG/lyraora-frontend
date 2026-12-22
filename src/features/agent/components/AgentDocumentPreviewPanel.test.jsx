import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { agentConversationService } from "../services/agentConversationService";
import { AgentImagePreviewProvider, useAgentImagePreview } from "./AgentImagePreview";
import AgentDocumentPreviewPanel from "./AgentDocumentPreviewPanel";
import WorkspaceAgentConversationMessage from "./WorkspaceAgentConversationMessage";
import { renderWordHtml } from "./wordHtmlPreview";

vi.mock("../services/agentConversationService", () => ({ agentConversationService: { readAttachment: vi.fn(), previewAttachment: vi.fn() } }));
vi.mock("./wordHtmlPreview", () => ({ renderWordHtml: vi.fn() }));
vi.mock("./ZipArtifact", () => ({ default: ({ file, inPanel }) => <div data-testid="zip-panel-preview" data-in-panel={String(Boolean(inPanel))}>{file.path}</div> }));
vi.mock("./AgentMarkdown", () => ({ default: ({ content }) => <div>{content}</div> }));
vi.mock("./AgentMessageActions", () => ({ default: () => null }));
const first = { id: 11, name: "resume.docx", url: "https://oss.example/expired.docx", contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };
const second = { id: 12, name: "notes.txt", url: "https://oss.example/notes.txt", contentType: "text/plain" };
function Panel() {
    const { file } = useAgentImagePreview();
    return file ? <AgentDocumentPreviewPanel key={file.url} file={file} /> : null;
}
function Chat() {
    return <AgentImagePreviewProvider>
        <WorkspaceAgentConversationMessage role="user" content="Review my files" attachments={[first, second]} />
        <Panel />
    </AgentImagePreviewProvider>;
}
describe("chat document side preview", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        renderWordHtml.mockResolvedValue("<!doctype html><p>Word content</p>");
        vi.stubGlobal("URL", class extends URL {
            static createObjectURL = vi.fn(() => "blob:document-preview");
            static revokeObjectURL = vi.fn();
        });
    });
    afterEach(() => vi.unstubAllGlobals());
    it("offers parts for an embedded binary model without replacing the default HTML", async () => {
        const html = "<script>atob('Z2xURg" + "A".repeat(64) + "')</script>";
        agentConversationService.readAttachment.mockResolvedValue(new TextEncoder().encode(html).buffer);
        render(<AgentImagePreviewProvider><AgentDocumentPreviewPanel file={{ id: 21, name: "MIO.html" }} /></AgentImagePreviewProvider>);
        await screen.findByTitle("MIO.html");
        expect(screen.getByText("blog.agentChat.model3d.parts")).toBeInTheDocument();
    });
    it("runs a stored offline HTML viewer in an isolated frame and retains its original", async () => {
        const html = "<!doctype html><canvas></canvas><script>const raw=atob('Z2xURg==')</script>";
        agentConversationService.readAttachment.mockResolvedValue(new TextEncoder().encode(html).buffer);
        render(<AgentImagePreviewProvider><AgentDocumentPreviewPanel file={{ id: 19, name: "MIO.html", contentType: "text/plain" }} /></AgentImagePreviewProvider>);
        const frame = await screen.findByTitle("MIO.html");
        expect(frame).toHaveAttribute("sandbox", "allow-scripts allow-downloads");
        expect(frame.getAttribute("srcdoc")).toContain("default-src 'none'");
        expect(frame.getAttribute("srcdoc")).toContain("<canvas>");
        expect(screen.queryByText(/atob/)).toBeNull();
        expect(document.querySelector("a[download]")).toHaveAttribute("download", "MIO.html");
    });
    it("shows sandboxed Word HTML without PDF conversion and downloads the original", async () => {
        const originalBytes = new TextEncoder().encode("original DOCX").buffer;
        agentConversationService.readAttachment.mockResolvedValue(originalBytes);
        URL.createObjectURL.mockReturnValueOnce("blob:original");
        render(<Chat />);
        expect(screen.queryByRole("link", { name: first.name })).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: first.name }));
        const panel = screen.getByRole("complementary");
        await waitFor(() => expect(within(panel).getByTitle(first.name)).toHaveAttribute("srcdoc", "<!doctype html><p>Word content</p>"));
        expect(within(panel).getByTitle(first.name)).toHaveAttribute("sandbox", "");
        expect(within(panel).getByTitle(first.name)).not.toHaveAttribute("src");
        expect(screen.getByText("Review my files")).toBeInTheDocument();
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(agentConversationService.previewAttachment).not.toHaveBeenCalled();
        expect(renderWordHtml).toHaveBeenCalledWith(originalBytes);
        expect(within(panel).getByRole("link")).toHaveAttribute("href", "blob:original");
        expect(within(panel).getByRole("link")).toHaveAttribute("download", first.name);
        fireEvent.keyDown(panel, { key: "Escape" });
        expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
        expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:original");
    });
    it("aborts the previous request when selecting another attachment", async () => {
        let resolveFirst;
        agentConversationService.readAttachment.mockImplementationOnce(() => new Promise(resolve => { resolveFirst = resolve; }));
        agentConversationService.readAttachment.mockResolvedValueOnce(new TextEncoder().encode("Current file").buffer);
        render(<Chat />);
        fireEvent.click(screen.getByRole("button", { name: first.name }));
        await waitFor(() => expect(agentConversationService.readAttachment).toHaveBeenCalled());
        const signal = agentConversationService.readAttachment.mock.calls[0][1].signal;
        fireEvent.click(screen.getByRole("button", { name: second.name }));
        expect(signal.aborted).toBe(true);
        expect(await screen.findByText("Current file")).toBeInTheDocument();
        resolveFirst(new ArrayBuffer(0));
        fireEvent.keyDown(screen.getByRole("complementary"), { key: "Escape" });
        expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
    });
    it("does not fall back to an OSS URL after API failure", async () => {
        agentConversationService.readAttachment.mockRejectedValue(new Error("Forbidden"));
        render(<Chat />);
        fireEvent.click(screen.getByRole("button", { name: first.name }));
        expect(await screen.findByRole("alert")).toBeInTheDocument();
        expect(within(screen.getByRole("complementary")).getByLabelText("attachmentPreview.download")).not.toHaveAttribute("href");
    });
    it("keeps Word downloadable on conversion failure and retries only by user action", async () => {
        agentConversationService.readAttachment.mockResolvedValue(new ArrayBuffer(2));
        renderWordHtml.mockRejectedValueOnce(new Error("conversion failed"));
        renderWordHtml.mockResolvedValueOnce("<p>Recovered Word</p>");
        render(<Chat />);
        fireEvent.click(screen.getByRole("button", { name: first.name }));
        expect(await screen.findByRole("alert")).toBeInTheDocument();
        expect(within(screen.getByRole("complementary")).getByRole("link")).toHaveAttribute("href", "blob:document-preview");
        expect(screen.queryByTitle(first.name)).not.toBeInTheDocument();
        expect(renderWordHtml).toHaveBeenCalledTimes(1);
        fireEvent.click(screen.getByRole("button", { name: "attachmentPreview.retry" }));
        expect(await screen.findByTitle(first.name)).toHaveAttribute("srcdoc", "<p>Recovered Word</p>");
        expect(renderWordHtml).toHaveBeenCalledTimes(2);
    });
    it("discards a delayed conversion when another attachment is selected", async () => {
        let finish;
        agentConversationService.readAttachment.mockResolvedValue(new TextEncoder().encode("Current text").buffer);
        renderWordHtml.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
        render(<Chat />);
        fireEvent.click(screen.getByRole("button", { name: first.name }));
        await waitFor(() => expect(renderWordHtml).toHaveBeenCalled());
        const signal = agentConversationService.readAttachment.mock.calls[0][1].signal;
        fireEvent.click(screen.getByRole("button", { name: second.name }));
        expect(await screen.findByText("Current text")).toBeInTheDocument();
        expect(signal.aborted).toBe(true);
        const count = URL.createObjectURL.mock.calls.length;
        finish("<p>Stale Word content</p>");
        await waitFor(() => expect(screen.queryByTitle(first.name)).not.toBeInTheDocument());
        expect(URL.createObjectURL.mock.calls.length).toBe(count);
    });
    it("still renders PDF attachments with the PDF viewer", async () => {
        agentConversationService.readAttachment.mockResolvedValue(new TextEncoder().encode("%PDF-1.7").buffer);
        render(<AgentImagePreviewProvider><AgentDocumentPreviewPanel file={{ id: 15, name: "report.pdf", contentType: "application/pdf" }} /></AgentImagePreviewProvider>);
        expect(await screen.findByTitle("report.pdf")).toHaveAttribute("src", "blob:document-preview#toolbar=0&navpanes=0&view=FitH");
        expect(agentConversationService.readAttachment).toHaveBeenCalledWith(15, expect.objectContaining({ timeout: 120_000, _skipRetry: true }));
        expect(renderWordHtml).not.toHaveBeenCalled();
    });
    it("renders ZIP attachments with ZipArtifact inside the side panel without double-fetching", async () => {
        render(<AgentImagePreviewProvider><AgentDocumentPreviewPanel file={{ id: 244, name: "sample.zip", contentType: "application/zip" }} /></AgentImagePreviewProvider>);
        const zipPreview = await screen.findByTestId("zip-panel-preview");
        expect(zipPreview).toHaveTextContent("sample.zip");
        expect(zipPreview).toHaveAttribute("data-in-panel", "true");
        expect(agentConversationService.readAttachment).not.toHaveBeenCalled();
    });

});
