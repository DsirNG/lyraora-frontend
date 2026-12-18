import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "@locales/index";
import WorkspaceAuthenticatorPage from "./WorkspaceAuthenticatorPage";
import { authenticatorService } from "../services/authenticatorService";

const toastMock = {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
};

vi.mock("@shared/hooks/useToast", () => ({
    useToast: () => toastMock,
}));

vi.mock("../services/authenticatorService", () => ({
    authenticatorService: {
        list: vi.fn(),
        create: vi.fn(),
        importBatch: vi.fn(),
        update: vi.fn(),
        remove: vi.fn(),
        exportSecret: vi.fn(),
    },
}));

describe("WorkspaceAuthenticatorPage", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        Object.defineProperty(navigator, "clipboard", {
            configurable: true,
            value: {
                writeText: vi.fn().mockResolvedValue(undefined),
            },
        });
    });

    it("loads user TOTP tokens, copies 6-digit code on click, and creates a manual token", async () => {
        const now = Date.now();
        authenticatorService.list.mockResolvedValue({
            serverTimeMs: now,
            items: [
                {
                    id: "0123456789abcdef0123456789abcdef",
                    issuer: "GitHub",
                    accountName: "dev@lyraora.com",
                    code: "482910",
                    nextCode: "910284",
                    secretHint: "JBS••••PXP",
                    algorithm: "SHA1",
                    digits: 6,
                    period: 30,
                    validFromMs: now - 5_000,
                    expiresAtMs: now + 25_000,
                    sortOrder: 0,
                    isPinned: true,
                    createdAt: now,
                    updatedAt: now,
                },
            ],
        });
        authenticatorService.create.mockResolvedValue({
            serverTimeMs: now,
            item: {
                id: "fedcba9876543210fedcba9876543210",
                issuer: "Google",
                accountName: "user@gmail.com",
                code: "123456",
                nextCode: "654321",
                secretHint: "GEZ••••OJQ",
                algorithm: "SHA1",
                digits: 6,
                period: 30,
                validFromMs: now - 5_000,
                expiresAtMs: now + 25_000,
                sortOrder: 0,
                isPinned: false,
                createdAt: now,
                updatedAt: now,
            },
        });

        render(<WorkspaceAuthenticatorPage />);

        expect(await screen.findByText("GitHub")).toBeInTheDocument();
        expect(screen.getByText("482 910")).toBeInTheDocument();

        fireEvent.click(screen.getByText("482 910"));
        await waitFor(() => {
            expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
                "482910",
            );
        });

        const openAddBtn = screen
            .getAllByRole("button")
            .find((btn) =>
                /添加令牌|Add Token/i.test(btn.textContent || ""),
            );
        fireEvent.click(openAddBtn);

        const manualTab = screen
            .getAllByRole("tab")
            .find((tab) =>
                /手动输入密钥|Setup Key/i.test(tab.textContent || ""),
            );
        fireEvent.click(manualTab);

        fireEvent.change(
            screen.getByLabelText(/服务商名称|Service \/ Issuer/i),
            { target: { value: "Google" } },
        );
        fireEvent.change(
            screen.getByLabelText(/账号标识|Account \/ Label/i),
            { target: { value: "user@gmail.com" } },
        );
        fireEvent.change(screen.getByLabelText(/Base32/i), {
            target: { value: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ" },
        });

        const saveBtn = screen
            .getAllByRole("button")
            .find((btn) => /保存令牌|Save Token/i.test(btn.textContent || ""));
        fireEvent.click(saveBtn);

        await waitFor(() => {
            expect(authenticatorService.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    issuer: "Google",
                    accountName: "user@gmail.com",
                    secret: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
                }),
            );
        });
    });
});
