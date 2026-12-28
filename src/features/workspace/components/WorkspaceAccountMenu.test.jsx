import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import WorkspaceAccountMenu from "./WorkspaceAccountMenu";

vi.mock("react-i18next", () => ({
    useTranslation: () => ({ t: (key) => key }),
}));

vi.mock("@features/auth", () => ({
    logout: vi.fn(),
}));

vi.mock("@features/account", () => ({
    formatPoints: (value) => String(value ?? 0),
    getPointsOverview: vi.fn().mockResolvedValue({ balance: 100 }),
}));

vi.mock("@shared/hooks/useToast", () => ({
    useToast: () => ({ error: vi.fn() }),
}));

describe("WorkspaceAccountMenu sizing", () => {
    it("matches expanded left sidebar trigger width instead of overflowing past sidebar edge", () => {
        Object.defineProperty(window, "innerWidth", {
            configurable: true,
            value: 1280,
        });
        Object.defineProperty(window, "innerHeight", {
            configurable: true,
            value: 800,
        });

        render(
            <MemoryRouter>
                <aside data-sidebar-rail="true" data-testid="rail">
                    <WorkspaceAccountMenu
                        userInfo={{ username: "Lyraora", email: "admin@lyraora.com", tier: "ULTRA" }}
                        onOpenSettings={vi.fn()}
                        placement="top"
                        collapsed={false}
                    />
                </aside>
            </MemoryRouter>,
        );

        const rail = screen.getByTestId("rail");
        const trigger = screen.getByRole("button", { name: "workspace.userMenu" });
        rail.getBoundingClientRect = () => ({
            left: 0,
            right: 260,
            top: 0,
            bottom: 800,
            width: 260,
            height: 800,
        });
        trigger.getBoundingClientRect = () => ({
            left: 12,
            right: 248,
            top: 740,
            bottom: 784,
            width: 236,
            height: 44,
        });

        fireEvent.click(trigger);
        const menu = screen.getByRole("menu", { name: "workspace.userMenu" });
        expect(menu.style.left).toBe("12px");
        expect(menu.style.width).toBe("236px");
    });
});
