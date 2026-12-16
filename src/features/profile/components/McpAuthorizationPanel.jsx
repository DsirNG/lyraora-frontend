import { Check, Code2, Copy, Plug, Sparkles, Unplug, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ENV_CONFIG } from "@config/env";
import { useToast } from "@shared/hooks/useToast";
import { mcpOAuthService } from "../services/mcpOAuthService";
import { scopeKey } from "../utils/mcpScopes";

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
    const [clients, setClients] = useState([]);
    const [revokingClient, setRevokingClient] = useState(null);
    const baseUrl = resolveMcpGatewayOrigin();
    const unifiedUrl = `${baseUrl}/mcp`;
    const endpoints = [
        {
            id: "unified",
            name: t("profile.mcp.unifiedEndpoint"),
            url: unifiedUrl,
        },
    ];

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

    const copyText = async (id, text, successKey) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopiedEndpoint(id);
            toast.success(t(successKey));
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

    const copyEndpoint = ({ id, url }) =>
        copyText(id, url, "profile.mcp.endpointCopied");

    const copyAgentPrompt = () =>
        copyText(
            "agent-prompt",
            t("profile.mcp.agentPromptTemplate", { url: unifiedUrl }),
            "profile.mcp.agentPromptCopied",
        );

    const copyConfigJson = () =>
        copyText(
            "config-json",
            JSON.stringify(
                { mcpServers: { dinqorai: { url: unifiedUrl } } },
                null,
                2,
            ),
            "profile.mcp.configJsonCopied",
        );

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
                <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={copyAgentPrompt}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ink px-4 text-caption font-medium text-canvas transition-colors hover:bg-ink-secondary"
                    >
                        {copiedEndpoint === "agent-prompt" ? (
                            <Check className="h-4 w-4 text-success" />
                        ) : (
                            <Sparkles className="h-4 w-4" />
                        )}
                        {t("profile.mcp.copyAgentPrompt")}
                    </button>
                    <button
                        type="button"
                        onClick={copyConfigJson}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-4 text-caption font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
                    >
                        {copiedEndpoint === "config-json" ? (
                            <Check className="h-4 w-4 text-success" />
                        ) : (
                            <Code2 className="h-4 w-4" />
                        )}
                        {t("profile.mcp.copyConfigJson")}
                    </button>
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
                                        {(client.scopes ?? [])
                                            .map((scope) =>
                                                t(
                                                    `profile.mcp.consent.scopes.${scopeKey(scope)}.title`,
                                                    { defaultValue: scope },
                                                ),
                                            )
                                            .join(" · ")}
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
