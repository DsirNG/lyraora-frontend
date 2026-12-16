import { afterEach, describe, expect, it, vi } from "vitest";

const apiMock = vi.hoisted(() => ({
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
}));

vi.mock("@api", () => apiMock);

const { mcpOAuthService } = await import("./mcpOAuthService.js");
const { csdnService } =
    await import("@features/platformIntegrations/services/publishingService.js");

afterEach(() => {
    vi.clearAllMocks();
});

describe("csdnService", () => {
    it("tests the saved session through the authenticated backend", () => {
        csdnService.testConnection();
        expect(apiMock.post).toHaveBeenCalledWith("/api/publishing/csdn/connection/test", undefined,
            { _silent: true, dedupe: false });
    });
    it("授权流程端点映射", () => {
        csdnService.startAuthorization();
        expect(apiMock.post).toHaveBeenCalledWith(
            "/api/publishing/csdn/authorization/start",
        );
        csdnService.getAuthorizationStatus();
        expect(apiMock.get).toHaveBeenCalledWith(
            "/api/publishing/csdn/authorization/status",
            undefined,
            { _silent: true, dedupe: false },
        );
        csdnService.cancelAuthorization();
        expect(apiMock.post).toHaveBeenCalledWith(
            "/api/publishing/csdn/authorization/cancel",
            undefined,
            { _silent: true, dedupe: false },
        );
        csdnService.disconnect();
        expect(apiMock["delete"]).toHaveBeenCalledWith(
            "/api/publishing/csdn/authorization",
        );
    });
});

describe("mcpOAuthService", () => {
    it("授权请求查询/审批/拒绝端点映射", () => {
        mcpOAuthService.getAuthorizationRequest("abc/1");
        expect(apiMock.get).toHaveBeenCalledWith(
            "/api/mcp/oauth/authorize/requests/abc%2F1",
            undefined,
            { _silent: true, dedupe: false },
        );
        // The shared HTTP client labels every body application/json, so bodies must be JSON objects.
        mcpOAuthService.approveAuthorization("req-1");
        expect(apiMock.post).toHaveBeenCalledWith(
            "/api/mcp/oauth/authorize/requests/req-1/approve",
            {},
        );
        mcpOAuthService.approveAuthorization("req-1", [
            "blog:read",
            "blog:write",
        ]);
        expect(apiMock.post).toHaveBeenCalledWith(
            "/api/mcp/oauth/authorize/requests/req-1/approve",
            { scopes: ["blog:read", "blog:write"] },
        );
        mcpOAuthService.denyAuthorization("req-1");
        expect(apiMock.post).toHaveBeenCalledWith(
            "/api/mcp/oauth/authorize/requests/req-1/deny",
            {},
        );
    });

    it("客户端列表与吊销端点映射（requestId 编码）", () => {
        mcpOAuthService.listClients();
        expect(apiMock.get).toHaveBeenCalledWith(
            "/api/mcp/oauth/clients",
            undefined,
            { _silent: true, dedupe: false },
        );
        mcpOAuthService.revokeClient("client/1");
        expect(apiMock["delete"]).toHaveBeenCalledWith(
            "/api/mcp/oauth/clients/client%2F1",
        );
    });
});
