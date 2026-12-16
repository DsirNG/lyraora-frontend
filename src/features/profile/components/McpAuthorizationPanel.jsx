import {
    Check,
    ChevronDown,
    ChevronUp,
    Code2,
    Copy,
    Plug,
    ShieldCheck,
    Sparkles,
    Unplug,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ENV_CONFIG } from "@config/env";
import { useToast } from "@shared/hooks/useToast";
import ConfirmModal from "@shared/ui/overlays/ConfirmModal";
import { mcpOAuthService } from "../services/mcpOAuthService";
import { accessOf, scopeKey } from "../utils/mcpScopes";

const ACCESS_PILL_STYLES = {
    read: "bg-surface-muted text-ink-secondary",
    write: "bg-warning-soft text-warning-fg",
    publish: "bg-danger-soft text-danger-fg",
};

const VISIBLE_SCOPE_LIMIT = 4;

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
    const [copiedId, setCopiedId] = useState(null);
    const [clients, setClients] = useState([]);
    const [expandedClients, setExpandedClients] = useState({});
    const [pendingRevoke, setPendingRevoke] = useState(null);
    const [revoking, setRevoking] = useState(false);

    const baseUrl = resolveMcpGatewayOrigin();
    const unifiedUrl = `${baseUrl}/mcp`;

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

    const copyText = async (id, text, successKey) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopiedId(id);
            toast.success(t(successKey));
            window.setTimeout(
                () =>
                    setCopiedId((current) => (current === id ? null : current)),
                1800,
            );
        } catch {
            toast.error(t("profile.mcp.copyFailed"));
        }
    };

    const copyEndpoint = () =>
        copyText("endpoint", unifiedUrl, "profile.mcp.endpointCopied");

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

    const confirmRevoke = async () => {
        if (!pendingRevoke || revoking) return;
        setRevoking(true);
        try {
            await mcpOAuthService.revokeClient(pendingRevoke.clientId);
            setClients((current) =>
                current.filter(
                    (client) => client.clientId !== pendingRevoke.clientId,
                ),
            );
            setPendingRevoke(null);
            toast.success(t("profile.mcp.clientRevoked"));
        } catch (error) {
            toast.error(error?.message || t("profile.mcp.clientRevokeFailed"));
        } finally {
            setRevoking(false);
        }
    };

    const toggleExpand = (clientId) => {
        setExpandedClients((current) => ({
            ...current,
            [clientId]: !current[clientId],
        }));
    };

    const capabilities = [
        t("profile.mcp.capabilityWorkspace"),
        t("profile.mcp.capabilityBlog"),
        t("profile.mcp.capabilityPublish"),
    ];

    return (
        <section className="min-w-0 space-y-6">
            <div>
                <h2 className="text-title font-semibold text-ink">
                    {t("profile.mcp.title")}
                </h2>
                <p className="mt-1 text-caption leading-5 text-ink-muted">
                    {t("profile.mcp.description")}
                </p>
            </div>

            {/* Unified MCP Connection Card */}
            <div className="overflow-hidden rounded-card border border-border-subtle bg-surface shadow-subtle">
                <div className="space-y-4 p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-ink text-canvas">
                                <Plug className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-body font-semibold text-ink">
                                        {t("profile.mcp.unifiedEndpoint")}
                                    </span>
                                    <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-micro font-medium text-success-fg">
                                        <span className="h-1.5 w-1.5 rounded-full bg-success" />
                                        {t("profile.mcp.oauthBadge")}
                                    </span>
                                </div>
                                <div className="mt-1 flex flex-wrap gap-1.5">
                                    {capabilities.map((label) => (
                                        <span
                                            key={label}
                                            className="rounded-md bg-surface-muted px-2 py-0.5 text-micro text-ink-secondary"
                                        >
                                            {label}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 rounded-control border border-border-subtle bg-canvas px-3 py-2">
                        <code
                            className="min-w-0 flex-1 truncate font-mono text-caption text-ink"
                            title={unifiedUrl}
                        >
                            {unifiedUrl}
                        </code>
                        <button
                            type="button"
                            onClick={copyEndpoint}
                            className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border border-border-subtle bg-surface px-2.5 text-micro font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
                            aria-label={t("profile.mcp.copyEndpoint")}
                        >
                            {copiedId === "endpoint" ? (
                                <>
                                    <Check className="h-3.5 w-3.5 text-success" />
                                    {t("profile.mcp.copied")}
                                </>
                            ) : (
                                <>
                                    <Copy className="h-3.5 w-3.5" />
                                    {t("profile.mcp.copyUrl")}
                                </>
                            )}
                        </button>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-border-subtle bg-canvas/60 px-5 py-3">
                    <button
                        type="button"
                        onClick={copyAgentPrompt}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full bg-ink px-3.5 text-caption font-medium text-canvas transition-colors hover:bg-ink-secondary"
                    >
                        {copiedId === "agent-prompt" ? (
                            <Check className="h-3.5 w-3.5 text-success" />
                        ) : (
                            <Sparkles className="h-3.5 w-3.5" />
                        )}
                        {t("profile.mcp.copyAgentPrompt")}
                    </button>
                    <button
                        type="button"
                        onClick={copyConfigJson}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-caption font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
                    >
                        {copiedId === "config-json" ? (
                            <Check className="h-3.5 w-3.5 text-success" />
                        ) : (
                            <Code2 className="h-3.5 w-3.5" />
                        )}
                        {t("profile.mcp.copyConfigJson")}
                    </button>
                </div>
            </div>

            {/* Authorized Clients Section */}
            <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-body font-semibold text-ink">
                        <ShieldCheck className="h-4 w-4 text-ink-secondary" />
                        <span>{t("profile.mcp.clientsTitle")}</span>
                        {clients.length > 0 && (
                            <span className="rounded-full bg-surface-muted px-2 py-0.5 text-micro font-medium text-ink-secondary">
                                {clients.length}
                            </span>
                        )}
                    </div>
                </div>

                {clients.length === 0 ? (
                    <div className="rounded-card border border-dashed border-border bg-canvas/40 px-4 py-6 text-center text-caption leading-5 text-ink-muted">
                        {t("profile.mcp.noClientsHint")}
                    </div>
                ) : (
                    <div className="space-y-3">
                        {clients.map((client) => {
                            const scopes = Array.isArray(client.scopes)
                                ? client.scopes
                                : [];
                            const expanded = Boolean(
                                expandedClients[client.clientId],
                            );
                            const visibleScopes = expanded
                                ? scopes
                                : scopes.slice(0, VISIBLE_SCOPE_LIMIT);
                            const hiddenCount =
                                scopes.length - VISIBLE_SCOPE_LIMIT;
                            const initial = (
                                client.clientName?.trim()?.[0] || "M"
                            ).toUpperCase();

                            return (
                                <div
                                    key={client.clientId}
                                    className="rounded-card border border-border-subtle bg-surface p-4 shadow-subtle"
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="flex min-w-0 items-center gap-3">
                                            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-surface-muted text-caption font-semibold text-ink">
                                                {initial}
                                            </span>
                                            <div className="min-w-0">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="truncate text-body font-semibold text-ink">
                                                        {client.clientName}
                                                    </span>
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-micro font-medium text-success-fg">
                                                        <span className="h-1.5 w-1.5 rounded-full bg-success" />
                                                        {t(
                                                            "profile.mcp.authorizedBadge",
                                                        )}
                                                    </span>
                                                </div>
                                                <div className="mt-0.5 text-micro text-ink-muted">
                                                    {t(
                                                        "profile.mcp.scopeCount",
                                                        {
                                                            count: scopes.length,
                                                        },
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() =>
                                                setPendingRevoke(client)
                                            }
                                            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-border-subtle px-3 text-micro font-medium text-ink-secondary transition-colors hover:border-danger hover:bg-danger-soft hover:text-danger-fg"
                                            aria-label={t(
                                                "profile.mcp.revokeClient",
                                            )}
                                        >
                                            <Unplug className="h-3.5 w-3.5" />
                                            {t("profile.mcp.revokeButton")}
                                        </button>
                                    </div>

                                    {scopes.length > 0 && (
                                        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border-subtle pt-3">
                                            {visibleScopes.map((scope) => (
                                                <span
                                                    key={scope}
                                                    className={`rounded-md px-2 py-0.5 text-micro font-medium ${ACCESS_PILL_STYLES[accessOf(scope)]}`}
                                                >
                                                    {t(
                                                        `profile.mcp.consent.scopes.${scopeKey(scope)}.title`,
                                                        { defaultValue: scope },
                                                    )}
                                                </span>
                                            ))}
                                            {hiddenCount > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        toggleExpand(
                                                            client.clientId,
                                                        )
                                                    }
                                                    className="inline-flex items-center gap-0.5 rounded-md px-2 py-0.5 text-micro font-medium text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
                                                >
                                                    {expanded ? (
                                                        <>
                                                            <ChevronUp className="h-3 w-3" />
                                                            {t(
                                                                "profile.mcp.collapseScopes",
                                                            )}
                                                        </>
                                                    ) : (
                                                        <>
                                                            <ChevronDown className="h-3 w-3" />
                                                            {t(
                                                                "profile.mcp.showMoreScopes",
                                                                {
                                                                    count: hiddenCount,
                                                                },
                                                            )}
                                                        </>
                                                    )}
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            <ConfirmModal
                isOpen={Boolean(pendingRevoke)}
                onClose={() => setPendingRevoke(null)}
                onConfirm={confirmRevoke}
                confirming={revoking}
                danger
                title={t("profile.mcp.revokeConfirmTitle")}
                message={t("profile.mcp.revokeConfirmMessage", {
                    client: pendingRevoke?.clientName || "",
                })}
                confirmText={t("profile.mcp.revokeConfirmAction")}
            />
        </section>
    );
};

export default McpAuthorizationPanel;
