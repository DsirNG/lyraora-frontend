import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ImageToolResult from "./ImageToolResult";
import { ImageStack } from "./GalleryControls";

describe("ImageToolResult", () => {
    it("renders an inline provider image before OSS storage completes", () => {
        const { rerender } = render(<ImageToolResult url="data:image/png;base64,YQ==" title="Dog" storageStatus="saving" />);
        expect(screen.getByRole("img", { name: "Dog" })).toHaveAttribute("src", "data:image/png;base64,YQ==");
        expect(screen.getByRole("status")).toBeInTheDocument();
        rerender(<ImageToolResult url="https://cdn.example/dog.png" title="Dog" />);
        expect(screen.getByRole("img", { name: "Dog" })).toHaveAttribute("src", "https://cdn.example/dog.png");
        expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });

    it("renders ImageStack as a straight square bounded deck with a loading placeholder before onLoad", () => {
        const group = {
            source: "stack-1",
            failed: [],
            images: [
                { url: "https://cdn.example/1.png", title: "Page 1" },
                { url: "https://cdn.example/2.png", title: "Page 2" },
                { url: "https://cdn.example/3.png", title: "Page 3" },
            ],
        };
        const { container } = render(
            <ImageStack group={group} preview={{ image: null, openImage: vi.fn() }} />,
        );
        // Placeholder is visible while image is still loading, then clears onLoad
        expect(screen.getByRole("status")).toBeInTheDocument();
        const mainImg = screen.getByRole("img", { name: "Page 1" });
        expect(mainImg).toHaveClass("opacity-0");
        fireEvent.load(mainImg);
        expect(mainImg).toHaveClass("opacity-100");
        expect(screen.queryByRole("status")).toBeNull();
        // Square straight stack: no tilted rotate-3 / -rotate-3 classes
        expect(container.innerHTML).not.toContain("rotate-3");
        expect(container.innerHTML).toContain("aspect-square");
        expect(container.innerHTML).toContain("max-w-[360px]");
    });
});
