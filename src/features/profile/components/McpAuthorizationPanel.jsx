import { Check, Copy, Plug, ShieldCheck, Unplug, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ENV_CONFIG } from "@config/env";
import { useToast } from "@shared/hooks/useToast";
import { mcpOAuthService } from "../services/mcpOAuthService";

const KNOWN_SCOPES = new Set([
    "workspace:read",
    "workspace:write",
    "blog:read",
    "blog:write",
    "csdn:status",
    "csdn:publish",
    "juejin:status",
    "juejin:publish",
    "wechat_mp:status",
    "wechat_mp:publish",
    "publish:dual",
]);

const resolveMcpGatewayOrigin = () => {
    const raw = (ENV_CONFIG.CANONICAL_API_URL ?? ENV_CONFIG.BASE_URL)?.trim();
    if (raw && /^https?:\/\//i.test(raw)) {
        try {
            return new URL(raw).origin;
        } catch {
            // Fall back to current origin when VITE_API_BASE_URL is relative.
        }
    }
    return window.location.origin;
};

/** Profile surface for external MCP clients connecting via unified DinQorAI OAuth 2.1. */
const McpAuthorizationPanel = () => {
    const { t } = useTranslation();
    const toast = useToast();
    const [copiedEndpoint, setCopiedEndpoint] = useState(null);
    const [oauthRequest, setOauthRequest] = useState(null);
    const [selectedScopes, setSelectedScopes] = useState([]);
    const [oauthBusy, setOauthBusy] = useState(false);
    const [clients, setClients] = useState([]);
    const [revokingClient, setRevokingClient] = useState(null);
    const baseUrl = resolveMcpGatewayOrigin();
    const endpoints = [
        {
            id: "unified",
            name: t("profile.mcp.unifiedEndpoint"),
            url: `${baseUrl}/mcp`,
        },
    ];

    const scopeDescription = (scope) =>
        KNOWN_SCOPES.has(scope)
            ? t(`profile.mcp.scopeLabels.${scope}`)
            : scope;

    // Preselect scopes granted previously; a fresh client defaults to everything it requested.
    const preselectScopes = (requested, previouslyGranted) => {
        const requestedScopes = Array.isArray(requested) ? [...requested] : [];
        if (!requestedScopes.length) return [];
        const prior = Array.isArray(previouslyGranted) ? previouslyGranted : [];
        const inherited = prior.length
            ? requestedScopes.filter((scope) => prior.includes(scope))
            : [];
        return inherited.length ? inherited : requestedScopes;
    };

    useEffect(() => {
        const requestId = new URLSearchParams(window.location.search).get(
            "mcpOAuthRequest",
        );
        if (!requestId) return undefined;
        let active = true;
        mcpOAuthService
            .getAuthorizationRequest(requestId)
            .then((request) => {
                if (!active) return;
                setOauthRequest({ ...request, requestId });
                setSelectedScopes(
                    preselectScopes(request.scopes, request.previouslyGranted),
                );
            })
            .catch(
                (error) =>
                    active &&
                    toast.error(
                        error?.message || t("profile.mcp.consentLoadFailed"),
                    ),
            );
        return () => {
            active = false;
        };
    }, [t, toast]);

    useEffect(() => {
        let active = true;
        mcpOAuthService
            .listClients()
            .then(
                (items) =>
                    active && setClients(Array.isArray(items) ? items : []),
            )
            .catch(() => {
                /* The profile remains usable when no OAuth table is deployed yet. */
            });
        return () => {
            active = false;
        };
    }, []);

    const toggleScope = (scope) => {
        setSelectedScopes((current) =>
            current.includes(scope)
                ? current.filter((item) => item !== scope)
                : [...current, scope],
        );
    };

    const completeOAuthRequest = async (approve) => {
        if (!oauthRequest || oauthBusy || (approve && !selectedScopes.length))
            return;
        setOauthBusy(true);
        try {
            const result = approve
                ? await mcpOAuthService.approveAuthorization(
                      oauthRequest.requestId,
                      selectedScopes,
                  )
                : await mcpOAuthService.denyAuthorization(
                      oauthRequest.requestId,
                  );
            window.location.assign(result.redirectUrl);
        } catch (error) {
            toast.error(error?.message || t("profile.mcp.consentFailed"));
            setOauthBusy(false);
        }
    };

    const revokeClient = async (clientId) => {
        setRevokingClient(clientId);
        try {
            await mcpOAuthService.revokeClient(clientId);
            setClients((current) =>
                current.filter((client) => client.clientId !== clientId),
            );
            toast.success(t("profile.mcp.clientRevoked"));
        } catch (error) {
            toast.error(error?.message || t("profile.mcp.clientRevokeFailed"));
        } finally {
            setRevokingClient(null);
        }
    };

    const copyEndpoint = async ({ id, url }) => {
        try {
            await navigator.clipboard.writeText(url);
            setCopiedEndpoint(id);
            toast.success(t("profile.mcp.endpointCopied"));
            window.setTimeout(
                () =>
                    setCopiedEndpoint((current) =>
                        current === id ? null : current,
                    ),
                1800,
            );
        } catch {
            toast.error(t("profile.mcp.copyFailed"));
        }
    };

    return (
        <section className="min-w-0 space-y-5">
            <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                    <div className="text-title font-semibold text-ink">
                        {t("profile.mcp.title")}
                    </div>
                    <div className="mt-1.5 max-w-xl text-caption leading-5 text-ink-muted">
                        {t("profile.mcp.description")}
                    </div>
                </div>
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface-muted text-ink-secondary">
                    <Plug className="h-4 w-4" />
                </span>
            </div>

            {oauthRequest && (
                <div className="rounded-card border border-border-strong bg-surface p-5 shadow-subtle">
                    <div className="flex items-start gap-3">
                        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-ink" />
                        <div className="min-w-0 flex-1">
                            <div className="text-body font-semibold text-ink">
                                {t("profile.mcp.consentTitle")}
                            </div>
                            <div className="mt-1 text-caption text-ink-muted">
                                {t("profile.mcp.consentDescription", {
                                    client: oauthRequest.clientName,
                                })}
                            </div>
                            <div className="mt-3 space-y-2">
                                {[...oauthRequest.scopes].map((scope) => (
                                    <label
                                        key={scope}
                                        className="flex cursor-pointer items-center justify-between gap-3 rounded-control border border-border-subtle bg-canvas px-3 py-2 text-caption font-medium text-ink"
                                    >
                                        <span className="flex min-w-0 items-center gap-2">
                                            <input
                                                type="checkbox"
                                                checked={selectedScopes.includes(
                                                    scope,
                                                )}
                                                onChange={() =>
                                                    toggleScope(scope)
                                                }
                                                className="h-4 w-4 shrink-0 rounded border-border accent-ink outline-none"
                                            />
                                            <span className="min-w-0 break-words">
                                                {scopeDescription(scope)}
                                            </span>
                                        </span>
                                        <span className="shrink-0 rounded bg-surface-muted px-1.5 py-0.5 font-mono text-micro text-ink-muted">
                                            {scope}
                                        </span>
                                    </label>
                                ))}
                            </div>
                            <div className="mt-2 text-micro text-ink-muted">
                                {t("profile.mcp.consentScopeHint")}
                            </div>
                            <div className="mt-4 flex flex-wrap gap-2">
                                <button
                                    type="button"
                                    onClick={() => completeOAuthRequest(true)}
                                    disabled={
                                        oauthBusy || !selectedScopes.length
                                    }
                                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ink px-4 text-caption font-medium text-canvas transition-colors hover:bg-ink-secondary disabled:opacity-50"
                                >
                                    <Check className="h-4 w-4" />
                                    {t("profile.mcp.consentApprove")}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => completeOAuthRequest(false)}
                                    disabled={oauthBusy}
                                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-4 text-caption font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-50"
                                >
                                    <X className="h-4 w-4" />
                                    {t("profile.mcp.consentDeny")}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <div className="space-y-3">
                <div className="text-body font-semibold text-ink">
                    {t("profile.mcp.endpointsTitle")}
                </div>
                <div className="text-caption leading-5 text-ink-muted">
                    {t("profile.mcp.unifiedCapabilitiesHint")}
                </div>
                <div className="overflow-hidden rounded-card border border-border-subtle bg-surface/50 divide-y divide-border-subtle">
                    {endpoints.map((endpoint) => {
                        const copied = copiedEndpoint === endpoint.id;
                        return (
                            <div
                                key={endpoint.id}
                                className="flex items-center gap-3 px-4 py-3"
                            >
                                <span className="shrink-0 text-caption font-medium text-ink">
                                    {endpoint.name}
                                </span>
                                <code
                                    className="min-w-0 flex-1 truncate font-mono text-micro text-ink-muted"
                                    title={endpoint.url}
                                >
                                    {endpoint.url}
                                </code>
                                <button
                                    type="button"
                                    onClick={() => copyEndpoint(endpoint)}
                                    className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
                                    aria-label={t("profile.mcp.copyEndpoint")}
                                    title={t("profile.mcp.copyEndpoint")}
                                >
                                    {copied ? (
                                        <Check className="h-4 w-4 text-success" />
                                    ) : (
                                        <Copy className="h-4 w-4" />
                                    )}
                                </button>
                            </div>
                        );
                    })}
                </div>
            </div>

            {clients.length > 0 && (
                <div className="space-y-3 border-t border-border-subtle pt-4">
                    <div className="text-body font-semibold text-ink">
                        {t("profile.mcp.clientsTitle")}
                    </div>
                    <div className="overflow-hidden rounded-card border border-border-subtle bg-surface/50 divide-y divide-border-subtle">
                        {clients.map((client) => (
                            <div
                                key={client.clientId}
                                className="flex items-center gap-3 px-4 py-3"
                            >
                                <div className="min-w-0 flex-1">
                                    <div className="truncate text-caption font-semibold text-ink">
                                        {client.clientName}
                                    </div>
                                    <div className="mt-0.5 truncate font-mono text-micro text-ink-faint">
                                        {client.scopes?.join(" ")}
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() =>
                                        revokeClient(client.clientId)
                                    }
                                    disabled={
                                        revokingClient === client.clientId
                                    }
                                    className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger-fg disabled:opacity-50"
                                    aria-label={t("profile.mcp.revokeClient")}
                                    title={t("profile.mcp.revokeClient")}
                                >
                                    {revokingClient === client.clientId ? (
                                        <Unplug className="h-4 w-4 animate-pulse" />
                                    ) : (
                                        <X className="h-4 w-4" />
                                    )}
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </section>
    );
};

export default McpAuthorizationPanel;
