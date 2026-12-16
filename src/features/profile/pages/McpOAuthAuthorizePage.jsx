import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
    Check,
    Code2,
    FileText,
    Folder,
    Gem,
    Loader2,
    MessageCircle,
    Share2,
    ShieldCheck,
    TriangleAlert,
    X,
} from "lucide-react";
import { useAuthSession } from "@features/auth";
import { useToast } from "@shared/hooks/useToast";
import { mcpOAuthService } from "../services/mcpOAuthService";
import {
    groupRequestedScopes,
    preselectScopes,
    scopeKey,
    summarizeSelection,
} from "../utils/mcpScopes";

const GROUP_ICONS = {
    workspace: Folder,
    blog: FileText,
    wechat_mp: MessageCircle,
    csdn: Code2,
    juejin: Gem,
    dual: Share2,
    other: ShieldCheck,
};

const ACCESS_STYLES = {
    read: "bg-success-soft text-success-fg",
    write: "bg-warning-soft text-warning-fg",
    publish: "bg-danger-soft text-danger-fg",
};

const CardShell = ({ children }) => (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
        <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-subtle">
            <div className="p-6 sm:p-8">{children}</div>
        </div>
    </main>
);

/**
 * Standalone OAuth 2.1 consent page for external MCP clients.
 * Reached from `/api/mcp/oauth/authorize` via `/oauth/authorize?request=<id>`; login is enforced by the route.
 */
