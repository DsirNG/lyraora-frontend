import { ToastProvider } from "@app/providers/ToastProvider";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { it, expect } from "vitest";
import { conversationImages } from "./conversationImages";
import {
    AgentImagePreviewProvider,
    AgentImagePreviewPanel,
} from "./AgentImagePreview";
import ImageToolResult from "./ImageToolResult";
const photo = (n) => ({
    assetId: n,
    url: `https://cdn.example/${n}.png`,
    title: `photo-${n}`,
});
const row = (n, runVersion) => ({
    kind: "tool_result",
    id: n,
    runVersion,
    toolName: "image_edit",
    content: JSON.stringify(photo(n)),
});
const live = (n) => ({
    type: "tool",
    tool: "image_edit",
    phase: "end",
    result: photo(n),
});
it("groups across thoughts but not user turns, indexes uploads and artifacts and deduplicates resends", () => {
    const { timeline, images, steps } = conversationImages(
        [
            {
                role: "user",
                attachments: [{ ...photo(0), contentType: "image/png" }],
            },
            row(1, 2),
            { kind: "thought" },
            row(2, 2),
            {
                kind: "artifact",
                content: JSON.stringify({
                    files: [{ ...photo(3), path: "result.png" }],
                }),
            },
            row(4, 3),
        ],
        [
            { type: "user" },
            live(5),
            live(6),
            { ...live(6), result: { ...photo(6), url: "/renewed.png" } },
            { type: "image_preview", result: photo(7) },
        ],
    );
    expect(images.map((x) => x.assetId)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(timeline[1].imageGroup.images).toHaveLength(2);
    expect(timeline[3].imageGroup).toBeNull();
    expect(timeline[5].imageGroup.images).toHaveLength(1);
    expect(steps[1].imageGroup.images).toHaveLength(2);
});
it("opens at a global offset, crosses turns, and keeps selection when another image arrives", () => {
    function View({ extra }) {
        const g = conversationImages(
            [row(1, 1), row(2, 2), row(3, 2)],
            extra ? [live(4)] : [],
        );
        return (
            <AgentImagePreviewProvider>
                <ImageToolResult group={g.timeline[1].imageGroup} />
                <AgentImagePreviewPanel images={g.images} />
            </AgentImagePreviewProvider>
        );
    }
    const { rerender } = render(
        <ToastProvider>
            <View />
        </ToastProvider>,
    );
    expect(screen.getByAltText("photo-2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Show all images|显示全部图片|查看全部图片/ }));
    expect(screen.getByRole("button", { name: /^(Image 2|第 2 张)$/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^(Image 1|第 1 张)$/ }));
    const panel = screen.getByRole("complementary");
    expect(within(panel).getByText("2 / 3")).toBeInTheDocument();
    fireEvent.keyDown(panel, { key: "ArrowLeft" });
    expect(within(panel).getByText("1 / 3")).toBeInTheDocument();
    rerender(
        <ToastProvider>
            <View extra />
        </ToastProvider>,
    );
    expect(within(panel).getByText("1 / 4")).toBeInTheDocument();
    expect(within(panel).getByRole("link")).toHaveAttribute(
        "href",
        photo(1).url,
    );
});
