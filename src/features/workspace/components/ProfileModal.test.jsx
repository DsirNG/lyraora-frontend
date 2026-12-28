import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ProfileModal from "./ProfileModal";

vi.mock("@features/auth", () => ({
    useAuthSession: () => ({
        userInfo: {
            id: 7,
            nickname: "Xiaodong",
            email: "xd@lyraora.com",
            tier: "PRO",
        },
    }),
}));

vi.mock("@features/profile", () => ({
    AccountInfoPanel: () => <div>AccountPanelStub</div>,
    TaskEmailPanel: () => <div>TaskMailStub</div>,
    McpAuthorizationPanel: () => <div>McpPanelStub</div>,
    PasswordSettingsPanel: () => <div>SecurityPanelStub</div>,
    LanguagePreferencesPanel: () => <div>PreferencesPanelStub</div>,
}));

vi.mock("@features/platformIntegrations", () => ({
    PlatformConnectionsPanel: () => <div>PlatformsPanelStub</div>,
}));

vi.mock("@features/authenticator", () => ({
    WorkspaceAuthenticatorPage: () => <div>AuthenticatorPanelStub</div>,
}));

vi.mock("@features/account", () => ({
    MiniSubscriptionPanel: () => <div>SubscriptionPanelStub</div>,
    MiniOrdersPanel: () => <div>OrdersPanelStub</div>,
    formatPoints: (value) => `${value} pts`,
    getPointsOverview: vi.fn().mockResolvedValue({ balance: 3200 }),
}));

describe("ProfileModal spatial personal studio", () => {
    it("renders identity masthead, left vertical navigation, quick theme switcher, and switches tabs via click or arrow keys", async () => {
        const onClose = vi.fn();
        const onThemeModeChange = vi.fn();
        const onAccentColorChange = vi.fn();
        const onNavLayoutChange = vi.fn();

        render(
            <ProfileModal
                open
                onClose={onClose}
                initialTab="account"
                themeMode="dark"
                resolvedTheme="dark"
                onThemeModeChange={onThemeModeChange}
                accentColor="mono"
                onAccentColorChange={onAccentColorChange}
                navLayout="top"
                onNavLayoutChange={onNavLayoutChange}
            />,
        );

        expect(screen.getByText("Xiaodong")).toBeInTheDocument();
        expect(screen.getByText("xd@lyraora.com")).toBeInTheDocument();
        expect(screen.getByText("AccountPanelStub")).toBeInTheDocument();

        const lightThemeBtn = screen.getByRole("button", {
            name: "profile.appearance.light",
        });
        fireEvent.click(lightThemeBtn);
        expect(onThemeModeChange).toHaveBeenCalledWith(
            "light",
            expect.any(Object),
        );

        const pointsButton = await screen.findByRole("button", {
            name: /3200 pts/,
        });
        fireEvent.click(pointsButton);
        expect(
            await screen.findByText("SubscriptionPanelStub"),
        ).toBeInTheDocument();

        const dock = screen.getByRole("tablist");
        expect(dock).toHaveAttribute("aria-orientation", "vertical");
        fireEvent.click(within(dock).getByRole("tab", { name: "profile.nav.notifications" }));
        expect(await screen.findByText("TaskMailStub")).toBeInTheDocument();
        const appearanceTab = within(dock).getByRole("tab", {
            name: "profile.nav.appearance",
        });
        fireEvent.click(appearanceTab);

        const accentButtons = screen.getAllByRole("button", {
            name: "profile.appearance.accents.violet",
        });
        fireEvent.click(accentButtons[0]);
        expect(onAccentColorChange).toHaveBeenCalledWith(
            "violet",
            expect.any(Object),
        );

        const sidebarLayoutBtn = screen.getByRole("button", {
            name: "profile.appearance.layouts.sidebar",
        });
        fireEvent.click(sidebarLayoutBtn);
        expect(onNavLayoutChange).toHaveBeenCalledWith("sidebar");

        fireEvent.keyDown(appearanceTab, { key: "ArrowDown" });
        await waitFor(() =>
            expect(
                screen.getByText("PreferencesPanelStub"),
            ).toBeInTheDocument(),
        );

        fireEvent.click(screen.getByRole("button", { name: /close/i }));
        expect(onClose).toHaveBeenCalledOnce();
    });
});
