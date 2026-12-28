import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Tooltip from "./index";

describe("Tooltip", () => {
    it("renders floating UI label and optional shortcut on hover and hides on leave", () => {
        render(
            <Tooltip content="搜索对话" shortcut="Ctrl K">
                <button type="button">搜索</button>
            </Tooltip>,
        );

        const trigger = screen.getByRole("button", { name: "搜索" });
        expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

        fireEvent.mouseEnter(trigger);
        const tooltip = screen.getByRole("tooltip");
        expect(tooltip).toHaveTextContent("搜索对话");
        expect(tooltip).toHaveTextContent("Ctrl K");

        fireEvent.mouseLeave(trigger);
        expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    });

    it("does not show tooltip when disabled", () => {
        render(
            <Tooltip content="短信接码" disabled>
                <button type="button">短信接码</button>
            </Tooltip>,
        );

        fireEvent.mouseEnter(screen.getByRole("button", { name: "短信接码" }));
        expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    });

    it("shows on focus, dismisses on Escape or click, and resets open state when disabled toggles", () => {
        const { rerender } = render(
            <Tooltip content="展开侧栏">
                <button type="button">展开</button>
            </Tooltip>,
        );

        const trigger = screen.getByRole("button", { name: "展开" });
        fireEvent.focus(trigger);
        expect(screen.getByRole("tooltip")).toHaveTextContent("展开侧栏");

        fireEvent.keyDown(window, { key: "Escape" });
        expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

        fireEvent.mouseEnter(trigger);
        expect(screen.getByRole("tooltip")).toHaveTextContent("展开侧栏");
        fireEvent.click(trigger);
        expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

        fireEvent.mouseEnter(trigger);
        expect(screen.getByRole("tooltip")).toBeInTheDocument();

        rerender(
            <Tooltip content="展开侧栏" disabled>
                <button type="button">展开</button>
            </Tooltip>,
        );
        expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

        rerender(
            <Tooltip content="展开侧栏" disabled={false}>
                <button type="button">展开</button>
            </Tooltip>,
        );
        expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    });

    it("positions right tooltip outside [data-sidebar-rail] boundary rather than overlapping rail padding", () => {
        Object.defineProperty(window, "innerWidth", {
            configurable: true,
            value: 1280,
        });
        Object.defineProperty(window, "innerHeight", {
            configurable: true,
            value: 800,
        });

        render(
            <aside data-sidebar-rail="true" data-testid="rail">
                <Tooltip content="PPT 案例" offset={8}>
                    <button type="button">PPT 案例</button>
                </Tooltip>
            </aside>,
        );

        const rail = screen.getByTestId("rail");
        const trigger = screen.getByRole("button", { name: "PPT 案例" });
        rail.getBoundingClientRect = () => ({
            left: 0,
            right: 68,
            top: 0,
            bottom: 800,
            width: 68,
            height: 800,
        });
        trigger.parentElement.getBoundingClientRect = () => ({
            left: 12,
            right: 56,
            top: 200,
            bottom: 236,
            width: 44,
            height: 36,
        });

        fireEvent.mouseEnter(trigger);
        const tooltip = screen.getByRole("tooltip");
        expect(tooltip.style.left).toBe("76px");
    });
});
