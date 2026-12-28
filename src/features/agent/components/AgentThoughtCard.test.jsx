import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AgentThoughtCard } from "./AgentConversationMessage";
import { extractThoughtPreview } from "../utils/thoughtPreview";

describe("AgentThoughtCard", () => {
    const markdownThought = [
        "**Drafting placeholder slides**",
        "",
        "我先按“结论标题、单页单结论”搭建12页叙事；未提供的数字标为 `待填`。",
    ].join("\n");

    it("extracts readable single-line preview without Markdown symbols", () => {
        expect(extractThoughtPreview(markdownThought)).toBe(
            "Drafting placeholder slides",
        );
        expect(extractThoughtPreview("### 先确定 12 页结构\n正文内容")).toBe(
            "先确定 12 页结构",
        );
    });

    it("shows summary preview when collapsed and renders Markdown cleanly when expanded", () => {
        render(<AgentThoughtCard content={markdownThought} durationMs={10000} />);

        const toggle = screen.getByRole("button", { expanded: false });
        expect(toggle).toHaveTextContent(/Drafting placeholder slides/);
        expect(screen.queryByText(/搭建12页叙事/)).not.toBeInTheDocument();

        fireEvent.click(toggle);
        expect(toggle).toHaveAttribute("aria-expanded", "true");

        const heading = screen.getByText("Drafting placeholder slides");
        expect(heading.tagName).toBe("STRONG");
        expect(screen.queryByText(/\*\*Drafting/)).not.toBeInTheDocument();
        expect(screen.getByText(/搭建12页叙事/)).toBeInTheDocument();
    });
});
