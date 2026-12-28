import React from "react";
import { MemoryRouter } from "react-router-dom";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import WorkspaceSidebar from "./WorkspaceSidebar";

vi.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key, fallback) =>
            ({
                "workspace.agent.newConversation": "新建对话",
                "contentLibrary.articles": "文章",
                "contentLibrary.plans": "发布计划",
                "workspace.agent.nav.writing": "创作",
                "workspace.agent.nav.documents": "文档",
                "workspace.agent.nav.memory": "记忆",
                "workspace.menu.images": "图片",
                "workspace.menu.plugins": "插件",
                "workspace.menu.currentChat": "当前对话",
                "workspace.agent.workspaceNav": "工作区",
                "workspace.agent.collapseSidebar": "收起侧栏",
                "workspace.agent.expandSidebar": "展开侧栏",
                "workspace.agent.resizeSidebar": "调整侧栏宽度",
                "workspace.agent.tools": "工具",
                "blog.agentChat.recentChats": "最近聊天",
                "workspace.agent.groups.pinned": "置顶",
                "workspace.agent.groups.recent": "最近",
                "blog.agent.untitled": "未命名对话",
            })[key] || fallback || key,
    }),
}));

vi.mock("@features/agent", () => ({ agentConversationService: { list: vi.fn() } }));
vi.mock("./WorkspaceAccountMenu", () => ({ default: () => null }));
vi.mock("./WorkspaceConversationSearchModal", () => ({ default: () => null }));

const renderSidebar = ({
    layout = "top",
    activeConversationId = null,
    activeView = null,
    chatEnabled = true,
    onNewConversation = vi.fn(),
    onSelectView = vi.fn(),
} = {}) =>
    render(
        <MemoryRouter>
            <WorkspaceSidebar
                layout={layout}
                sessions={[
                    {
                        id: "chat-1",
                        title: "当前对话",
                        status: "done",
                        updatedAt: "2026-10-14 12:00:00",
                    },
                ]}
                activeConversationId={activeConversationId}
                activeView={activeView}
                chatEnabled={chatEnabled}
                onNewConversation={onNewConversation}
                onSelectConversation={vi.fn()}
                onTogglePin={vi.fn()}
                onOpenSettings={vi.fn()}
                onSelectView={onSelectView}
            />
        </MemoryRouter>,
    );

