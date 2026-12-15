import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, fireEvent, screen, waitFor } from "@testing-library/react";
import NativeGallery from "./NativeGallery";
import { galleryOriginal } from "../services/galleryOriginal";
import { parseArtifactPayload } from "./artifactPayload";
import { imageArchive } from "../services/imageArchive";
import JSZip from "jszip";
vi.mock("../services/galleryOriginal", () => ({ galleryOriginal: vi.fn() }));
vi.mock("@shared/hooks/useToast", () => ({
    useToast: () => ({ error: vi.fn() }),
}));
vi.mock("react-i18next", async (original) => ({
    ...(await original()),
    useTranslation: () => ({ t: (key) => key }),
}));
const gallery = {
    kind: "gallery",
    id: "00000000-0000-4000-a000-000000000001",
    conversationId: 312,
    title: "故事",
    layout: "stack",
    items: [
        { position: 1, assetId: 10, caption: "one" },
        { position: 2, assetId: 17, caption: "two" },
    ],
};
beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal("IntersectionObserver", undefined);
    URL.createObjectURL = () => "blob:example";
    URL.revokeObjectURL = vi.fn();
    galleryOriginal
        .mockReset()
        .mockResolvedValue(new Blob(["example"], { type: "image/png" }));
});
describe("native gallery", () => {
    it("restores the WeChat preview and exact caption from the saved message in the unified deck", () => {
        const payload = {
            ...gallery,
            layout: "carousel",
            wechatCaption: "First episode #story",
        };
        render(
            <NativeGallery
                gallery={parseArtifactPayload({
                    content: JSON.stringify(payload),
                })}
            />,
        );
        expect(screen.getByText("gallery.wechatPreview")).toBeInTheDocument();
        expect(screen.getByText(payload.wechatCaption)).toBeInTheDocument();
        expect(screen.queryByRole("combobox")).toBeNull();
    });
    it("opens live and saved snapshots with no URLs", () => {
        for (const m of [
            { payload: gallery },
            { content: JSON.stringify(gallery) },
        ])
            expect(parseArtifactPayload(m)?.id).toBe(gallery.id);
        expect(parseArtifactPayload({ ...gallery, id: "invalid" })).toBeNull();
    });
    it("navigates pages, toggles unified grid view, and restores last page without cropping", async () => {
        const view = render(<NativeGallery gallery={gallery} />);
        expect(await screen.findByAltText("one")).toHaveClass(
            "h-auto",
            "w-auto",
        );
        fireEvent.click(screen.getByLabelText("gallery.next"));
        expect(await screen.findByAltText("two")).toBeInTheDocument();
        fireEvent.click(screen.getByLabelText("gallery.grid"));
        expect(screen.getByLabelText("gallery.fold")).toBeInTheDocument();
        fireEvent.click(screen.getByLabelText("gallery.fold"));
        expect(screen.getByLabelText("gallery.grid")).toBeInTheDocument();
        view.unmount();
        render(<NativeGallery gallery={gallery} />);
        expect(await screen.findByAltText("two")).toBeInTheDocument();
    });
    it("retries once before showing a per-page failure", async () => {
        galleryOriginal.mockRejectedValue(new Error("unavailable"));
        render(<NativeGallery gallery={{ ...gallery, layout: "carousel" }} />);
        await waitFor(() =>
            expect(screen.getByText("gallery.unavailable")).toBeInTheDocument(),
        );
        expect(galleryOriginal).toHaveBeenCalledTimes(2);
    });
    it("packs authenticated original bytes in reading order", async () => {
        const files = [1, 2].map((i) => ({
            title: "page",
            readOriginal: async () => ({
                type: "image/png",
                size: 1,
                arrayBuffer: async () => new Uint8Array([i]).buffer,
            }),
        }));
        const blob = await imageArchive(
            files,
            new AbortController().signal,
            () => {},
        );
        const data = await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.readAsArrayBuffer(blob);
        });
        const archive = await JSZip.loadAsync(data);
        expect(Object.keys(archive.files)).toEqual([
            "001-page.png",
            "002-page.png",
        ]);
    });
});
import {
    AgentImagePreviewProvider,
    AgentImagePreviewPanel,
} from "./AgentImagePreview";
import { within } from "@testing-library/react";
it("opens cached originals in the workspace panel, navigates and closes without a modal", async () => {
    const tree = () => (
        <AgentImagePreviewProvider>
            <NativeGallery gallery={{ ...gallery, layout: "carousel" }} />
            <AgentImagePreviewPanel />
        </AgentImagePreviewProvider>
    );
    const view = render(tree());
    fireEvent.click(await screen.findByAltText("one"));
    const panel = await screen.findByRole("complementary");
    expect(await within(panel).findByAltText("one")).toBeInTheDocument();
    view.rerender(tree());
    expect(
        galleryOriginal.mock.calls.filter((args) => args[1] === 1),
    ).toHaveLength(1);
    fireEvent.click(within(panel).getByLabelText("gallery.in"));
    expect(within(panel).getByText("150%")).toBeInTheDocument();
    fireEvent.click(within(panel).getByLabelText("gallery.full"));
    fireEvent.click(within(panel).getByLabelText("gallery.exitFull"));
    fireEvent.click(within(panel).getByLabelText("2 / 2"));
    expect(await within(panel).findByAltText("two")).toBeInTheDocument();
    fireEvent.click(within(panel).getByLabelText("1 / 2"));
    expect(document.querySelector("dialog")).toBeNull();
    fireEvent.click(within(panel).getByLabelText("gallery.next"));
    const page = await within(panel).findByAltText("two");
    fireEvent.keyDown(page, { key: "Escape" });
    expect(screen.queryByRole("complementary")).toBeNull();
});

