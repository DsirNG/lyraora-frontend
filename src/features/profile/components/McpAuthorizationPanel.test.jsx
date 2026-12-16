import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createInstance } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/locales/en";
import zh from "@/locales/zh";
import { mcpOAuthService } from "../services/mcpOAuthService";
import McpAuthorizationPanel from "./McpAuthorizationPanel";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@shared/hooks/useToast", () => ({ useToast: () => toast }));
vi.mock("@config/env", () => ({
    ENV_CONFIG: {
        BASE_URL: "https://app.dsircity.top",
        CANONICAL_API_URL: "https://api.xiaodongding.dpdns.org",
    },
}));

describe("McpAuthorizationPanel", () => {
    let writeText;

    beforeEach(() => {
        vi.clearAllMocks();
        writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, "clipboard", {
            value: { writeText },
            configurable: true,
        });
        vi.spyOn(mcpOAuthService, "listClients").mockResolvedValue([]);
    });

    afterEach(() => {
        cleanup();
        vi.restoreAllMocks();
    });

    async function mount(lng = "zh") {
        const i18n = createInstance();
        await i18n.use(initReactI18next).init({
            lng,
            resources: { en: { translation: en }, zh: { translation: zh } },
            interpolation: { escapeValue: false },
        });
        return render(
            <I18nextProvider i18n={i18n}>
                <McpAuthorizationPanel />
            </I18nextProvider>,
        );
    }

    it("copies a ready-to-paste Agent prompt and MCP config JSON using the canonical endpoint", async () => {
        await mount("zh");
        fireEvent.click(screen.getByRole("button", { name: zh.profile.mcp.copyAgentPrompt }));
        await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
        expect(writeText.mock.calls[0][0]).toContain("https://api.xiaodongding.dpdns.org/mcp");
        expect(writeText.mock.calls[0][0]).toContain("OAuth 2.1");
        expect(toast.success).toHaveBeenCalledWith(zh.profile.mcp.agentPromptCopied);

        fireEvent.click(screen.getByRole("button", { name: zh.profile.mcp.copyConfigJson }));
        await waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
        expect(JSON.parse(writeText.mock.calls[1][0])).toEqual({
            mcpServers: { dinqorai: { url: "https://api.xiaodongding.dpdns.org/mcp" } },
        });
        expect(toast.success).toHaveBeenCalledWith(zh.profile.mcp.configJsonCopied);
    });

    it("requires explicit confirmation before revoking an authorized MCP client", async () => {
        vi.spyOn(mcpOAuthService, "listClients").mockResolvedValue([
            {
                clientId: "client-muse",
                clientName: "Muse",
                scopes: ["blog:read", "blog:write", "csdn:publish", "juejin:publish", "workspace:read"],
            },
        ]);
        const revokeSpy = vi.spyOn(mcpOAuthService, "revokeClient").mockResolvedValue(undefined);

        await mount("zh");
        expect(await screen.findByText("Muse")).toBeInTheDocument();

        // Clicking Revoke opens the confirmation modal and must NOT revoke immediately.
        fireEvent.click(screen.getByRole("button", { name: zh.profile.mcp.revokeClient }));
        expect(revokeSpy).not.toHaveBeenCalled();
        expect(await screen.findByText(zh.profile.mcp.revokeConfirmTitle)).toBeInTheDocument();

        // Confirming performs the revocation and removes the client from the list.
        fireEvent.click(screen.getByRole("button", { name: zh.profile.mcp.revokeConfirmAction }));
        await waitFor(() => expect(revokeSpy).toHaveBeenCalledWith("client-muse"));
        await waitFor(() => expect(screen.queryByText("Muse")).toBeNull());
        expect(toast.success).toHaveBeenCalledWith(zh.profile.mcp.clientRevoked);
    });
});
