import { delete as deleteRequest, get, post } from "@api";

const oauthRequest = (requestId) =>
    `/api/mcp/oauth/authorize/requests/${encodeURIComponent(requestId)}`;

/** MCP OAuth authorization: consent happens on the standalone /oauth/authorize page. */
export const mcpOAuthService = {
    getAuthorizationRequest: (requestId) =>
        get(oauthRequest(requestId), undefined, {
            _silent: true,
            dedupe: false,
        }),
    // The shared HTTP client always labels bodies application/json, so send JSON (never URLSearchParams).
    approveAuthorization: (requestId, scopes) =>
        post(
            `${oauthRequest(requestId)}/approve`,
            scopes?.length ? { scopes } : {},
        ),
    denyAuthorization: (requestId) =>
        post(`${oauthRequest(requestId)}/deny`, {}),
    listClients: () =>
        get("/api/mcp/oauth/clients", undefined, {
            _silent: true,
            dedupe: false,
        }),
    revokeClient: (clientId) =>
        deleteRequest(`/api/mcp/oauth/clients/${encodeURIComponent(clientId)}`),
};
