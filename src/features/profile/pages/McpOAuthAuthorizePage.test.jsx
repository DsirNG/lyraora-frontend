import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import i18n, { i18nReady } from "@/locales";
import McpOAuthAuthorizePage from "./McpOAuthAuthorizePage";

const service = vi.hoisted(() => ({
    getAuthorizationRequest: vi.fn(),
    approveAuthorization: vi.fn(),
    denyAuthorization: vi.fn(),
}));
const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));

vi.mock("../services/mcpOAuthService", () => ({ mcpOAuthService: service }));
vi.mock("@shared/hooks/useToast", () => ({ useToast: () => toast }));
vi.mock("@features/auth", () => ({
    useAuthSession: () => ({ userInfo: { username: "admin" } }),
}));

const REQUEST = {
    requestId: "req-1",
    clientName: "Claude Code",
    redirectOrigin: "http://127.0.0.1:43123",
    previouslyGranted: [],
    scopes: [
        "blog:read",
        "blog:write",
        "wechat_mp:publish",
        "workspace:read",
    ],
};

const renderPage = (search = "?request=req-1") =>
    render(
        <MemoryRouter initialEntries={[`/oauth/authorize${search}`]}>
            <McpOAuthAuthorizePage />
        </MemoryRouter>,
    );

beforeEach(async () => {
    vi.clearAllMocks();
    await i18nReady;
    await i18n.changeLanguage("zh");
    service.getAuthorizationRequest.mockResolvedValue(REQUEST);
    delete window.location;
    window.location = { assign: vi.fn() };
});

it("explains each scope in plain language instead of bare read/write labels", async () => {
    renderPage();
    expect(await screen.findByText("读取博客文章与草稿")).toBeInTheDocument();
    expect(screen.getByText("创建与修改博客文章")).toBeInTheDocument();
    expect(screen.getByText("发布到公众号")).toBeInTheDocument();
    expect(screen.getByText("查看对话与知识库")).toBeInTheDocument();
    expect(screen.getByText("本站博客")).toBeInTheDocument();
    expect(screen.getByText(/授权后将返回到：http:\/\/127\.0\.0\.1:43123/)).toBeInTheDocument();
    // Publishing scopes are selected by default, so the public-visibility warning must show.
    expect(screen.getByText(/已选中发布类权限/)).toBeInTheDocument();
});

it("approves with exactly the scopes left checked, sent as a JSON array", async () => {
    service.approveAuthorization.mockResolvedValue({
        redirectUrl: "http://127.0.0.1:43123/callback?code=abc",
    });
    renderPage();
    await screen.findByText("读取博客文章与草稿");
    fireEvent.click(screen.getByRole("button", { name: "仅只读" }));
    expect(screen.queryByText(/已选中发布类权限/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "批准授权" }));
    await waitFor(() =>
        expect(service.approveAuthorization).toHaveBeenCalledWith("req-1", [
            "workspace:read",
            "blog:read",
        ]),
    );
    expect(window.location.assign).toHaveBeenCalledWith(
        "http://127.0.0.1:43123/callback?code=abc",
    );
});

it("shows a recoverable message for expired or missing requests", async () => {
    service.getAuthorizationRequest.mockRejectedValue(new Error("expired"));
    renderPage();
    expect(await screen.findByText("授权请求无效或已过期")).toBeInTheDocument();
    expect(service.approveAuthorization).not.toHaveBeenCalled();
});

it("reports the missing parameter without calling the API", async () => {
    renderPage("");
    expect(await screen.findByText(/缺少授权请求参数/)).toBeInTheDocument();
    expect(service.getAuthorizationRequest).not.toHaveBeenCalled();
});
