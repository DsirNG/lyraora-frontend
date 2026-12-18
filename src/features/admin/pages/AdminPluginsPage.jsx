import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
    Copy,
    ExternalLink,
    Pencil,
    Plus,
    Trash2,
    Wifi,
} from "lucide-react";
import Button from "@shared/ui/primitives/Button";
import Drawer from "@shared/ui/overlays/Drawer";
import ConfirmModal from "@shared/ui/overlays/ConfirmModal";
import FormField from "@shared/ui/forms/FormField";
import PasswordInput from "@shared/ui/forms/PasswordInput";
import LoadingSpinner from "@shared/ui/feedback/LoadingSpinner";
import { formInputCls } from "@shared/ui/forms/formStyles";
import { useToast } from "@shared/hooks/useToast";
import { ENV_CONFIG } from "@config/env";
import { isRequestCancelled } from "@api";
import { PluginIcon, adminMcpService } from "@features/agent";
import { useAdminResource } from "../hooks/useAdminResource";
import { adminService } from "../services/adminService";
import { LoadError, OperationsHeader } from "../components/OperationsUI";
import {
    KEYS,
    PLUGIN_OAUTH_OWNER,
    PLUGIN_OAUTH_SECTION,
    buildCallbackUrl,
    buildPayload,
    indexFields,
    isValidOrigin,
    normalizeOrigin,
    providerStatus,
    suggestApiOrigin,
} from "../utils/pluginOAuthSettings";

const PARAMS = { owner: PLUGIN_OAUTH_OWNER, section: PLUGIN_OAUTH_SECTION };

const PROVIDERS = {
    github: {
        id: "github",
        idKey: KEYS.githubId,
        secretKey: KEYS.githubSecret,
        console: "https://github.com/settings/developers",
        extra: "homepage",
    },
    google: {
        id: "google",
        idKey: KEYS.googleId,
        secretKey: KEYS.googleSecret,
        console: "https://console.cloud.google.com/apis/credentials",
        extra: "jsOrigin",
    },
    notion: {
        id: "notion",
        idKey: KEYS.notionId,
        secretKey: KEYS.notionSecret,
        console: "https://www.notion.so/my-integrations",
        extra: null,
    },
};

const OFFICIAL_PUBLIC_PLUGINS = [
    { key: "dinqor", category: "creation", mode: "platform" },
    { key: "github", category: "development", mode: "oauth", provider: "github" },
    { key: "gmail", category: "communication", mode: "oauth", provider: "google" },
    {
        key: "google_calendar",
        category: "productivity",
        mode: "oauth",
        provider: "google",
    },
    { key: "linear", category: "development", mode: "coming_soon" },
    {
        key: "notion",
        category: "productivity",
        mode: "oauth",
        provider: "notion",
    },
    {
        key: "google_drive",
        category: "productivity",
        mode: "coming_soon",
        provider: "google",
    },
];

const EMPTY_CUSTOM_FORM = {
    serverKey: "",
    displayName: "",
    endpointUrl: "",
    headers: "",
    enabled: true,
};

const BADGE = {
    configured: "bg-success-soft text-success-fg",
    live: "bg-success-soft text-success-fg",
    partial: "bg-warning-soft text-warning-fg",
    unconfigured: "bg-surface-muted text-ink-muted",
    coming_soon: "bg-surface-muted text-ink-faint",
};

function CopyRow({ label, value, disabled, onCopy, copyLabel, emptyHint }) {
    return (
        <div className="space-y-1">
            <div className="text-caption text-ink-secondary">{label}</div>
            <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 break-all rounded-lg bg-surface-muted px-2.5 py-1.5 font-mono text-caption text-ink">
                    {value || emptyHint}
                </code>
                <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    icon={Copy}
                    disabled={disabled}
                    onClick={() => onCopy(value)}
                >
                    {copyLabel}
                </Button>
            </div>
        </div>
    );
}

