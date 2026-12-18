import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import i18n, { i18nReady } from "@locales";
import HomePage from "./HomePage";

vi.mock("@features/auth", () => ({
    isLoggedIn: () => false,
}));

describe("HomePage official website", () => {
    it("renders primary headline, navigation, and switches interactive agent workflows", () => {
        render(
            <MemoryRouter>
                <HomePage />
            </MemoryRouter>,
        );

        expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
        expect(document.querySelector('a[aria-label="Lyraora"] img')).toHaveAttribute("src", expect.stringMatching(/lyraora-logo\.svg\?v=\w+/));
        expect(document.getElementById("agent")).toBeInTheDocument();
        expect(document.getElementById("creator")).toBeInTheDocument();
        expect(document.getElementById("ecosystem")).toBeInTheDocument();
        expect(document.getElementById("architecture")).toBeInTheDocument();
        expect(
            screen.getAllByRole("link", {
                name: /进入工作台|开始使用|Open Workspace|Get Started/,
            }).length,
        ).toBeGreaterThan(0);

        const reasoningTab = screen.getByRole("tab", {
            name: /任务规划|Task planning/,
        });
        fireEvent.click(reasoningTab);
        expect(reasoningTab).toHaveAttribute("aria-selected", "true");

        const correctOption = screen.getByRole("button", {
            name: /审批卡片|approval card/,
        });
        fireEvent.click(correctOption);
        expect(screen.getByRole("status")).toHaveTextContent(
            /回答正确|Correct/,
        );
    });

    it("toggles document preview formats and visual comparison cleanly", () => {
        render(
            <MemoryRouter>
                <HomePage />
            </MemoryRouter>,
        );

        const docsTab = screen.getByRole("tab", {
            name: /多格式文件|Multi-format files/,
        });
        fireEvent.click(docsTab);
        const codeFormatTab = screen.getByRole("tab", { name: "CODE" });
        fireEvent.click(codeFormatTab);
        expect(codeFormatTab).toHaveAttribute("aria-selected", "true");
        expect(screen.getByText(/sync-pipeline\.mjs/)).toBeInTheDocument();

        const visualTab = screen.getByRole("tab", {
            name: /图像生成|Image generation/,
        });
        fireEvent.click(visualTab);
        const beforeBtn = screen.getByRole("button", {
            name: /编辑前|Before/,
        });
        fireEvent.click(beforeBtn);
        expect(beforeBtn).toHaveAttribute("aria-pressed", "true");
    });

    it("switches interface language between Chinese and English via footer control", async () => {
        await i18nReady;
        render(
            <MemoryRouter>
                <HomePage />
            </MemoryRouter>,
        );

        const getLangButton = () =>
            screen.getByRole("button", {
                name: /切换界面语言|Switch interface language/,
            });
        const initialHeading = screen.getByRole("heading", {
            level: 1,
        }).textContent;
        const initialLang = i18n.language;

        fireEvent.click(getLangButton());
        await vi.waitFor(() => {
            expect(i18n.language).not.toBe(initialLang);
            expect(
                screen.getByRole("heading", { level: 1 }).textContent,
            ).not.toBe(initialHeading);
        });

        // Toggle back to confirm bidirectional switching
        fireEvent.click(getLangButton());
        await vi.waitFor(() => {
            expect(
                screen.getByRole("heading", { level: 1 }).textContent,
            ).toBe(initialHeading);
        });
    });
});
