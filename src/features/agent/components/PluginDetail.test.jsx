import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const TEXTS = {
    "workspace.pluginsPage.catalog.items.dinqor.name": "Lyraora",
    "workspace.pluginsPage.catalog.items.dinqor.example1": "Write a draft",
    "workspace.pluginsPage.catalog.capabilities.blog_read": "Read articles",
    "workspace.pluginsPage.catalog.capabilities.publish_csdn": "Publish CSDN",
    "workspace.pluginsPage.catalog.capabilities.gmail_read.label": "Read Gmail",
    "workspace.pluginsPage.catalog.capabilities.gmail_read.description":
        "Read-only mail access",
    "workspace.pluginsPage.catalog.items.gmail.name": "Gmail",
};

vi.mock("react-i18next", () => {
    const t = (key, opts) =>
        TEXTS[key] ??
        (opts && typeof opts === "object" && "defaultValue" in opts
            ? opts.defaultValue
            : key);
    return {
        useTranslation: () => ({ t }),
        initReactI18next: { type: "3rdParty", init: () => {} },
    };
});

const service = vi.hoisted(() => ({
    installPlugin: vi.fn(),
    updatePlugin: vi.fn(),
    uninstallPlugin: vi.fn(),
}));
const toastMock = vi.hoisted(() => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
}));

vi.mock("../services/agentPluginService", () => ({
    agentPluginService: service,
}));
vi.mock("@shared/hooks/useToast", () => ({
    useToast: () => toastMock,
}));

import PluginDetail from "./PluginDetail";

const plugin = (over = {}) => ({
    key: "dinqor",
    category: "creation",
    kind: "PLATFORM",
    status: "AVAILABLE",
    version: "1.0.0",
    capabilities: [
        { key: "blog_read", access: "READ" },
        { key: "publish_csdn", access: "WRITE" },
    ],
    installed: false,
    grantedCapabilities: [],
    installedAt: null,
    ...over,
});

const ROOT = "workspace.pluginsPage.catalog";

