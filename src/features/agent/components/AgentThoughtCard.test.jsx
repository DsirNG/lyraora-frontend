import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import zh from "../../../locales/zh";
import en from "../../../locales/en";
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

    it.each(["zh", "en"])("labels title-only records and preserves a later detailed summary (%s)", async (lng) => {
        const i18n = createInstance();
        const translation = lng === "zh" ? zh : en;
        await i18n.init({ lng, resources: { [lng]: { translation } } });
        const card = (content) => (
            <I18nextProvider i18n={i18n}>
                <AgentThoughtCard content={content} durationMs={34000} />
            </I18nextProvider>
        );
        const { rerender } = render(card("**Planning deck structure**\n\n**我在搭建十页框架**"));
        expect(screen.queryByRole("button")).toBeNull();
        expect(screen.getByText("Planning deck structure · 我在搭建十页框架")).toBeInTheDocument();
        rerender(card(markdownThought));
        const toggle = screen.getByRole("button", { expanded: false });
        expect(toggle).toHaveTextContent("34s");
        fireEvent.click(toggle);
        expect(screen.getByText(/搭建12页叙事/)).toBeInTheDocument();
    });

    it("keeps a long sequence of heading-only summaries to the last two distinct stages", () => {
        render(<AgentThoughtCard content={"**Planning**\n\n**Drafting**\n\n**Checking**\n\n**Checking**"} />);
        expect(screen.getByText("Drafting · Checking")).toBeInTheDocument();
        expect(screen.queryByRole("button")).toBeNull();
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