const McpOAuthAuthorizePage = () => {
    const { t } = useTranslation();
    const toast = useToast();
    const [searchParams] = useSearchParams();
    const { userInfo } = useAuthSession();
    const requestId =
        searchParams.get("request") || searchParams.get("mcpOAuthRequest");

    const [state, setState] = useState(requestId ? "loading" : "missing");
    const [oauthRequest, setOauthRequest] = useState(null);
    const [selected, setSelected] = useState([]);
    const [busy, setBusy] = useState(false);
    const [finished, setFinished] = useState(false);

    useEffect(() => {
        if (!requestId) return undefined;
        let active = true;
        mcpOAuthService
            .getAuthorizationRequest(requestId)
            .then((request) => {
                if (!active) return;
                setOauthRequest(request);
                setSelected(
                    preselectScopes(request.scopes, request.previouslyGranted),
                );
                setState("ready");
            })
            .catch(() => active && setState("error"));
        return () => {
            active = false;
        };
    }, [requestId]);

    const groups = useMemo(
        () => groupRequestedScopes(oauthRequest?.scopes),
        [oauthRequest],
    );
    const summary = useMemo(() => summarizeSelection(selected), [selected]);
    const readOnlyScopes = useMemo(
        () =>
            groups.flatMap((group) =>
                group.scopes
                    .filter((scope) => scope.access === "read")
                    .map((scope) => scope.id),
            ),
        [groups],
    );
    const displayName = userInfo?.nickname || userInfo?.username || "";
    const clientName = oauthRequest?.clientName ?? "";

    const toggle = (scope) =>
        setSelected((current) =>
            current.includes(scope)
                ? current.filter((item) => item !== scope)
                : [...current, scope],
        );

    const complete = async (approve) => {
        if (!oauthRequest || busy || (approve && !selected.length)) return;
        setBusy(true);
        try {
            const result = approve
                ? await mcpOAuthService.approveAuthorization(
                      oauthRequest.requestId ?? requestId,
                      selected,
                  )
                : await mcpOAuthService.denyAuthorization(
                      oauthRequest.requestId ?? requestId,
                  );
            setFinished(true);
            window.location.assign(result.redirectUrl);
        } catch (error) {
            toast.error(error?.message || t("profile.mcp.consentFailed"));
            setBusy(false);
        }
    };

    if (state === "loading") {
        return (
            <CardShell>
                <div className="flex items-center justify-center gap-2 py-10 text-caption text-ink-muted">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {t("profile.mcp.consent.loading")}
                </div>
            </CardShell>
        );
    }

    if (state !== "ready") {
        return (
            <CardShell>
                <div className="flex flex-col items-center gap-3 py-8 text-center">
                    <TriangleAlert className="h-8 w-8 text-warning" />
                    <div className="text-title font-semibold text-ink">
                        {t("profile.mcp.consent.invalidTitle")}
                    </div>
                    <div className="max-w-sm text-caption leading-5 text-ink-muted">
                        {t(
                            state === "missing"
                                ? "profile.mcp.consent.missingHint"
                                : "profile.mcp.consent.invalidHint",
                        )}
                    </div>
                </div>
            </CardShell>
        );
    }

    return (
        <CardShell>
            <header className="flex flex-col items-center text-center">
                <div className="flex items-center gap-3">
                    <span className="grid h-11 w-11 place-items-center rounded-2xl bg-ink text-body font-bold text-canvas shadow-subtle">
                        D
                    </span>
                    <span className="text-caption text-ink-faint">⇄</span>
                    <span className="grid h-11 w-11 place-items-center rounded-2xl border border-border-subtle bg-surface-muted text-body font-semibold text-ink">
                        {(clientName.trim()[0] || "M").toUpperCase()}
                    </span>
                </div>
                <h1 className="mt-4 text-title font-semibold leading-6 text-ink">
                    {t("profile.mcp.consent.title", { client: clientName })}
                </h1>
                <p className="mt-1.5 max-w-md text-caption leading-5 text-ink-muted">
                    {t("profile.mcp.consent.subtitle")}
                </p>
                {displayName && (
                    <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-border-subtle bg-canvas px-3 py-1 text-micro text-ink-secondary">
                        <span className="grid h-4 w-4 place-items-center rounded-full bg-ink text-[10px] font-semibold text-canvas">
                            {displayName[0].toUpperCase()}
                        </span>
                        {t("profile.mcp.consent.signedInAs", {
                            name: displayName,
                        })}
                    </div>
                )}
            </header>

            <div className="mt-5 flex items-center justify-between gap-3">
                <div className="text-body font-semibold text-ink">
                    {t("profile.mcp.consent.permissionsTitle")}
                </div>
                <div className="flex shrink-0 gap-2 text-micro">
                    <button
                        type="button"
                        disabled={busy || !readOnlyScopes.length}
                        onClick={() => setSelected(readOnlyScopes)}
                        className="rounded-full border border-border px-2.5 py-1 text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-40"
                    >
                        {t("profile.mcp.consent.presetReadOnly")}
                    </button>
                    <button
                        type="button"
                        disabled={busy}
                        onClick={() => setSelected(oauthRequest.scopes)}
                        className="rounded-full border border-border px-2.5 py-1 text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-40"
                    >
                        {t("profile.mcp.consent.presetAll")}
                    </button>
                </div>
            </div>

            <div className="mt-3 space-y-4">
                {groups.map((group) => {
                    const Icon = GROUP_ICONS[group.id] ?? ShieldCheck;
                    return (
                        <section
                            key={group.id}
                            className="overflow-hidden rounded-card border border-border-subtle"
                        >
                            <div className="flex items-start gap-2.5 bg-surface-muted/60 px-3.5 py-2.5">
                                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-ink-secondary" />
                                <div className="min-w-0">
                                    <div className="text-caption font-semibold text-ink">
                                        {t(
                                            `profile.mcp.consent.groups.${group.id}.title`,
                                        )}
                                    </div>
                                    <div className="text-micro leading-4 text-ink-muted">
                                        {t(
                                            `profile.mcp.consent.groups.${group.id}.description`,
                                        )}
                                    </div>
                                </div>
                            </div>
                            <ul className="divide-y divide-border-subtle">
                                {group.scopes.map((scope) => {
                                    const key = scopeKey(scope.id);
                                    const known = group.id !== "other";
                                    return (
                                        <li key={scope.id}>
                                            <label className="flex cursor-pointer items-start gap-3 px-3.5 py-3 hover:bg-surface-hover/50">
                                                <input
                                                    type="checkbox"
                                                    checked={selected.includes(
                                                        scope.id,
                                                    )}
                                                    disabled={busy}
                                                    onChange={() =>
                                                        toggle(scope.id)
                                                    }
                                                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-border accent-ink outline-none"
                                                />
                                                <span className="min-w-0 flex-1">
                                                    <span className="flex flex-wrap items-center gap-2">
                                                        <span className="text-caption font-medium text-ink">
                                                            {known
                                                                ? t(
                                                                      `profile.mcp.consent.scopes.${key}.title`,
                                                                  )
                                                                : scope.id}
                                                        </span>
                                                        <span
                                                            className={`rounded px-1.5 py-0.5 text-micro font-medium ${ACCESS_STYLES[scope.access]}`}
                                                        >
                                                            {t(
                                                                `profile.mcp.consent.access.${scope.access}`,
                                                            )}
                                                        </span>
                                                    </span>
                                                    <span className="mt-0.5 block text-micro leading-4 text-ink-muted">
                                                        {known
                                                            ? t(
                                                                  `profile.mcp.consent.scopes.${key}.description`,
                                                              )
                                                            : t(
                                                                  "profile.mcp.consent.unknownScope",
                                                              )}
                                                    </span>
                                                </span>
                                                <code className="hidden shrink-0 rounded bg-surface-muted px-1.5 py-0.5 font-mono text-micro text-ink-faint sm:block">
                                                    {scope.id}
                                                </code>
                                            </label>
                                        </li>
                                    );
                                })}
                            </ul>
                        </section>
                    );
                })}
            </div>

            {summary.publish > 0 && (
                <div className="mt-4 flex items-start gap-2 rounded-control bg-warning-soft px-3 py-2.5 text-micro leading-4 text-warning-fg">
                    <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    {t("profile.mcp.consent.publishWarning")}
                </div>
            )}

            <div className="mt-4 space-y-1 text-micro leading-4 text-ink-muted">
                <div>
                    {t("profile.mcp.consent.summary", {
                        read: summary.read,
                        write: summary.write,
                        publish: summary.publish,
                    })}
                </div>
                {oauthRequest.redirectOrigin && (
                    <div>
                        {t("profile.mcp.consent.redirectNotice", {
                            origin: oauthRequest.redirectOrigin,
                        })}
                    </div>
                )}
                <div>{t("profile.mcp.consent.revokeHint")}</div>
            </div>

            <div className="mt-6 flex flex-wrap gap-2">
                <button
                    type="button"
                    onClick={() => complete(true)}
                    disabled={busy || !selected.length}
                    className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-ink px-5 text-caption font-medium text-canvas transition-colors hover:bg-ink-secondary disabled:opacity-50"
                >
                    {busy && !finished ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                        <Check className="h-4 w-4" />
                    )}
                    {finished
                        ? t("profile.mcp.consent.returning")
                        : t("profile.mcp.consentApprove")}
                </button>
                <button
                    type="button"
                    onClick={() => complete(false)}
                    disabled={busy}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-border px-5 text-caption font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-50"
                >
                    <X className="h-4 w-4" />
                    {t("profile.mcp.consentDeny")}
                </button>
            </div>
        </CardShell>
    );
};

export default McpOAuthAuthorizePage;