describe("PluginDetail", () => {
    beforeEach(() => {
        Object.values(service).forEach((fn) => fn.mockReset());
        Object.values(toastMock).forEach((fn) => fn.mockReset());
    });

    it("installs with the selected capabilities (READ pre-ticked)", async () => {
        const saved = plugin({
            installed: true,
            grantedCapabilities: ["blog_read", "publish_csdn"],
        });
        service.installPlugin.mockResolvedValue(saved);
        const onChanged = vi.fn();
        render(<PluginDetail plugin={plugin()} onChanged={onChanged} />);

        fireEvent.click(screen.getByText(`${ROOT}.install`));
        const readBox = await screen.findByRole("checkbox", {
            name: /Read articles/,
        });
        const writeBox = screen.getByRole("checkbox", {
            name: /Publish CSDN/,
        });
        expect(readBox).toBeChecked();
        expect(writeBox).not.toBeChecked();
        expect(screen.getByText(`${ROOT}.riskNotice`)).toBeInTheDocument();

        fireEvent.click(writeBox);
        fireEvent.click(screen.getAllByText(`${ROOT}.install`).at(-1));

        await waitFor(() =>
            expect(service.installPlugin).toHaveBeenCalledWith("dinqor", [
                "blog_read",
                "publish_csdn",
            ]),
        );
        await waitFor(() =>
            expect(onChanged).toHaveBeenCalledWith("dinqor", saved),
        );
    });

    it("blocks submitting with no capability selected", async () => {
        render(<PluginDetail plugin={plugin()} onChanged={() => {}} />);

        fireEvent.click(screen.getByText(`${ROOT}.install`));
        fireEvent.click(
            await screen.findByRole("checkbox", { name: /Read articles/ }),
        );

        expect(
            screen.getByText(`${ROOT}.selectAtLeastOne`),
        ).toBeInTheDocument();
        expect(
            screen.getAllByText(`${ROOT}.install`).at(-1).closest("button"),
        ).toBeDisabled();
        expect(service.installPlugin).not.toHaveBeenCalled();
    });

    it("has no install button for COMING_SOON plugins", () => {
        render(
            <PluginDetail
                plugin={plugin({ status: "COMING_SOON", capabilities: [] })}
            />,
        );

        expect(screen.getByText(`${ROOT}.comingSoon`)).toBeInTheDocument();
        expect(screen.queryByText(`${ROOT}.install`)).not.toBeInTheDocument();
    });

    it("saves edited capabilities through updatePlugin", async () => {
        const installed = plugin({
            installed: true,
            grantedCapabilities: ["blog_read", "publish_csdn"],
        });
        service.updatePlugin.mockResolvedValue({
            ...installed,
            grantedCapabilities: ["publish_csdn"],
        });
        render(<PluginDetail plugin={installed} onChanged={() => {}} />);

        fireEvent.click(screen.getByText(`${ROOT}.settings`));
        fireEvent.click(
            await screen.findByRole("checkbox", { name: /Read articles/ }),
        );
        fireEvent.click(screen.getByText("common.save"));

        await waitFor(() =>
            expect(service.updatePlugin).toHaveBeenCalledWith("dinqor", [
                "publish_csdn",
            ]),
        );
    });

    it("tries the first example prompt", () => {
        const onTry = vi.fn();
        render(
            <PluginDetail
                plugin={plugin({
                    installed: true,
                    grantedCapabilities: ["blog_read"],
                })}
                onTry={onTry}
            />,
        );

        fireEvent.click(screen.getByText(`${ROOT}.tryNow`));

        expect(onTry).toHaveBeenCalledWith("Write a draft");
    });

    it("uninstalls after confirmation", async () => {
        service.uninstallPlugin.mockResolvedValue(null);
        const onChanged = vi.fn();
        render(
            <PluginDetail
                plugin={plugin({
                    installed: true,
                    grantedCapabilities: ["blog_read"],
                })}
                onChanged={onChanged}
            />,
        );

        fireEvent.click(screen.getByLabelText(`${ROOT}.uninstall`));
        const confirmButtons = await screen.findAllByText(`${ROOT}.uninstall`);
        fireEvent.click(confirmButtons.at(-1));

        await waitFor(() =>
            expect(service.uninstallPlugin).toHaveBeenCalledWith("dinqor"),
        );
        await waitFor(() =>
            expect(onChanged).toHaveBeenCalledWith("dinqor", {
                installed: false,
                grantedCapabilities: [],
                installedAt: null,
                connectedAccount: null,
            }),
        );
    });

    it("shows a toast error when installing fails", async () => {
        service.installPlugin.mockRejectedValue(new Error("boom"));
        render(<PluginDetail plugin={plugin()} onChanged={() => {}} />);

        fireEvent.click(screen.getByText(`${ROOT}.install`));
        await screen.findByRole("checkbox", { name: /Read articles/ });
        fireEvent.click(screen.getAllByText(`${ROOT}.install`).at(-1));

        await waitFor(() =>
            expect(toastMock.error).toHaveBeenCalledWith("boom"),
        );
    });

    describe("OAuth plugins", () => {
        const oauthPlugin = (over = {}) =>
            plugin({
                key: "gmail",
                kind: "OAUTH",
                capabilities: [{ key: "gmail_read", access: "READ" }],
                ...over,
            });
        let assign;
        let open;
        let authTab;

        beforeEach(() => {
            assign = vi.fn();
            authTab = {
                closed: false,
                opener: window,
                location: { replace: vi.fn() },
                close: vi.fn(),
            };
            open = vi.fn(() => authTab);
            vi.stubGlobal("location", { ...window.location, assign });
            vi.stubGlobal("open", open);
        });
        afterEach(() => vi.unstubAllGlobals());

        it("opens authorizationUrl in a new tab on install without marking installed", async () => {
            service.installPlugin.mockResolvedValue({
                ...oauthPlugin(),
                authorizationUrl: "https://accounts.google.com/auth",
            });
            const onChanged = vi.fn();
            render(
                <PluginDetail plugin={oauthPlugin()} onChanged={onChanged} />,
            );

            fireEvent.click(screen.getByText(`${ROOT}.install`));
            expect(
                await screen.findByText(`${ROOT}.oauthRedirectHint`),
            ).toBeInTheDocument();
            expect(
                screen.queryByText(`${ROOT}.riskNotice`),
            ).not.toBeInTheDocument();
            fireEvent.click(screen.getAllByText(`${ROOT}.install`).at(-1));

            await waitFor(() =>
                expect(authTab.location.replace).toHaveBeenCalledWith(
                    "https://accounts.google.com/auth",
                ),
            );
            expect(open).toHaveBeenCalledWith("", "_blank");
            expect(authTab.opener).toBeNull();
            expect(assign).not.toHaveBeenCalled();
            expect(onChanged).not.toHaveBeenCalled();
        });

        it("falls back to current-tab redirect when popup is blocked", async () => {
            open.mockReturnValue(null);
            service.installPlugin.mockResolvedValue({
                ...oauthPlugin(),
                authorizationUrl: "https://accounts.google.com/auth",
            });
            render(
                <PluginDetail plugin={oauthPlugin()} onChanged={() => {}} />,
            );

            fireEvent.click(screen.getByText(`${ROOT}.install`));
            await screen.findByRole("checkbox", { name: /Read Gmail/ });
            fireEvent.click(screen.getAllByText(`${ROOT}.install`).at(-1));

            await waitFor(() =>
                expect(assign).toHaveBeenCalledWith(
                    "https://accounts.google.com/auth",
                ),
            );
        });

        it("opens a new tab on settings change when reauthorization is needed", async () => {
            service.updatePlugin.mockResolvedValue({
                ...oauthPlugin(),
                authorizationUrl: "https://accounts.google.com/reauth",
            });
            const onChanged = vi.fn();
            render(
                <PluginDetail
                    plugin={oauthPlugin({
                        installed: true,
                        grantedCapabilities: ["gmail_read"],
                    })}
                    onChanged={onChanged}
                />,
            );

            fireEvent.click(screen.getByText(`${ROOT}.settings`));
            await screen.findByRole("checkbox", { name: /Read Gmail/ });
            fireEvent.click(screen.getByText("common.save"));

            await waitFor(() =>
                expect(authTab.location.replace).toHaveBeenCalledWith(
                    "https://accounts.google.com/reauth",
                ),
            );
            expect(assign).not.toHaveBeenCalled();
            expect(onChanged).not.toHaveBeenCalled();
        });

        it("closes the blank auth tab when settings update needs no reauthorization", async () => {
            const updated = oauthPlugin({
                installed: true,
                grantedCapabilities: ["gmail_read"],
            });
            service.updatePlugin.mockResolvedValue(updated);
            const onChanged = vi.fn();
            render(
                <PluginDetail plugin={updated} onChanged={onChanged} />,
            );

            fireEvent.click(screen.getByText(`${ROOT}.settings`));
            await screen.findByRole("checkbox", { name: /Read Gmail/ });
            fireEvent.click(screen.getByText("common.save"));

            await waitFor(() =>
                expect(onChanged).toHaveBeenCalledWith("gmail", updated),
            );
            expect(authTab.close).toHaveBeenCalledTimes(1);
        });

        it("shows the connected account and the OAuth uninstall text", async () => {
            render(
                <PluginDetail
                    plugin={oauthPlugin({
                        installed: true,
                        grantedCapabilities: ["gmail_read"],
                        connectedAccount: "me@gmail.com",
                    })}
                />,
            );

            expect(
                screen.getByText(`${ROOT}.connectedAccount`),
            ).toBeInTheDocument();
            expect(
                screen.getAllByText("Read-only mail access").length,
            ).toBeGreaterThan(0);

            fireEvent.click(screen.getByLabelText(`${ROOT}.uninstall`));
            expect(
                await screen.findByText(`${ROOT}.uninstallConfirmOauth`),
            ).toBeInTheDocument();
        });
    });
});
