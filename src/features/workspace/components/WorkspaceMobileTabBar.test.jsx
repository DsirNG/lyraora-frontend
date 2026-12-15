import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import WorkspaceMobileTabBar from "./WorkspaceMobileTabBar";

vi.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key) =>
            ({
                "workspace.agent.workspaceNav": "工作区",
                "workspace.menu.chat": "对话",
                "workspace.menu.images": "图片",
                "workspace.menu.plugins": "插件",
                "contentLibrary.articles": "文章",
                "workspace.menu.plans": "计划",
            })[key] || key,
    }),
}));

describe("WorkspaceMobileTabBar", () => {
    it("renders 5 bottom tabs with active state and switches views on tap", () => {
        const onSelectView = vi.fn();
        render(
            <WorkspaceMobileTabBar
                activeView="images"
                chatEnabled
                hasRunningSession
                onSelectView={onSelectView}
            />,
        );

        const nav = screen.getByRole("navigation", { name: "工作区" });
        const buttons = within(nav).getAllByRole("button");
        expect(buttons).toHaveLength(5);

        expect(
            within(nav).getByRole("button", { name: "图片" }),
        ).toHaveAttribute("aria-current", "page");
        expect(
            within(nav).getByRole("button", { name: "对话" }),
        ).not.toHaveAttribute("aria-current", "page");

        fireEvent.click(within(nav).getByRole("button", { name: "文章" }));
        expect(onSelectView).toHaveBeenCalledWith("articles");

        fireEvent.click(within(nav).getByRole("button", { name: "计划" }));
        expect(onSelectView).toHaveBeenCalledWith("plans");
    });

    it("omits chat tab when chatEnabled is false", () => {
        render(
            <WorkspaceMobileTabBar
                activeView="articles"
                chatEnabled={false}
                onSelectView={vi.fn()}
            />,
        );

        const nav = screen.getByRole("navigation", { name: "工作区" });
        expect(within(nav).getAllByRole("button")).toHaveLength(4);
        expect(
            within(nav).queryByRole("button", { name: "对话" }),
        ).not.toBeInTheDocument();
        expect(
            within(nav).getByRole("button", { name: "文章" }),
        ).toHaveAttribute("aria-current", "page");
    });
});
