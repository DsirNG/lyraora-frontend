import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AdminLoginPage from "./AdminLoginPage";
import AuthSessionContext from "../context/authSessionContextValue";
import { authService } from "../services/authService";
import { tokenStorage } from "@api";

const api = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn(), error: vi.fn() }));
vi.hoisted(() => vi.stubEnv("MODE", "admin"));
vi.mock("@shared/hooks/useToast", () => ({ useToast: () => ({ error: api.error }) }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key) => key }) }));
vi.mock("@api", async () => ({
    ...api, put: vi.fn(), isRequestCancelled: () => false,
    ...(await import("../../../api/auth/tokenStorage.js")),
}));

function mount(sessionStatus = "anonymous", from = "/admin/users") {
    render(
        <AuthSessionContext.Provider value={{ sessionStatus, userInfo: { role: "ADMIN" } }}>
            <MemoryRouter initialEntries={[{ pathname: "/login", state: { from: { pathname: from } } }]}>
                <Routes>
                    <Route path="/login" element={<AdminLoginPage />} />
                    <Route path="/admin" element={<div>home</div>} />
                    <Route path="/admin/users" element={<div>members</div>} />
                </Routes>
            </MemoryRouter>
        </AuthSessionContext.Provider>,
    );
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => localStorage.clear());

describe("management login", () => {
    it("only sends one password request and releases the form on failure", async () => {
        mount();
        api.post.mockRejectedValueOnce(new Error("denied"));
        fireEvent.change(screen.getByLabelText("auth.login.accountLabel"), { target: { value: " operator " } });
        fireEvent.change(screen.getByLabelText("auth.login.passwordLabel"), { target: { value: "fixture" } });
        const button = screen.getByRole("button", { name: "auth.login.login" });
        fireEvent.submit(button.form);
        fireEvent.submit(button.form);
        await waitFor(() => expect(button).toBeEnabled());
        expect(api.post).toHaveBeenCalledTimes(1);
        expect(api.post).toHaveBeenCalledWith("/api/admin/auth/login",
            { type: "password", account: "operator", password: "fixture" }, expect.objectContaining({ withToken: false }));
        expect(api.error).toHaveBeenCalledWith("denied");
    });

    it("only restores a verified management route", () => {
        mount("authenticated");
        expect(screen.getByText("members")).toBeInTheDocument();
    });

    it("falls back to the management home for a non-admin return path", () => {
        mount("authenticated", "/app");
        expect(screen.getByText("home")).toBeInTheDocument();
    });

    it("uses admin me and logout endpoints without touching the user's session", async () => {
        localStorage.setItem("access_token", "web");
        localStorage.setItem("user_info", "web-info");
        api.post.mockResolvedValueOnce({ accessToken: "management", refreshToken: "refresh", userInfo: { role: "ADMIN" } });
        await authService.login({ type: "password" });
        expect(tokenStorage.getToken()).toBe("management");
        await authService.checkCurrentSession();
        expect(api.get).toHaveBeenCalledWith("/api/admin/auth/me", undefined, expect.any(Object));
        await authService.logout();
        expect(api.post).toHaveBeenLastCalledWith("/api/admin/auth/logout", { refreshToken: "refresh" },
            expect.objectContaining({ _skipAuthRecovery: false }));
        expect(tokenStorage.getToken()).toBeNull();
        expect(localStorage.getItem("access_token")).toBe("web");
        expect(localStorage.getItem("user_info")).toBe("web-info");
    });
});
