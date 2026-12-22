import { it, expect, vi } from "vitest";
import {
    render,
    screen,
    fireEvent,
    within,
} from "@testing-library/react";
import {
    AgentImagePreviewProvider,
    AgentImagePreviewPanel,
} from "./AgentImagePreview";
import { ArtifactMessage } from "./AgentMessageParts";
import { agentConversationService } from "../services/agentConversationService";
import { zipReader } from "../services/zipReader";
vi.mock("@shared/hooks/useToast", () => ({ useToast: () => ({ error: vi.fn() }) }));
vi.mock("../services/zipReader", () => ({ zipReader: vi.fn() }));
vi.mock("../services/agentConversationService", () => ({
    agentConversationService: { readAttachment: vi.fn() },
}));
vi.mock("react-i18next", async (original) => ({
    ...(await original()),
    useTranslation: () => ({ t: (key) => key }),
}));
it("opens a historical attachment once and downloads the unchanged original from the right panel", async () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const click = vi
        .spyOn(HTMLAnchorElement.prototype, "click")
        .mockImplementation(() => {});
    const urls = [];
    URL.createObjectURL = (blob) => {
        urls.push(blob);
        return "blob:page";
    };
    URL.revokeObjectURL = vi.fn();
    const reader = {
        index: vi.fn().mockResolvedValue([
            { path: "01.png", type: "image/png", size: 1 },
            { path: "02.png", type: "image/png", size: 1 },
        ]),
        read: vi.fn().mockResolvedValue(new Blob(["x"], { type: "image/png" })),
        close: vi.fn(),
    };
    zipReader.mockReturnValue(reader);
    agentConversationService.readAttachment.mockResolvedValue(
        new ArrayBuffer(19),
    );
    const message = {
        content: JSON.stringify({
            kind: "document",
            files: [{ attachmentId: 193, path: "story.zip" }],
        }),
    };
    const view = render(
        <AgentImagePreviewProvider>
            <ArtifactMessage message={message} />
            <AgentImagePreviewPanel />
        </AgentImagePreviewProvider>,
    );
    fireEvent.click(await screen.findByAltText("01.png"));
    const panel = within(await screen.findByRole("complementary"));
    fireEvent.click(panel.getByLabelText("gallery.next"));
    await panel.findByAltText("02.png");
    fireEvent.click(panel.getByText("gallery.originalZip"));
    expect(click).toHaveBeenCalledTimes(1);
    expect(urls.at(-1).size).toBe(19);
    expect(agentConversationService.readAttachment).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(reader.close).toHaveBeenCalled();
    click.mockRestore();
    vi.unstubAllGlobals();
});

it("opens the model bundle via owned attachment and offers model, viewer and contact sheet", async () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const reader = {
        index: vi.fn().mockResolvedValue([
            { path: "model.glb", type: "application/octet-stream", size: 120 },
            { path: "preview.jpg", type: "image/jpeg", size: 3 },
        ]),
        read: vi.fn().mockResolvedValue(new Blob(["jpg"], { type: "image/jpeg" })),
        close: vi.fn(),
    };
    zipReader.mockReturnValue(reader);
    agentConversationService.readAttachment.mockResolvedValue(new ArrayBuffer(20));
    const message = { content: JSON.stringify({
        kind: "document", files: [{ attachmentId: 195, path: "model.lyraform.zip" }],
    }) };
    const view = render(<AgentImagePreviewProvider>
        <ArtifactMessage message={message} />
    </AgentImagePreviewProvider>);
    try {
        await screen.findByText("blog.agentChat.model3d.openDetail");
        expect(screen.getByText("blog.agentChat.model3d.getGlb")).toBeTruthy();
        expect(screen.getByText("blog.agentChat.model3d.getViews")).toBeTruthy();
        expect(screen.getByText("blog.agentChat.model3d.offline")).toBeTruthy();
        expect(reader.read).not.toHaveBeenCalledWith("model.glb", expect.anything());
    } finally {
        view.unmount();
        vi.unstubAllGlobals();
    }
});