import { GallerySources } from "./gallerySources";
it("shows existing conversation images by asset ID and falls back on error", async () => {
    render(
        <GallerySources.Provider
            value={[{ assetId: 10, url: "/existing.png" }]}
        >
            <NativeGallery gallery={{ ...gallery, layout: "carousel" }} />
        </GallerySources.Provider>,
    );
    const img = await screen.findByAltText("one");
    expect(img.getAttribute("src")).toBe("/existing.png");
    expect(galleryOriginal).not.toHaveBeenCalled();
    fireEvent.error(img);
    await waitFor(() =>
        expect(screen.getByAltText("one").getAttribute("src")).toBe(
            "blob:example",
        ),
    );
});

import { ArtifactMessage } from "./AgentMessageParts";
it("resolves attachmentId-backed gallery pages directly from GallerySources and renders pure-image sandbox artifacts as a unified gallery deck", async () => {
    const attachmentGallery = {
        ...gallery,
        items: [
            { position: 1, attachmentId: 272, caption: "E03A_18_R2.jpg" },
            { position: 2, attachmentId: 273, caption: "E03A_19_R2.jpg" },
        ],
    };
    const view = render(
        <GallerySources.Provider
            value={[
                {
                    attachmentId: 272,
                    assetId: 552,
                    url: "https://oss.example/272.jpg",
                },
                {
                    attachmentId: 273,
                    assetId: 553,
                    url: "https://oss.example/273.jpg",
                },
            ]}
        >
            <NativeGallery gallery={attachmentGallery} />
        </GallerySources.Provider>,
    );
    const front = await screen.findByAltText("E03A_18_R2.jpg");
    expect(front.getAttribute("src")).toBe("https://oss.example/272.jpg");
    expect(galleryOriginal).not.toHaveBeenCalled();
    view.unmount();

    const sandboxMessage = {
        content: JSON.stringify({
            id: "sandbox-321-42-inv",
            kind: "document",
            name: "第三集加字成片",
            entry: "E03A_05.jpg",
            files: [
                {
                    path: "E03A_05.jpg",
                    content: "",
                    contentType: "image/jpeg",
                    attachmentId: 269,
                    assetId: 549,
                    url: "https://oss.example/269.jpg",
                },
                {
                    path: "E03A_13.jpg",
                    content: "",
                    contentType: "image/jpeg",
                    attachmentId: 270,
                    assetId: 550,
                    url: "https://oss.example/270.jpg",
                },
            ],
        }),
    };
    render(<ArtifactMessage message={sandboxMessage} />);
    const artifactImg = await screen.findByAltText("E03A_05.jpg");
    expect(artifactImg.getAttribute("src")).toBe("https://oss.example/269.jpg");
    expect(screen.getByText("1/2")).toBeInTheDocument();
});
