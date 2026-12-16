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

const CompactShell = ({ children }) => (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-4">
        <div className="w-full max-w-md rounded-2xl border border-border-subtle bg-surface p-8">
            {children}
        </div>
    </main>
);

/**
 * Standalone OAuth 2.1 consent page for external MCP clients.
 * Desktop-first split-pane layout: fixed summary sidebar on the left, internally scrollable
 * 2-column permission grid and fixed action footer on the right (no full-page document scroll).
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
            <CompactShell>
                <div className="flex items-center justify-center gap-2 py-8 text-caption text-ink-muted">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {t("profile.mcp.consent.loading")}
                </div>
            </CompactShell>
        );
    }

    if (state !== "ready") {
        return (
            <CompactShell>
                <div className="flex flex-col items-center gap-3 py-4 text-center">
                    <TriangleAlert className="h-8 w-8 text-warning" />
                    <div className="text-title font-semibold text-ink">
                        {t("profile.mcp.consent.invalidTitle")}
                    </div>
                    <div className="text-caption leading-5 text-ink-muted">
                        {t(
                            state === "missing"
                                ? "profile.mcp.consent.missingHint"
                                : "profile.mcp.consent.invalidHint",
                        )}
                    </div>
                </div>
            </CompactShell>
        );
    }

    return (
        <main className="flex h-screen items-center justify-center overflow-hidden bg-canvas p-4 sm:p-6">
            <div className="flex max-h-[min(640px,92vh)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface lg:flex-row">
                {/* Left fixed summary column */}
                <aside className="flex shrink-0 flex-col justify-between gap-5 border-b border-border-subtle bg-canvas/50 p-6 lg:w-[300px] lg:border-b-0 lg:border-r">
                    <div>
                        <div className="flex items-center gap-2.5">
                            <span className="grid h-10 w-10 place-items-center rounded-xl bg-ink text-caption font-bold text-canvas">
                                D
                            </span>
                            <span className="text-caption text-ink-faint">
                                ⇄
                            </span>
                            <span className="grid h-10 w-10 place-items-center rounded-xl border border-border-subtle bg-surface text-caption font-semibold text-ink">
                                {(clientName.trim()[0] || "M").toUpperCase()}
                            </span>
                        </div>
                        <h1 className="mt-4 text-title font-semibold leading-snug text-ink">
                            {t("profile.mcp.consent.title", {
                                client: clientName,
                            })}
                        </h1>
                        <p className="mt-2 text-caption leading-5 text-ink-muted">
                            {t("profile.mcp.consent.subtitle")}
                        </p>
                        {displayName && (
                            <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-border-subtle bg-surface px-3 py-1 text-micro text-ink-secondary">
                                <span className="grid h-4 w-4 place-items-center rounded-full bg-ink text-[10px] font-semibold text-canvas">
                                    {displayName[0].toUpperCase()}
                                </span>
                                {t("profile.mcp.consent.signedInAs", {
                                    name: displayName,
                                })}
                            </div>
                        )}
                    </div>

                    <div className="space-y-1.5 border-t border-border-subtle pt-4 text-micro leading-4 text-ink-muted">
                        <div className="font-medium text-ink-secondary">
                            {t("profile.mcp.consent.summary", {
                                read: summary.read,
                                write: summary.write,
                                publish: summary.publish,
                            })}
                        </div>
                        {oauthRequest.redirectOrigin && (
                            <div className="break-all">
                                {t("profile.mcp.consent.redirectNotice", {
                                    origin: oauthRequest.redirectOrigin,
                                })}
                            </div>
                        )}
                        <div>{t("profile.mcp.consent.revokeHint")}</div>
                    </div>
                </aside>

                {/* Right permissions grid + fixed footer */}
                <div className="flex min-h-0 flex-1 flex-col">
                    <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border-subtle px-5 py-3.5">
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

                    <div className="min-h-0 flex-1 overflow-y-auto p-5">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {groups.map((group) => {
                                const Icon =
                                    GROUP_ICONS[group.id] ?? ShieldCheck;
                                return (
                                    <section
                                        key={group.id}
                                        className="flex flex-col overflow-hidden rounded-xl border border-border-subtle bg-canvas/30"
                                    >
                                        <div className="flex items-center gap-2 border-b border-border-subtle bg-surface-muted/40 px-3 py-2">
                                            <Icon className="h-3.5 w-3.5 shrink-0 text-ink-secondary" />
                                            <span className="truncate text-caption font-semibold text-ink">
                                                {t(
                                                    `profile.mcp.consent.groups.${group.id}.title`,
                                                )}
                                            </span>
                                        </div>
                                        <ul className="divide-y divide-border-subtle">
                                            {group.scopes.map((scope) => {
                                                const key = scopeKey(scope.id);
                                                const known =
                                                    group.id !== "other";
                                                return (
                                                    <li key={scope.id}>
                                                        <label className="flex cursor-pointer items-start gap-2.5 px-3 py-2.5 hover:bg-surface-hover/50">
                                                            <input
                                                                type="checkbox"
                                                                checked={selected.includes(
                                                                    scope.id,
                                                                )}
                                                                disabled={busy}
                                                                onChange={() =>
                                                                    toggle(
                                                                        scope.id,
                                                                    )
                                                                }
                                                                className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded border-border accent-ink outline-none"
                                                            />
                                                            <span className="min-w-0 flex-1">
                                                                <span className="flex flex-wrap items-center gap-1.5">
                                                                    <span className="text-caption font-medium leading-4 text-ink">
                                                                        {known
                                                                            ? t(
                                                                                  `profile.mcp.consent.scopes.${key}.title`,
                                                                              )
                                                                            : scope.id}
                                                                    </span>
                                                                    <span
                                                                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium leading-none ${ACCESS_STYLES[scope.access]}`}
                                                                    >
                                                                        {t(
                                                                            `profile.mcp.consent.access.${scope.access}`,
                                                                        )}
                                                                    </span>
                                                                </span>
                                                                <span className="mt-1 block text-micro leading-4 text-ink-muted">
                                                                    {known
                                                                        ? t(
                                                                              `profile.mcp.consent.scopes.${key}.description`,
                                                                          )
                                                                        : t(
                                                                              "profile.mcp.consent.unknownScope",
                                                                          )}
                                                                </span>
                                                            </span>
                                                        </label>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    </section>
                                );
                            })}
                        </div>
                    </div>

                    <footer className="shrink-0 space-y-3 border-t border-border-subtle bg-surface px-5 py-3.5">
                        {summary.publish > 0 && (
                            <div className="flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2 text-micro leading-4 text-warning-fg">
                                <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                <span>
                                    {t("profile.mcp.consent.publishWarning")}
                                </span>
                            </div>
                        )}
                        <div className="flex items-center justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => complete(false)}
                                disabled={busy}
                                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-border px-4 text-caption font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-50"
                            >
                                <X className="h-4 w-4" />
                                {t("profile.mcp.consentDeny")}
                            </button>
                            <button
                                type="button"
                                onClick={() => complete(true)}
                                disabled={busy || !selected.length}
                                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-ink px-5 text-caption font-medium text-canvas transition-colors hover:bg-ink-secondary disabled:opacity-50"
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
                        </div>
                    </footer>
                </div>
            </div>
        </main>
    );
};

export default McpOAuthAuthorizePage;
