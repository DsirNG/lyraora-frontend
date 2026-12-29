import AdminLoginPage from "./AdminLoginPage";
import AuthSessionContext from "../context/authSessionContextValue";
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import LoginPage from "./LoginPage";

const toastMock = vi.hoisted(() => ({
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
}));

vi.mock("@api", () => ({ isRequestCancelled: () => false }));

vi.mock("@shared/hooks/useToast", () => ({
    useToast: () => toastMock,
}));

vi.mock("../services/authService", () => ({
    authService: {
        smsConfig: vi.fn().mockResolvedValue({ enabled: false }),
        smsSend: vi.fn(),
        smsLogin: vi.fn(),
        phoneBind: vi.fn(),
        phoneConfirmLink: vi.fn(),
        login: vi.fn(),
        sendCode: vi.fn(),
        resetPassword: vi.fn(),
        qrCreate: vi.fn().mockResolvedValue({
            ticket: "t-1",
            qrCode: "data:image/png;base64,abc",
        }),
        qrStatus: vi.fn().mockResolvedValue({ status: "WAITING" }),
        qrExchange: vi.fn(),
    },
}));

const renderLogin = () =>
    render(
        <MemoryRouter initialEntries={["/login"]}>
            <LoginPage />
        </MemoryRouter>,
    );

beforeEach(() => {
    vi.clearAllMocks();
});

describe("LoginPage dual-column layout", () => {
    it("renders WeChat QR with scan-implies-consent notice on the left and zero-tab bottom method switchers on the right", async () => {
        renderLogin();

        expect(
            await screen.findByAltText("auth.login.qrAlt"),
        ).toBeInTheDocument();
        expect(
            screen.getByText("auth.login.wechatQrTitle"),
        ).toBeInTheDocument();
        expect(
            screen.getByText(/auth\.login\.qrConsentPrefix/),
        ).toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "auth.login.google" }),
        ).not.toBeInTheDocument();
        expect(screen.queryByRole("tab")).not.toBeInTheDocument();

        expect(screen.getByLabelText("auth.sms.phone")).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "auth.login.tabEmail" }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "auth.login.tabPassword" }),
        ).toBeInTheDocument();
    });

    it("switches to Email Code via bottom trigger, enforces consent, and supports 6-cell OTP paste", async () => {
        const { authService } = await import("../services/authService");
        renderLogin();

        fireEvent.click(
            screen.getByRole("button", { name: "auth.login.tabEmail" }),
        );
        const emailInput = await screen.findByLabelText(
            "auth.login.emailLabel",
        );
        const cells = screen.getAllByRole("textbox", {
            name: /auth\.login\.codeLabel/i,
        });
        expect(cells).toHaveLength(6);

        fireEvent.change(emailInput, {
            target: { value: "alice@example.com" },
        });
        fireEvent.click(
            screen.getByRole("button", { name: "auth.login.sendCode" }),
        );
        expect(toastMock.warning).toHaveBeenCalledWith(
            "auth.sms.consentRequired",
        );
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(authService.sendCode).not.toHaveBeenCalled();

        fireEvent.paste(cells[0], {
            clipboardData: { getData: () => "654321" },
        });
        expect(cells.map((el) => el.value).join("")).toBe("654321");
    });

    it("switches to Password via bottom trigger and returns via Escape from password reset", async () => {
        renderLogin();

        fireEvent.click(
            screen.getByRole("button", { name: "auth.login.tabPassword" }),
        );
        fireEvent.click(
            await screen.findByRole("button", {
                name: "auth.login.forgotPassword",
            }),
        );
        expect(
            await screen.findByText("auth.login.resetPasswordTitle"),
        ).toBeInTheDocument();

        fireEvent.keyDown(window, { key: "Escape" });
        expect(
            await screen.findByText("auth.login.welcomeBack"),
        ).toBeInTheDocument();
    });

    it("enforces consent on password login, transitions to mandatory phone binding, and confirms account linking", async () => {
        const { authService } = await import("../services/authService");
        authService.smsConfig.mockResolvedValueOnce({
            enabled: true,
            termsUrl: "https://example.test/terms",
            privacyUrl: "https://example.test/privacy",
        });
        authService.login.mockResolvedValueOnce({
            accessToken: null,
            pendingPhoneBind: true,
            pendingBindToken: "a".repeat(64),
            bindSource: "email",
        });
        authService.smsSend.mockResolvedValueOnce({
            challenge: "challenge-1",
            retryAfter: 60,
        });
        authService.phoneBind.mockResolvedValueOnce({
            accessToken: null,
            needsConfirmLink: true,
            confirmLinkToken: "b".repeat(64),
            linkTarget: { nickname: "DinQor8888", phoneMasked: "138****8888" },
        });
        authService.phoneConfirmLink.mockResolvedValueOnce({
            accessToken: "linked-token",
            userInfo: { username: "u100" },
        });

        renderLogin();
        fireEvent.click(
            screen.getByRole("button", { name: "auth.login.tabPassword" }),
        );
        fireEvent.change(
            await screen.findByLabelText("auth.login.accountLabel"),
            {
                target: { value: "alice@example.com" },
            },
        );
        fireEvent.change(screen.getByLabelText("auth.login.passwordLabel"), {
            target: { value: "secret123" },
        });

        // Must check agreement before submitting password login.
        fireEvent.click(screen.getByRole("button", { name: "auth.login.login" }));
        expect(toastMock.warning).toHaveBeenCalledWith(
            "auth.sms.consentRequired",
        );
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(authService.login).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole("checkbox"));
        fireEvent.click(screen.getByRole("button", { name: "auth.login.login" }));

        expect(
            await screen.findByText("auth.phoneBind.title"),
        ).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("auth.sms.phone"), {
            target: { value: "13800138888" },
        });
        fireEvent.click(screen.getByRole("checkbox"));
        fireEvent.click(
            screen.getByRole("button", { name: "auth.login.sendCode" }),
        );

        const cells = await screen.findAllByRole("textbox", {
            name: /auth\.login\.codeLabel/i,
        });
        fireEvent.paste(cells[0], {
            clipboardData: { getData: () => "123456" },
        });
        fireEvent.click(
            screen.getByRole("button", { name: "auth.phoneBind.submit" }),
        );

        expect(
            await screen.findByText("auth.phoneBind.confirmTitle"),
        ).toBeInTheDocument();
        fireEvent.click(
            screen.getByRole("button", {
                name: "auth.phoneBind.confirmSubmit",
            }),
        );
        expect(authService.phoneConfirmLink).toHaveBeenCalledWith(
            { confirmLinkToken: "b".repeat(64) },
            expect.any(Object),
        );
    });

    it("refreshes the WeChat QR code directly when clicking the frosted expired/error overlay", async () => {
        const { authService } = await import("../services/authService");
        authService.qrCreate
            .mockRejectedValueOnce(new Error("offline"))
            .mockResolvedValueOnce({
                ticket: "t-recovered",
                qrCode: "data:image/png;base64,recovered",
            });

        renderLogin();
        const refreshTrigger = await screen.findByRole("button", {
            name: /auth\.login\.qrUnavailable.*auth\.login\.qrRefresh/i,
        });
        fireEvent.click(refreshTrigger);

        expect(
            await screen.findByAltText("auth.login.qrAlt"),
        ).toHaveAttribute("src", "data:image/png;base64,recovered");
    });

    it("skips creating a WeChat QR session on mobile viewports and starts it when resized to desktop", async () => {
        const { authService } = await import("../services/authService");
        const listeners = new Set();
        const mediaQuery = {
            matches: false,
            addEventListener: (_event, cb) => listeners.add(cb),
            removeEventListener: (_event, cb) => listeners.delete(cb),
        };
        const originalMatchMedia = window.matchMedia;
        window.matchMedia = vi.fn().mockReturnValue(mediaQuery);
        try {
            renderLogin();
            expect(authService.qrCreate).not.toHaveBeenCalled();

            mediaQuery.matches = true;
            listeners.forEach((cb) => cb({ matches: true }));

            expect(
                await screen.findByAltText("auth.login.qrAlt"),
            ).toBeInTheDocument();
            expect(authService.qrCreate).toHaveBeenCalledTimes(1);
        } finally {
            window.matchMedia = originalMatchMedia;
        }
    });
});