export default function AdminPluginsPage() {
    const { t } = useTranslation();
    const toast = useToast();
    const toastRef = useRef(toast);
    toastRef.current = toast;

    const resource = useAdminResource(adminService.getServiceSettings, PARAMS);
    const [drafts, setDrafts] = useState({});
    const [pending, setPending] = useState(false);
    const [editingOfficialKey, setEditingOfficialKey] = useState(null);

    const [customPlugins, setCustomPlugins] = useState([]);
    const [customFormOpen, setCustomFormOpen] = useState(false);
    const [editingCustom, setEditingCustom] = useState(null);
    const [customForm, setCustomForm] = useState(EMPTY_CUSTOM_FORM);
    const [savingCustom, setSavingCustom] = useState(false);
    const [probingId, setProbingId] = useState(null);
    const [pendingDelete, setPendingDelete] = useState(null);
    const [deleting, setDeleting] = useState(false);

    const lock = useRef(false);
    const lifetime = useRef(null);

    useEffect(() => {
        const controller = new AbortController();
        lifetime.current = controller;
        return () => controller.abort();
    }, []);

    const loadCustomPlugins = useCallback(async () => {
        try {
            const list = await adminMcpService.list({ _silent: true });
            setCustomPlugins(Array.isArray(list) ? list : []);
        } catch (err) {
            if (!isRequestCancelled(err)) {
                setCustomPlugins([]);
            }
        }
    }, []);

    useEffect(() => {
        loadCustomPlugins();
    }, [loadCustomPlugins]);

    const data = resource.data;
    const byKey = useMemo(() => indexFields(data?.fields), [data]);
    const payload = useMemo(
        () => (data ? buildPayload(data, drafts) : null),
        [data, drafts],
    );

    if (!data && resource.loading) return <LoadingSpinner fullScreen />;
    if (!data) {
        return (
            <div className="p-4 sm:p-6">
                <LoadError reload={resource.reload} />
            </div>
        );
    }

    const dirty =
        payload.reset.length > 0 || Object.keys(payload.values).length > 0;
    const ready = data.enabled !== false && data.encryptionReady !== false;
    const textValue = (key) =>
        Object.hasOwn(drafts, key) ? drafts[key] : (byKey[key]?.value ?? "");
    const setDraft = (key, value) => {
        setDrafts((previous) => ({ ...previous, [key]: value }));
    };

    const apiBase = textValue(KEYS.apiBase);
    const frontend = textValue(KEYS.frontend);
    const urlInvalid = {
        [KEYS.apiBase]: !isValidOrigin(apiBase),
        [KEYS.frontend]: !isValidOrigin(frontend),
    };
    const hasInvalid = Object.values(urlInvalid).some(Boolean);
    const suggestedApi = suggestApiOrigin(ENV_CONFIG.BASE_URL);
    const suggestedFrontend =
        typeof window !== "undefined" ? window.location.origin : "";
    const frontendOrigin = isValidOrigin(frontend)
        ? normalizeOrigin(frontend)
        : "";

    const copy = async (value) => {
        if (!value) return;
        try {
            await navigator.clipboard.writeText(value);
            toastRef.current.success(t("adminPlugins.copied"));
        } catch {
            toastRef.current.error(t("adminPlugins.copyFailed"));
        }
    };

    const saveSettings = async (event) => {
        event?.preventDefault?.();
        if (lock.current || !dirty || hasInvalid || !ready) return;
        lock.current = true;
        setPending(true);
        const signal = lifetime.current.signal;
        try {
            await adminService.saveServiceSettings(
                PLUGIN_OAUTH_OWNER,
                PLUGIN_OAUTH_SECTION,
                payload,
                { signal, _silent: true },
            );
            if (signal.aborted) return;
            setDrafts({});
            toastRef.current.success(t("adminPlugins.saved"));
            resource.reload();
        } catch (failure) {
            if (signal.aborted) return;
            toastRef.current.error(
                failure?.response?.status === 409
                    ? t("adminPlugins.conflict")
                    : failure?.response?.data?.message ||
                          t("adminPlugins.saveFailed"),
            );
        } finally {
            lock.current = false;
            if (!signal.aborted) setPending(false);
        }
    };

    const openAddCustom = () => {
        setEditingCustom(null);
        setCustomForm(EMPTY_CUSTOM_FORM);
        setCustomFormOpen(true);
    };

    const openEditCustom = (server) => {
        setEditingCustom(server);
        setCustomForm({
            serverKey: server.serverKey || "",
            displayName: server.displayName || "",
            endpointUrl: server.endpointUrl || "",
            headers: "",
            enabled: server.enabled !== false,
        });
        setCustomFormOpen(true);
    };

    const submitCustomPlugin = async (event) => {
        event.preventDefault();
        if (savingCustom) return;
        setSavingCustom(true);
        try {
            const body = {
                serverKey: customForm.serverKey.trim(),
                displayName: customForm.displayName.trim(),
                endpointUrl: customForm.endpointUrl.trim(),
                enabled: customForm.enabled,
            };
            if (customForm.headers.trim()) {
                const parsed = JSON.parse(customForm.headers);
                if (!parsed || Array.isArray(parsed) || typeof parsed !== "object") {
                    throw new Error(t("workspace.pluginsPage.headersInvalid"));
                }
                body.headers = parsed;
            }
            if (editingCustom) {
                await adminMcpService.update(editingCustom.id, body, {
                    _silent: true,
                });
            } else {
                await adminMcpService.create(body, { _silent: true });
            }
            setCustomFormOpen(false);
            setEditingCustom(null);
            setCustomForm(EMPTY_CUSTOM_FORM);
            toastRef.current.success(t("adminPlugins.saved"));
            await loadCustomPlugins();
        } catch (err) {
            if (!isRequestCancelled(err)) {
                toastRef.current.error(
                    err?.response?.data?.message ||
                        err?.message ||
                        t("adminPlugins.saveFailed"),
                );
            }
        } finally {
            setSavingCustom(false);
        }
    };

    const probeCustom = async (server) => {
        if (!server?.id || probingId) return;
        setProbingId(server.id);
        try {
            await adminMcpService.probe(server.id, { _silent: true });
            toastRef.current.success(t("adminPlugins.probeSuccess"));
            await loadCustomPlugins();
        } catch (err) {
            if (!isRequestCancelled(err)) {
                toastRef.current.error(
                    err?.response?.data?.message ||
                        err?.message ||
                        t("workspace.pluginsPage.testFailed"),
                );
            }
        } finally {
            setProbingId(null);
        }
    };

    const confirmDeleteCustom = async () => {
        if (!pendingDelete || deleting) return;
        setDeleting(true);
        try {
            await adminMcpService.remove(pendingDelete.id, { _silent: true });
            toastRef.current.success(t("adminPlugins.deleted"));
            setPendingDelete(null);
            await loadCustomPlugins();
        } catch (err) {
            if (!isRequestCancelled(err)) {
                toastRef.current.error(
                    err?.response?.data?.message ||
                        err?.message ||
                        t("adminPlugins.saveFailed"),
                );
            }
        } finally {
            setDeleting(false);
        }
    };

    const editingOfficial = editingOfficialKey
        ? OFFICIAL_PUBLIC_PLUGINS.find((item) => item.key === editingOfficialKey)
        : null;
    const activeProvider = editingOfficial?.provider
        ? PROVIDERS[editingOfficial.provider]
        : null;

    const getOfficialStatus = (item) => {
        if (item.mode === "platform") {
            return { state: "live", label: t("adminPlugins.status.live"), missing: [] };
        }
        if (item.mode === "oauth" && item.provider) {
            const p = PROVIDERS[item.provider];
            const st = providerStatus(byKey, p.idKey, p.secretKey);
            return {
                state: st.state,
                label: t(`adminPlugins.status.${st.state}`),
                missing: st.missing,
            };
        }
        return {
            state: "coming_soon",
            label: t("workspace.pluginsPage.catalog.comingSoon"),
            missing: [],
        };
    };

    const urlField = (key, label, hint, suggestion) => (
        <FormField
            label={label}
            htmlFor={key}
            hint={urlInvalid[key] ? undefined : hint}
        >
            <input
                id={key}
                className={formInputCls}
                type="text"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                maxLength={2000}
                value={textValue(key)}
                disabled={pending}
                aria-invalid={urlInvalid[key] || undefined}
                placeholder={suggestion || "https://example.com"}
                onChange={(event) => setDraft(key, event.target.value)}
                onBlur={(event) =>
                    isValidOrigin(event.target.value) &&
                    setDraft(key, normalizeOrigin(event.target.value))
                }
            />
            {urlInvalid[key] && (
                <div className="mt-1 text-caption text-danger-fg">
                    {t("adminPlugins.invalidUrl")}
                </div>
            )}
        </FormField>
    );

    const totalCount = OFFICIAL_PUBLIC_PLUGINS.length + customPlugins.length;

    return (
        <div className="flex h-full min-h-0 flex-col overflow-hidden">
            <OperationsHeader
                title={t("adminPlugins.title")}
                description={t("adminPlugins.subtitle")}
                actions={
                    <Button
                        type="button"
                        variant="ink"
                        size="sm"
                        icon={Plus}
                        onClick={openAddCustom}
                    >
                        {t("adminPlugins.addPlugin")}
                    </Button>
                }
            />
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
                {!ready ? (
                    <div className="rounded-control border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-caption text-danger-fg">
                        {t("admin.runtime.unavailable")}
                    </div>
                ) : null}

                <form
                    onSubmit={saveSettings}
                    className="space-y-4 rounded-card border border-border bg-surface-elevated p-4 shadow-subtle"
                >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                            <h2 className="text-body font-semibold text-ink">
                                {t("adminPlugins.site.title")}
                            </h2>
                            <p className="mt-1 text-caption text-ink-muted">
                                {t("adminPlugins.site.hint")}
                            </p>
                        </div>
                        <Button
                            type="submit"
                            variant="ink"
                            size="sm"
                            loading={pending}
                            disabled={!dirty || hasInvalid || !ready}
                        >
                            {t("common.save")}
                        </Button>
                    </div>
                    <div className="grid gap-4 lg:grid-cols-2">
                        {urlField(
                            KEYS.apiBase,
                            t("adminPlugins.site.apiBase"),
                            t("adminPlugins.site.apiBaseHint"),
                            suggestedApi,
                        )}
                        {urlField(
                            KEYS.frontend,
                            t("adminPlugins.site.frontend"),
                            t("adminPlugins.site.frontendHint"),
                            suggestedFrontend,
                        )}
                    </div>
                </form>

                <section className="space-y-3 rounded-card border border-border bg-surface-elevated p-4 shadow-subtle">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <div className="flex items-center gap-2">
                                <h2 className="text-body font-semibold text-ink">
                                    {t("adminPlugins.listTitle")}
                                </h2>
                                <span className="rounded-full bg-surface-muted px-2 py-0.5 text-micro font-medium tabular-nums text-ink-muted">
                                    {totalCount}
                                </span>
                            </div>
                            <p className="mt-0.5 text-caption text-ink-muted">
                                {t("adminPlugins.listSubtitle")}
                            </p>
                        </div>
                    </div>

                    <div className="divide-y divide-border-subtle">
                        {OFFICIAL_PUBLIC_PLUGINS.map((item) => {
                            const status = getOfficialStatus(item);
                            const name = t(
                                `workspace.pluginsPage.catalog.items.${item.key}.name`,
                            );
                            const desc = t(
                                `workspace.pluginsPage.catalog.items.${item.key}.description`,
                            );
                            const category = t(
                                `workspace.pluginsPage.catalog.categories.${item.category}`,
                            );
                            const statusTestId =
                                item.mode === "oauth" &&
                                item.provider &&
                                (item.key === "github" || item.key === "gmail")
                                    ? `status-${item.provider}`
                                    : `status-${item.key}`;
                            return (
                                <div
                                    key={item.key}
                                    data-testid={`plugin-row-${item.key}`}
                                    className="flex flex-wrap items-center gap-3.5 py-3.5 first:pt-1 last:pb-1"
                                >
                                    <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl border border-border-subtle bg-surface-muted/60 text-ink-secondary">
                                        <PluginIcon
                                            pluginKey={item.key}
                                            className={
                                                item.key === "dinqor"
                                                    ? "h-10 w-10 rounded-lg"
                                                    : "h-8 w-8"
                                            }
                                        />
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="text-body font-semibold text-ink">
                                                {name}
                                            </span>
                                            <span className="rounded-md bg-accent/10 px-1.5 py-0.5 text-micro font-medium text-accent">
                                                Lyraora
                                            </span>
                                            <span className="rounded-md bg-surface-muted px-1.5 py-0.5 text-micro text-ink-muted">
                                                {category}
                                            </span>
                                        </div>
                                        <p className="mt-0.5 truncate text-caption text-ink-muted">
                                            {desc}
                                        </p>
                                        {status.missing.length > 0 ? (
                                            <p className="mt-0.5 text-micro text-warning-fg">
                                                {t("adminPlugins.status.missing", {
                                                    items: status.missing
                                                        .map((m) =>
                                                            t(
                                                                `adminPlugins.missing.${m}`,
                                                            ),
                                                        )
                                                        .join(", "),
                                                })}
                                            </p>
                                        ) : null}
                                    </div>
                                    <span
                                        data-testid={statusTestId}
                                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-micro font-medium ${BADGE[status.state]}`}
                                    >
                                        {status.label}
                                    </span>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="xs"
                                        icon={Pencil}
                                        onClick={() =>
                                            setEditingOfficialKey(item.key)
                                        }
                                    >
                                        {t("adminPlugins.edit")}
                                    </Button>
                                </div>
                            );
                        })}

                        {customPlugins.map((server) => (
                            <div
                                key={`mcp-${server.id}`}
                                className="flex flex-wrap items-center gap-3.5 py-3.5 last:pb-1"
                            >
                                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface-muted text-ink-secondary">
                                    <PluginIcon
                                        pluginKey={server.serverKey}
                                        className="h-6 w-6"
                                    />
                                </span>
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-body font-semibold text-ink">
                                            {server.displayName ||
                                                server.serverKey}
                                        </span>
                                        <span className="rounded-md bg-accent/10 px-1.5 py-0.5 text-micro font-medium text-accent">
                                            Lyraora
                                        </span>
                                        <span className="rounded-md bg-surface-muted px-1.5 py-0.5 font-mono text-micro text-ink-muted">
                                            MCP
                                        </span>
                                    </div>
                                    <p className="mt-0.5 truncate font-mono text-caption text-ink-muted">
                                        {server.endpointUrl}
                                    </p>
                                </div>
                                <span
                                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-micro font-medium ${
                                        server.enabled !== false
                                            ? BADGE.configured
                                            : BADGE.unconfigured
                                    }`}
                                >
                                    {server.enabled !== false
                                        ? t("adminPlugins.status.live")
                                        : t("adminPlugins.status.disabled")}
                                </span>
                                <div className="flex shrink-0 items-center gap-1.5">
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="xs"
                                        icon={Wifi}
                                        loading={probingId === server.id}
                                        onClick={() => probeCustom(server)}
                                        title={t("adminPlugins.probe")}
                                    />
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="xs"
                                        icon={Pencil}
                                        onClick={() => openEditCustom(server)}
                                    >
                                        {t("adminPlugins.edit")}
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="xs"
                                        icon={Trash2}
                                        className="text-ink-muted hover:bg-danger-soft hover:text-danger"
                                        onClick={() => setPendingDelete(server)}
                                        aria-label={t("common.delete")}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                </section>
            </div>

            <Drawer
                isOpen={Boolean(editingOfficial)}
                onClose={() => !pending && setEditingOfficialKey(null)}
                title={
                    editingOfficial
                        ? t(
                              `workspace.pluginsPage.catalog.items.${editingOfficial.key}.name`,
                          )
                        : ""
                }
                width="max-w-lg"
                footer={
                    activeProvider ? (
                        <div className="flex justify-end gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setEditingOfficialKey(null)}
                                disabled={pending}
                            >
                                {t("common.cancel")}
                            </Button>
                            <Button
                                type="submit"
                                form="admin-plugin-oauth-form"
                                variant="ink"
                                size="sm"
                                loading={pending}
                                disabled={!dirty || hasInvalid || !ready}
                            >
                                {t("common.save")}
                            </Button>
                        </div>
                    ) : null
                }
            >
                {editingOfficial ? (
                    <div
                        data-testid={
                            activeProvider
                                ? `provider-${activeProvider.id}`
                                : `plugin-drawer-${editingOfficial.key}`
                        }
                        className="space-y-5"
                    >
                        <div className="flex items-start gap-3.5">
                            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-surface-muted text-ink-secondary">
                                <PluginIcon
                                    pluginKey={editingOfficial.key}
                                    className="h-7 w-7"
                                />
                            </span>
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                    <span className="text-body font-semibold text-ink">
                                        {t(
                                            `workspace.pluginsPage.catalog.items.${editingOfficial.key}.name`,
                                        )}
                                    </span>
                                    <span className="rounded-md bg-accent/10 px-1.5 py-0.5 text-micro font-medium text-accent">
                                        Lyraora
                                    </span>
                                </div>
                                <p className="mt-1 text-caption text-ink-muted">
                                    {t(
                                        `workspace.pluginsPage.catalog.items.${editingOfficial.key}.description`,
                                    )}
                                </p>
                            </div>
                        </div>

                        {activeProvider ? (
                            <form
                                id="admin-plugin-oauth-form"
                                onSubmit={saveSettings}
                                className="space-y-4"
                            >
                                {editingOfficial.mode === "coming_soon" ? (
                                    <div className="rounded-control bg-surface-muted/70 px-3.5 py-2.5 text-caption text-ink-secondary">
                                        {t("adminPlugins.googleSharedNote")}
                                    </div>
                                ) : null}
                                <FormField
                                    label={t("adminPlugins.clientId")}
                                    htmlFor={activeProvider.idKey}
                                >
                                    <input
                                        id={activeProvider.idKey}
                                        className={formInputCls}
                                        type="text"
                                        autoComplete="off"
                                        spellCheck={false}
                                        maxLength={500}
                                        value={textValue(activeProvider.idKey)}
                                        disabled={pending}
                                        placeholder={t("adminPlugins.clientId")}
                                        onChange={(event) =>
                                            setDraft(
                                                activeProvider.idKey,
                                                event.target.value,
                                            )
                                        }
                                    />
                                </FormField>

                                <FormField
                                    label={t("adminPlugins.clientSecret")}
                                    htmlFor={activeProvider.secretKey}
                                >
                                    <PasswordInput
                                        id={activeProvider.secretKey}
                                        className={formInputCls}
                                        autoComplete="new-password"
                                        maxLength={500}
                                        value={textValue(
                                            activeProvider.secretKey,
                                        )}
                                        disabled={pending}
                                        placeholder={
                                            byKey[activeProvider.secretKey]
                                                ?.configured
                                                ? t("adminPlugins.secretKeep")
                                                : t("adminPlugins.secretEmpty")
                                        }
                                        onChange={(event) =>
                                            setDraft(
                                                activeProvider.secretKey,
                                                event.target.value,
                                            )
                                        }
                                    />
                                    {byKey[activeProvider.secretKey]
                                        ?.configured &&
                                    byKey[activeProvider.secretKey]
                                        ?.maskedValue ? (
                                        <div className="mt-1.5 flex items-center gap-2 text-micro text-ink-muted">
                                            <span>
                                                {t("adminPlugins.storedDigest")}
                                            </span>
                                            <code className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-ink-secondary">
                                                {
                                                    byKey[
                                                        activeProvider.secretKey
                                                    ].maskedValue
                                                }
                                            </code>
                                        </div>
                                    ) : null}
                                </FormField>

                                <div className="space-y-3 rounded-control border border-border-subtle bg-surface-muted/40 p-3.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-caption font-medium text-ink">
                                            {t("adminPlugins.register.title")}
                                        </span>
                                        <a
                                            href={activeProvider.console}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1 text-caption text-accent hover:underline"
                                        >
                                            <span>
                                                {t(
                                                    `adminPlugins.${activeProvider.id}.console`,
                                                )}
                                            </span>
                                            <ExternalLink
                                                className="h-3.5 w-3.5"
                                                aria-hidden="true"
                                            />
                                        </a>
                                    </div>
                                    <CopyRow
                                        label={t(
                                            "adminPlugins.register.callback",
                                        )}
                                        value={buildCallbackUrl(
                                            apiBase,
                                            activeProvider.id,
                                        )}
                                        disabled={
                                            !buildCallbackUrl(
                                                apiBase,
                                                activeProvider.id,
                                            )
                                        }
                                        onCopy={copy}
                                        copyLabel={t("common.copy")}
                                        emptyHint={t(
                                            "adminPlugins.register.needBase",
                                        )}
                                    />
                                    {activeProvider.extra ? (
                                        <CopyRow
                                            label={t(
                                                activeProvider.extra === "homepage"
                                                    ? "adminPlugins.register.homepage"
                                                    : "adminPlugins.register.jsOrigin",
                                            )}
                                            value={frontendOrigin}
                                            disabled={!frontendOrigin}
                                            onCopy={copy}
                                            copyLabel={t("common.copy")}
                                            emptyHint={t(
                                                "adminPlugins.register.needFrontend",
                                            )}
                                        />
                                    ) : null}
                                </div>

                                {activeProvider.id === "google" ? (
                                    <p className="text-micro text-ink-muted">
                                        {t("adminPlugins.google.testUsers")}
                                    </p>
                                ) : null}
                                {activeProvider.id === "notion" ? (
                                    <p className="text-micro text-ink-muted">
                                        {t("adminPlugins.notion.note")}
                                    </p>
                                ) : null}
                            </form>
                        ) : (
                            <div className="rounded-control border border-border-subtle bg-surface-muted/40 p-4 text-caption text-ink-secondary">
                                {editingOfficial.mode === "platform"
                                    ? t("adminPlugins.platformBuiltInHint")
                                    : t("adminPlugins.comingSoonAdminHint")}
                            </div>
                        )}
                    </div>
                ) : null}
            </Drawer>

            <Drawer
                isOpen={customFormOpen}
                onClose={() => !savingCustom && setCustomFormOpen(false)}
                title={
                    editingCustom
                        ? t("adminPlugins.editCustomPlugin")
                        : t("adminPlugins.addPlugin")
                }
                width="max-w-md"
                footer={
                    <div className="flex justify-end gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setCustomFormOpen(false)}
                            disabled={savingCustom}
                        >
                            {t("common.cancel")}
                        </Button>
                        <Button
                            type="submit"
                            form="admin-custom-plugin-form"
                            variant="ink"
                            size="sm"
                            loading={savingCustom}
                        >
                            {t("common.save")}
                        </Button>
                    </div>
                }
            >
                <form
                    id="admin-custom-plugin-form"
                    onSubmit={submitCustomPlugin}
                    className="space-y-4"
                >
                    <p className="rounded-control bg-accent/10 px-3 py-2 text-caption text-accent">
                        {t("adminPlugins.dinqorPublishHint")}
                    </p>
                    <FormField
                        label={t("workspace.pluginsPage.serverKey")}
                        htmlFor="admin-plugin-key"
                    >
                        <input
                            id="admin-plugin-key"
                            required
                            value={customForm.serverKey}
                            onChange={(event) =>
                                setCustomForm((prev) => ({
                                    ...prev,
                                    serverKey: event.target.value,
                                }))
                            }
                            placeholder="my-plugin"
                            className={formInputCls}
                        />
                    </FormField>
                    <FormField
                        label={t("workspace.pluginsPage.displayName")}
                        htmlFor="admin-plugin-name"
                    >
                        <input
                            id="admin-plugin-name"
                            required
                            value={customForm.displayName}
                            onChange={(event) =>
                                setCustomForm((prev) => ({
                                    ...prev,
                                    displayName: event.target.value,
                                }))
                            }
                            placeholder="Lyraora Plugin"
                            className={formInputCls}
                        />
                    </FormField>
                    <FormField
                        label={t("workspace.pluginsPage.endpointUrl")}
                        htmlFor="admin-plugin-url"
                    >
                        <input
                            id="admin-plugin-url"
                            type="url"
                            required
                            value={customForm.endpointUrl}
                            onChange={(event) =>
                                setCustomForm((prev) => ({
                                    ...prev,
                                    endpointUrl: event.target.value,
                                }))
                            }
                            placeholder="https://mcp.example.com/sse"
                            className={formInputCls}
                        />
                    </FormField>
                    <FormField
                        label={t("adminPlugins.headers")}
                        htmlFor="admin-plugin-headers"
                    >
                        <textarea
                            id="admin-plugin-headers"
                            rows={3}
                            value={customForm.headers}
                            onChange={(event) =>
                                setCustomForm((prev) => ({
                                    ...prev,
                                    headers: event.target.value,
                                }))
                            }
                            placeholder='{"Authorization": "Bearer ..."}'
                            className={`${formInputCls} font-mono`}
                        />
                    </FormField>
                    <label className="flex items-center gap-2 text-caption text-ink">
                        <input
                            type="checkbox"
                            checked={customForm.enabled}
                            onChange={(event) =>
                                setCustomForm((prev) => ({
                                    ...prev,
                                    enabled: event.target.checked,
                                }))
                            }
                        />
                        <span>{t("adminPlugins.enableImmediately")}</span>
                    </label>
                </form>
            </Drawer>

            <ConfirmModal
                isOpen={Boolean(pendingDelete)}
                onClose={() => !deleting && setPendingDelete(null)}
                onConfirm={confirmDeleteCustom}
                confirming={deleting}
                title={t("common.delete")}
                message={t("adminPlugins.deleteConfirm", {
                    name:
                        pendingDelete?.displayName ||
                        pendingDelete?.serverKey ||
                        "",
                })}
                confirmText={t("common.delete")}
                cancelText={t("common.cancel")}
                danger
            />
        </div>
    );
}