describe("WorkspaceSidebar selection", () => {
    it("selects the active conversation without also selecting new conversation", () => {
        renderSidebar({ activeConversationId: "chat-1" });

        const newConversation = screen
            .getByText("新建对话")
            .closest("button");
        const selectedConversation = screen
            .getAllByText("当前对话")
            .find((el) => el.closest(".group"))
            ?.closest(".group");
        const workspaceNav = within(
            screen.getByRole("navigation", { name: "工具" }),
        );
        const currentChatTab = workspaceNav.getByRole("button", {
            name: "当前对话",
        });

        expect(selectedConversation).toHaveClass("bg-brand-soft");
        expect(selectedConversation).toHaveClass("text-brand-fg");
        expect(currentChatTab).toHaveAttribute("aria-current", "page");
        expect(currentChatTab).toHaveClass("text-brand-fg");
        expect(
            currentChatTab.querySelector('[data-island-active-pill="true"]'),
        ).toHaveClass("spatial-island-active-pill");
        expect(newConversation).not.toHaveClass("text-brand-fg");
        expect(
            newConversation.querySelector('[data-island-active-pill="true"]'),
        ).toBeNull();
        expect(newConversation).not.toHaveAttribute("aria-current", "page");
    });

    it("uses the same selection style and clears chat selection for workspace views", () => {
        const onSelectView = vi.fn();
        renderSidebar({
            activeConversationId: "chat-1",
            activeView: "images",
            onSelectView,
        });

        const workspaceNav = within(
            screen.getByRole("navigation", { name: "工具" }),
        );
        const selectedView = workspaceNav.getByRole("button", {
            name: "图片",
        });
        const currentChatTab = workspaceNav.getByRole("button", {
            name: "当前对话",
        });
        const conversation = screen
            .getAllByText("当前对话")
            .find((el) => el.closest(".group"))
            ?.closest(".group");

        expect(selectedView).toHaveClass("text-brand-fg");
        expect(
            selectedView.querySelector('[data-island-active-pill="true"]'),
        ).toHaveClass("spatial-island-active-pill");
        expect(selectedView).toHaveAttribute("aria-current", "page");
        expect(currentChatTab).not.toHaveAttribute("aria-current", "page");
        expect(
            currentChatTab.querySelector('[data-island-active-pill="true"]'),
        ).toBeNull();
        expect(conversation).not.toHaveClass("bg-brand-soft");

        fireEvent.click(currentChatTab);
        expect(onSelectView).toHaveBeenCalledWith("chat");
    });

    it("selects new conversation only when no chat or workspace view is active", () => {
        renderSidebar();

        const newConversation = screen
            .getByText("新建对话")
            .closest("button");
        const conversation = screen.getByText("当前对话").closest(".group");

        expect(newConversation).toHaveClass("text-brand-fg");
        expect(
            newConversation.querySelector('[data-island-active-pill="true"]'),
        ).toHaveClass("spatial-island-active-pill");
        expect(newConversation).toHaveAttribute("aria-current", "page");
        expect(conversation).not.toHaveClass("bg-brand-soft");
    });

    it("shows the hover pill only on inactive tabs to avoid shifting the active tab", () => {
        renderSidebar({
            activeConversationId: "chat-1",
            activeView: null,
        });

        const workspaceNav = within(
            screen.getByRole("navigation", { name: "工具" }),
        );
        const currentChatTab = workspaceNav.getByRole("button", {
            name: "当前对话",
        });
        const imagesTab = workspaceNav.getByRole("button", {
            name: "图片",
        });

        fireEvent.mouseEnter(currentChatTab);
        expect(
            currentChatTab.querySelector('[data-island-hover-pill="true"]'),
        ).toBeNull();

        fireEvent.mouseEnter(imagesTab);
        expect(
            imagesTab.querySelector('[data-island-hover-pill="true"]'),
        ).not.toBeNull();
    });

    it("renders the animated current-chat tab shell only when a conversation is active", () => {
        const { rerender } = renderSidebar({ activeConversationId: null });

        expect(
            screen.queryByTestId("island-current-chat-shell"),
        ).not.toBeInTheDocument();

        rerender(
            <MemoryRouter>
                <WorkspaceSidebar
                    sessions={[
                        {
                            id: "chat-1",
                            title: "当前对话",
                            status: "done",
                            updatedAt: "2026-10-14 12:00:00",
                        },
                    ]}
                    activeConversationId="chat-1"
                    activeView={null}
                    chatEnabled
                    onNewConversation={vi.fn()}
                    onSelectConversation={vi.fn()}
                    onTogglePin={vi.fn()}
                    onOpenSettings={vi.fn()}
                    onSelectView={vi.fn()}
                />
            </MemoryRouter>,
        );

        expect(
            screen.getByTestId("island-current-chat-shell"),
        ).toBeInTheDocument();
    });

    it("hides chat entrypoints, history, and search when chatEnabled is false", () => {
        const onNewConversation = vi.fn();
        const onSelectView = vi.fn();
        renderSidebar({
            activeView: "plugins",
            chatEnabled: false,
            onNewConversation,
            onSelectView,
        });

        expect(screen.queryByText("新建对话")).not.toBeInTheDocument();
        expect(screen.queryByLabelText("最近聊天")).not.toBeInTheDocument();
        expect(screen.queryByText("当前对话")).not.toBeInTheDocument();

        const workspaceNav = within(
            screen.getByRole("navigation", { name: "工具" }),
        );
        expect(workspaceNav.getByRole("button", { name: "图片" })).toBeInTheDocument();
        expect(workspaceNav.getByRole("button", { name: "插件" })).toBeInTheDocument();
        expect(workspaceNav.queryByRole("button", { name: "文章" })).not.toBeInTheDocument();
        expect(workspaceNav.queryByRole("button", { name: "发布计划" })).not.toBeInTheDocument();
        expect(workspaceNav.queryByRole("button", { name: "创作" })).not.toBeInTheDocument();
        expect(workspaceNav.queryByRole("button", { name: "文档" })).not.toBeInTheDocument();
        expect(workspaceNav.queryByRole("button", { name: "记忆" })).not.toBeInTheDocument();

        fireEvent.click(screen.getByTitle("Lyraora"));
        expect(onSelectView).toHaveBeenCalledWith("articles");
        expect(onNewConversation).not.toHaveBeenCalled();
    });

    it("renders docked left sidebar with circular collapsed icons, drag resizing with min/max clamp, drag-to-collapse, and double-click reset", () => {
        const onSelectView = vi.fn();
        renderSidebar({
            layout: "sidebar",
            activeView: "sms",
            onSelectView,
        });

        const leftSidebar = screen.getByTestId("workspace-left-sidebar");
        expect(leftSidebar).toBeInTheDocument();
        expect(leftSidebar).toHaveStyle({ width: "260px" });
        expect(leftSidebar).toHaveAttribute("data-collapsed", "false");

        leftSidebar.getBoundingClientRect = () => ({
            left: 0,
            right: parseInt(leftSidebar.style.width, 10) || 260,
            top: 0,
            bottom: 800,
            width: parseInt(leftSidebar.style.width, 10) || 260,
            height: 800,
        });

        const nav = within(leftSidebar).getByRole("navigation", { name: "工具" });
        const imagesBtn = within(nav).getByRole("button", { name: "图片" });
        fireEvent.click(imagesBtn);
        expect(onSelectView).toHaveBeenCalledWith("images");

        expect(within(leftSidebar).getByText("当前对话")).toBeInTheDocument();

        const collapseBtn = within(leftSidebar).getByRole("button", { name: "收起侧栏" });
        expect(collapseBtn).not.toHaveAttribute("title");
        fireEvent.mouseEnter(collapseBtn);
        expect(screen.getByRole("tooltip")).toHaveTextContent("收起侧栏");
        fireEvent.mouseLeave(collapseBtn);

        const resizer = within(leftSidebar).getByRole("separator", {
            name: "调整侧栏宽度",
        });
        fireEvent.pointerDown(resizer, { button: 0 });
        fireEvent.pointerMove(window, { clientX: 500 });
        expect(leftSidebar).toHaveStyle({ width: "420px" });
        fireEvent.pointerMove(window, { clientX: 180 });
        expect(leftSidebar).toHaveStyle({ width: "220px" });
        fireEvent.pointerMove(window, { clientX: 110 });
        expect(leftSidebar).toHaveAttribute("data-collapsed", "true");
        expect(leftSidebar).toHaveStyle({
            width: "64px",
            minWidth: "64px",
            maxWidth: "64px",
        });
        fireEvent.pointerUp(window);

        const collapsedNav = within(leftSidebar).getByRole("navigation", { name: "工具" });
        expect(collapsedNav).toHaveClass("items-start");
        const collapsedImagesBtn = within(collapsedNav).getByRole("button", { name: "图片" });
        expect(collapsedImagesBtn).not.toHaveAttribute("title");
        expect(collapsedImagesBtn).toHaveClass("h-10", "w-10", "rounded-full");
        fireEvent.mouseEnter(collapsedImagesBtn);
        expect(screen.getByRole("tooltip")).toHaveTextContent("图片");
        fireEvent.mouseLeave(collapsedImagesBtn);
        expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

        fireEvent.doubleClick(resizer);
        expect(leftSidebar).toHaveAttribute("data-collapsed", "false");
        expect(leftSidebar).toHaveStyle({ width: "260px" });
    });
});