function Landing() {
    const { pathname, search, hash } = useLocation();
    return <div>{pathname}{search}{hash}</div>;
}

function mountAdmin(pathname, sessionStatus = "authenticated") {
    const from = { pathname, search: "?page=2", hash: "#row" };
    render(
        <AuthSessionContext.Provider value={{ sessionStatus, userInfo: { role: "ADMIN" } }}>
            <MemoryRouter initialEntries={[{ pathname: "/login", state: { from } }]}>
                <Routes>
                    <Route path="/login" element={<AdminLoginPage />} />
                    <Route path="*" element={<Landing />} />
                </Routes>
            </MemoryRouter>
        </AuthSessionContext.Provider>,
    );
}

describe("management sign-in", () => {
    it("restores the admin page including filters and anchor", () => {
        mountAdmin("/admin/users");
        expect(screen.getByText("/admin/users?page=2#row")).toBeInTheDocument();
    });
    it.each(["/app", "/administrator", "/admin/../app", undefined])("uses the admin home for %s", path => {
        mountAdmin(path);
        expect(screen.getByText("/admin")).toBeInTheDocument();
    });
    it("keeps alternative methods, prevents repeat submits and allows retry", async () => {
        const { authService } = await import("../services/authService");
        mountAdmin("/admin/logs", "anonymous");
        expect(await screen.findByText("auth.login.adminTitle")).toBeInTheDocument();
        expect(screen.getByText("auth.login.tabPhone")).toBeInTheDocument();
        expect(screen.getByText("auth.login.tabEmail")).toBeInTheDocument();
        expect(screen.queryByText("auth.login.forgotPassword")).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole("checkbox"));
        const button = screen.getByRole("button", { name: "auth.login.login" });
        authService.login.mockRejectedValueOnce(new Error("denied")).mockResolvedValueOnce({});
        fireEvent.submit(button.form);
        fireEvent.submit(button.form);
        await waitFor(() => expect(button).toBeEnabled());
        expect(authService.login).toHaveBeenCalledTimes(1);
        expect(toastMock.error).toHaveBeenCalledWith("denied");
        fireEvent.submit(button.form);
        expect(await screen.findByText("/admin/logs?page=2#row")).toBeInTheDocument();
    });
});
