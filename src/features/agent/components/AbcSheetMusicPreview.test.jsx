import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import AbcSheetMusicPreview from "./AbcSheetMusicPreview";
import AgentDocumentPreviewPanel from "./AgentDocumentPreviewPanel";
import { AgentImagePreviewProvider } from "./AgentImagePreview";

vi.mock("react-i18next", async (importOriginal) => ({
    ...await importOriginal(),
    useTranslation: () => ({
        t: (key) => key,
    }),
}));

vi.mock("../services/agentConversationService", () => ({
    agentConversationService: {
        readAttachment: vi.fn(async () => new Uint8Array([1, 2, 3, 4])),
    },
}));

describe("AbcSheetMusicPreview & Audio Attachment Preview", () => {
    it("renders playable SVG staff notation from ABC violin notation", async () => {
        const abc = [
            "X:1",
            "T:瑶族舞曲",
            "M:4/4",
            "L:1/16",
            "K:Em",
            "E4 G4 A4 B4 | d4 B4 A4 G4 |]",
        ].join("\n");

        render(<AbcSheetMusicPreview code={abc} title="瑶族舞曲" />);

        await waitFor(() => {
            expect(screen.getByText("sheetMusic.downloadSvg")).toBeInTheDocument();
        });
        const canvas = screen.getByTestId("abc-sheet-music-canvas");
        expect(canvas.querySelector("svg")).not.toBeNull();
        // Avoid raw .bg-white which global dark theme overrides to dark surface.
        expect(canvas).not.toHaveClass("bg-white");
        expect(canvas).toHaveClass("text-[#171717]");
    });

    it("renders an inline HTML5 audio player when previewing an uploaded .m4a attachment", async () => {
        if (!URL.createObjectURL) URL.createObjectURL = () => "blob:test-audio";
        if (!URL.revokeObjectURL) URL.revokeObjectURL = () => {};
        const createSpy = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:test-audio");
        const revokeSpy = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});

        render(
            <AgentImagePreviewProvider>
                <AgentDocumentPreviewPanel
                    file={{ id: 12, name: "瑶族舞曲.m4a", contentType: "audio/mp4" }}
                />
            </AgentImagePreviewProvider>,
        );

        await waitFor(() => {
            const audioEl = document.querySelector("audio");
            expect(audioEl).not.toBeNull();
            expect(audioEl.getAttribute("src")).toBe("blob:test-audio");
        });

        createSpy.mockRestore();
        revokeSpy.mockRestore();
    });
});
