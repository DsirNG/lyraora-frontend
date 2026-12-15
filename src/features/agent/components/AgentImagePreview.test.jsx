import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AgentImagePreviewProvider, AgentImagePreviewPanel } from "./AgentImagePreview";
import ImageToolResult from "./ImageToolResult";

describe("chat image side preview", () => {
    it.each(["https://cdn.example/animation.gif", "data:image/gif;base64,YQ=="])("opens %s without a modal and closes with Escape", url => {
        render(<AgentImagePreviewProvider>
            <ImageToolResult url={url} title="Basketball" />
            <AgentImagePreviewPanel />
        </AgentImagePreviewProvider>);
        fireEvent.click(screen.getByRole("img", { name: "Basketball" }));
        const panel = screen.getByRole("complementary");
        expect(within(panel).getByRole("img", { name: "Basketball" })).toHaveAttribute("src", url);
        const downloadLink = within(panel).getByRole("link");
        expect(downloadLink).toHaveAttribute("href", url);
        expect(downloadLink).toHaveAttribute("download", "Basketball.gif");
        if (url.startsWith("https://")) {
            expect(downloadLink).toHaveAttribute("target", "_blank");
        } else {
            expect(downloadLink).not.toHaveAttribute("target");
        }
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        fireEvent.keyDown(panel, { key: "Escape" });
        expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole("img", { name: "Basketball" }));
        const reopened=screen.getByRole("complementary");
        fireEvent.click(within(reopened).getByRole("button",{name:"Toggle fullscreen"}));
        expect(reopened).toHaveStyle({position:"fixed"});
        fireEvent.keyDown(reopened,{key:"Escape"});
        fireEvent.click(within(reopened).getByRole("button",{name:"Close preview"}));
        expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
    });
});
