import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Pin, Trash2 } from "lucide-react";
import RowActionsMenu from "./index";

describe("RowActionsMenu", () => {
    it("renders compact menu items, closes on external scroll, ignores internal scroll, and restores focus on Escape", () => {
        const onPin = vi.fn();
        const onDelete = vi.fn();
        render(
            <div data-testid="scroll-container">
                <RowActionsMenu
                    size="sm"
                    ariaLabel="Actions"
                    actions={[
                        { key: "pin", label: "Pin", icon: Pin, onClick: onPin },
                        {
                            key: "delete",
                            label: "Delete",
                            icon: Trash2,
                            danger: true,
                            onClick: onDelete,
                        },
                    ]}
                />
            </div>,
        );

        const trigger = screen.getByRole("button", { name: "Actions" });
        fireEvent.click(trigger);

        const menu = screen.getByRole("menu");
        const pinItem = screen.getByRole("menuitem", { name: "Pin" });
        expect(pinItem).toHaveClass("h-8", "text-caption", "font-normal");

        // Scrolling inside the menu keeps it open.
        fireEvent.scroll(menu);
        expect(screen.getByRole("menu")).toBeInTheDocument();

        // Scrolling outside the menu closes it immediately.
        fireEvent.scroll(screen.getByTestId("scroll-container"));
        expect(screen.queryByRole("menu")).not.toBeInTheDocument();

        // Re-open and press Escape -> closes and restores focus to trigger.
        fireEvent.click(trigger);
        expect(screen.getByRole("menu")).toBeInTheDocument();
        fireEvent.keyDown(document, { key: "Escape" });
        expect(screen.queryByRole("menu")).not.toBeInTheDocument();
        expect(trigger).toHaveFocus();

        // Clicking an action runs it and closes the menu.
        fireEvent.click(trigger);
        fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
        expect(onDelete).toHaveBeenCalledOnce();
        expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    });
});
