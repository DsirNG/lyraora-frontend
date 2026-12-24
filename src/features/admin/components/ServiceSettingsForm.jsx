import { Link } from "react-router-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "@shared/ui/primitives/Button";
import CustomSelect from "@shared/ui/forms/CustomSelect";
import FormField from "@shared/ui/forms/FormField";
import PasswordInput from "@shared/ui/forms/PasswordInput";
import Modal from "@shared/ui/overlays/Modal";
import LoadingSpinner from "@shared/ui/feedback/LoadingSpinner";
import SettingsNavigationGuard from "./SettingsNavigationGuard";
import { formInputCls } from "@shared/ui/forms/formStyles";
import { useAdminResource } from "../hooks/useAdminResource";
import { adminService } from "../services/adminService";
import { LoadError } from "../components/OperationsUI";
import DocumentServiceTests from "../components/DocumentServiceTests";
import CodeSandboxServiceTests from "../components/CodeSandboxServiceTests";
import SmsProviderTests from "../components/SmsProviderTests";

const ignoreDirty = () => {};
const storageConnectionKeys = ["STORAGE_SERVICE_URL", "STORAGE_SERVICE_TOKEN"];
const sharedGroups = {
    storage: key => key.startsWith("ALIYUN_OSS_"),
    mail: key => ["MAIL_FROM", "RESEND_API_KEY"].includes(key),
};

export default function ServiceSettingsForm({
    owner,
    section = "runtime",
    onDirty = ignoreDirty,
}) {
    const { t } = useTranslation();
    const settingsOwner =
        owner === "document-service" || owner === "code-sandbox"
            ? "agent"
            : owner;
    const params = useMemo(
        () => ({ owner: settingsOwner, section }),
        [settingsOwner, section],
    );
    const resource = useAdminResource(adminService.getServiceSettings, params);
    const [values, setValues] = useState({});
    const [reset, setReset] = useState([]);
    const [pending, setPending] = useState(false);
    const [syncing, setSyncing] = useState(false);
    const [notice, setNotice] = useState("");
    const [syncSummary, setSyncSummary] = useState(null);
    const [storageMode, setStorageMode] = useState(null);
    const [sharedMode, setSharedMode] = useState(null);
    const [revealTarget, setRevealTarget] = useState(null);
    const [revealPassword, setRevealPassword] = useState("");
    const [revealedValue, setRevealedValue] = useState(null);
    const [revealPending, setRevealPending] = useState(false);
    const [revealError, setRevealError] = useState("");
    const [revealCopied, setRevealCopied] = useState("");
    const revealLock = useRef(false);
    const lock = useRef(false),
        lifetime = useRef(null);
    const dirty = Object.keys(values).length > 0 || reset.length > 0;
    useEffect(() => onDirty(dirty), [dirty, onDirty]);
    useEffect(() => {
        const controller = new AbortController();
        lifetime.current = controller;
        return () => controller.abort();
    }, []);
    const change = (key, value) => {
        setValues((previous) => ({ ...previous, [key]: value }));
        setReset((previous) => previous.filter((item) => item !== key));
        setNotice("");
    };
    const restore = (key) => {
        setValues((previous) => {
            const next = { ...previous };
            delete next[key];
            return next;
        });
        setReset((previous) => [
            ...previous.filter((item) => item !== key),
            key,
        ]);
        setNotice("");
    };
    const discard = () => {
        if (lock.current) return;
        setValues({});
        setReset([]);
        setStorageMode(null);
        setSharedMode(null);
        setNotice("");
        resource.reload();
    };
    const save = async (event) => {
        event.preventDefault();
        if (lock.current || !dirty || !resource.data || resource.loading || !resource.data.enabled || !resource.data.encryptionReady) return;
        lock.current = true;
        setPending(true);
        setNotice("");
        setSyncSummary(null);
        const signal = lifetime.current.signal;
        try {
            const response = await adminService.saveServiceSettings(
                settingsOwner,
                section,
                { revision: resource.data.revision, values, reset },
                { signal, _silent: true },
            );
            if (signal.aborted) return;
            setValues({});
            setReset([]);
            setStorageMode(null);
            setSharedMode(null);
            setNotice("saved");
            if (response?.syncResults) {
                setSyncSummary(response.syncResults);
            }
            resource.reload();
        } catch (error) {
            if (!signal.aborted)
                setNotice(
                    error?.response?.status === 409 ? "conflict" : "saveFailed",
                );
        } finally {
            lock.current = false;
            if (!signal.aborted) setPending(false);
        }
    };
    const manualSync = async () => {
        if (lock.current || syncing) return;
        lock.current = true;
        setSyncing(true);
        setNotice("");
        const signal = lifetime.current.signal;
        try {
            const result = await adminService.syncSharedRuntimeSettings({
                signal,
                _silent: true,
            });
            if (signal.aborted) return;
            if (result?.syncResults) setSyncSummary(result.syncResults);
            setNotice("synced");
        } catch {
            if (!signal.aborted) setNotice("syncFailed");
        } finally {
            lock.current = false;
            if (!signal.aborted) setSyncing(false);
        }
    };
    const openReveal = (key, label) => {
        setRevealTarget({ key, label });
        setRevealPassword("");
        setRevealedValue(null);
        setRevealError("");
        setRevealCopied("");
    };
    const closeReveal = () => {
        if (revealLock.current) return;
        setRevealTarget(null);
        setRevealPassword("");
        setRevealedValue(null);
        setRevealError("");
        setRevealCopied("");
    };
    const submitReveal = async (event) => {
        event.preventDefault();
        if (revealLock.current || !revealTarget || !revealPassword) return;
        revealLock.current = true;
        setRevealPending(true);
        setRevealError("");
        setRevealCopied("");
        const signal = lifetime.current.signal;
        try {
            const response = await adminService.revealServiceSecret(
                settingsOwner,
                { key: revealTarget.key, password: revealPassword },
                { signal, _silent: true },
            );
            if (signal.aborted) return;
            setRevealedValue(response?.value ?? "");
            setRevealPassword("");
        } catch (error) {
            if (!signal.aborted) {
                setRevealError(error?.response?.data?.message || t("admin.runtime.revealFailed"));
            }
        } finally {
            revealLock.current = false;
            if (!signal.aborted) setRevealPending(false);
        }
    };
    const copyRevealed = async () => {
        if (!revealedValue) return;
        try {
            await navigator.clipboard.writeText(revealedValue);
            setRevealCopied("copied");
        } catch {
            setRevealCopied("failed");
        }
    };
    if (!resource.data && resource.loading)
        return <LoadingSpinner fullScreen />;
    if (!resource.data) return <LoadError reload={resource.reload} />;
    const data = resource.data;
    const hasStorageChoice = owner !== "shared" && (section === "runtime" || section === "all") && !!data.storageConnection;
    const connectionMode = storageMode ?? data.storageConnection?.mode;
    const sharedFields = owner !== "shared" && sharedGroups[section]
        ? data.fields.filter(field => sharedGroups[section](field.key)) : [];
    const sharedKeys = sharedFields.map(field => field.key);
    const sharedGroupMode = sharedMode ?? (sharedFields.some(field => field.source === "admin") ? "local" : "shared");
    const chooseSharedGroup = (mode) => {
        setSharedMode(mode);
        setNotice("");
        setValues(previous => Object.fromEntries(Object.entries(previous).filter(([key]) => !sharedKeys.includes(key))));
        setReset(previous => [...previous.filter(key => !sharedKeys.includes(key)), ...(mode === "shared" ? sharedKeys : [])]);
    };
    const chooseStorage = (mode) => {
        setStorageMode(mode);
        setNotice("");
        setValues(previous => {
            const next = { ...previous };
            for (const key of storageConnectionKeys) delete next[key];
            if (mode === "local" && data.storageConnection.mode !== "local") {
                next.STORAGE_SERVICE_URL = data.fields.find(field => field.key === "STORAGE_SERVICE_URL")?.value ?? "";
                next.STORAGE_SERVICE_TOKEN = "";
            }
            return next;
        });
        setReset(previous => [
            ...previous.filter(key => !storageConnectionKeys.includes(key)),
            ...(mode === "shared" ? storageConnectionKeys : []),
        ]);
    };
    return (
        <form onSubmit={save} className="space-y-5">
            <SettingsNavigationGuard
                dirty={dirty}
                pending={pending || syncing}
            />
            {/* Compact metadata banner */}
            <div className="rounded-card border border-border-subtle bg-surface px-4 py-3.5 text-caption text-ink-muted">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-ink-secondary">
                        {t(
                            section === "runtime"
                                ? "admin.settings.runtimeHint"
                                : `admin.settings.hints.${section}`,
                        )}
                    </span>
                    <div className="flex flex-wrap items-center gap-2 text-micro">
                        <span className="rounded-full bg-surface-muted px-2.5 py-0.5 font-medium tabular-nums text-ink-secondary">
                            {t("admin.runtime.revision", {
                                revision: data.revision,
                            })}
                        </span>
                        {data.sharedRevision > 0 &&
                            owner !== "shared" &&
                            owner !== "gateway" && (
                                <span className="rounded-full bg-surface-muted px-2.5 py-0.5 font-medium tabular-nums text-ink-muted">
                                    {t("admin.runtime.sharedRevision", {
                                        revision: data.sharedRevision,
                                    })}
                                </span>
                            )}
                    </div>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-micro text-ink-faint">
                    <span>{t("admin.settings.preserved")}</span>
                    {(section === "billing" || (section === "all" && owner === "core")) && (
                        <span>{t("admin.runtime.units")}</span>
                    )}
                </div>
                {owner === "shared" && (
                    <div className="mt-1.5 space-y-2 text-micro font-medium text-ink-secondary">
                        {t("admin.runtime.sharedHint")}
                        <div className="flex flex-wrap gap-4">
                            <Link to="/admin/services?view=config&owner=shared&section=all" className="underline underline-offset-4">{t("admin.settings.titles.all")}</Link>
                            <Link to="/admin/services?view=config&owner=shared&section=runtime" className="underline underline-offset-4">{t("admin.runtime.storageConnectionSource")}</Link>
                            <Link to="/admin/services?view=config&owner=shared&section=storage" className="underline underline-offset-4">{t("admin.settings.titles.storage")}</Link>
                            <Link to="/admin/services?view=config&owner=shared&section=mail" className="underline underline-offset-4">{t("admin.settings.titles.mail")}</Link>
                        </div>
                    </div>
                )}
                {syncSummary && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                        {Object.entries(syncSummary).map(([svc, state]) => (
                            <span
                                key={svc}
                                className={`inline-flex rounded-full px-2.5 py-0.5 text-micro font-medium ${
                                    state === "ok"
                                        ? "bg-success-soft text-success-fg"
                                        : "bg-warning-soft text-warning-fg"
                                }`}
                            >
                                {t(`admin.runtime.owners.${svc}`)}:{" "}
                                {t(`admin.runtime.syncState.${state}`)}
                            </span>
                        ))}
                    </div>
                )}
                {(!data.enabled || !data.encryptionReady) && (
                    <div
                        role="alert"
                        className="mt-2 font-medium text-danger-fg"
                    >
                        {t("admin.runtime.unavailable")}
                    </div>
                )}
            </div>

            {owner === "document-service" && (section === "runtime" || section === "all") && (
                <DocumentServiceTests
                    disabled={dirty || pending || resource.loading}
                />
            )}
            {owner === "code-sandbox" && (section === "runtime" || section === "all") && (
                <CodeSandboxServiceTests
                    disabled={dirty || pending || resource.loading}
                />
            )}
            {owner === "sms" && (section === "runtime" || section === "all") && (
                <SmsProviderTests
                    disabled={dirty || pending || resource.loading}
                    fields={data.fields}
                />
            )}
            {data.fields.length === 0 && (
                <p role="status" className="text-caption text-ink-muted">
                    {t("admin.settings.empty")}
                </p>
            )}
            {data.fields.some(field => field.key === "ALIYUN_PNVS_ACCESS_KEY_ID") && <div className="rounded-card border border-border bg-surface p-4"><Link to="/admin/cloud-credentials" className="text-body text-ink underline underline-offset-4">{t("cloudCredentials.manage")}</Link><p className="mt-2 text-caption text-ink-muted">{t("cloudCredentials.legacyHint")}</p></div>}
            {hasStorageChoice && (
                <div className="space-y-3 rounded-card border border-border bg-surface p-4">
                    <FormField label={t("admin.runtime.storageConnectionSource")} htmlFor="storage-connection-source">
                        <CustomSelect
                            id="storage-connection-source"
                            placeholder={t("admin.runtime.storageConnectionSource")}
                            aria-label={t("admin.runtime.storageConnectionSource")}
                            value={connectionMode}
                            disabled={pending || syncing}
                            onChange={chooseStorage}
                            options={[
                                { value: "shared", label: t("admin.runtime.storageUseShared") },
                                { value: "local", label: t("admin.runtime.storageUseLocal") },
                            ]}
                        />
                    </FormField>
                    <p className="text-caption text-ink-muted">{t("admin.runtime.storageConnectionHint")}</p>
                    {connectionMode === "shared" && <p role="status" className="text-caption text-ink-secondary">{t(data.storageConnection.sharedConfigured ? "admin.runtime.storageSharedReady" : "admin.runtime.storageSharedMissing")}</p>}
                    <Link to="/admin/services?view=config&owner=shared" className="text-caption text-ink underline underline-offset-4">{t("admin.runtime.storageManageShared")}</Link>
                </div>
            )}
            {sharedFields.length > 0 && (
                <div className="space-y-3 rounded-card border border-border bg-surface p-4">
                    <FormField label={t("admin.runtime.sharedConfigSource")} htmlFor="shared-config-source">
                        <CustomSelect id="shared-config-source" aria-label={t("admin.runtime.sharedConfigSource")}
                            placeholder={t("admin.runtime.sharedConfigSource")}
                            value={sharedGroupMode} disabled={pending || syncing} onChange={chooseSharedGroup}
                            options={[
                                { value: "shared", label: t("admin.runtime.storageUseShared") },
                                { value: "local", label: t("admin.runtime.storageUseLocal") },
                            ]} />
                    </FormField>
                    <p className="text-caption text-ink-muted">{t("admin.runtime.sharedConfigHint")}</p>
                    <Link to={`/admin/${section === "mail" ? "mail-settings" : "storage-compatibility"}?owner=shared`} className="text-caption text-ink underline underline-offset-4">{t("admin.runtime.storageManageShared")}</Link>
                </div>
            )}
            {/* Grouped horizontal settings rows (replaces individual stacked cards) */}
            <div className="divide-y divide-border-subtle overflow-hidden rounded-card border border-border bg-surface-elevated shadow-subtle">
                {data.fields
                    .filter(field => !(hasStorageChoice && connectionMode === "shared" && storageConnectionKeys.includes(field.key)))
                    .filter(field => !(sharedGroupMode === "shared" && sharedKeys.includes(field.key)))
                    .filter(field => !["ALIYUN_PNVS_ACCESS_KEY_ID", "ALIYUN_PNVS_ACCESS_KEY_SECRET"].includes(field.key))
                    .filter((field) => {
                        if (owner === "document-service") return field.key.startsWith("DOCUMENT_CONVERTER_");
                        if (owner === "code-sandbox") return field.key.startsWith("CODE_SANDBOX_");
                        return !field.key.startsWith("DOCUMENT_CONVERTER_") && !field.key.startsWith("CODE_SANDBOX_");
                    })
                    .map((field) => {
                        const value = Object.hasOwn(values, field.key)
                            ? values[field.key]
                            : field.value;
                        const isReset = reset.includes(field.key);
                        const isDraft = Object.hasOwn(values, field.key);
                        const sourceKey = isReset
                            ? "reset"
                            : isDraft
                              ? "draft"
                              : field.source === "environment" ? "unconfigured" : field.source;
                        const label = t(`admin.runtimeFields.${field.key}`);
                        return (
                            <div
                                key={field.key}
                                className={`grid min-w-0 gap-4 px-5 py-4 transition-colors duration-150 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:items-start ${
                                    isDraft || isReset
                                        ? "bg-brand-soft/30"
                                        : "hover:bg-surface-hover/50"
                                }`}
                            >
                                {/* Left: Label, env key, source pill, quick reset/clear actions */}
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <label
                                            htmlFor={field.key}
                                            className="text-body font-medium text-ink"
                                        >
                                            {label}
                                        </label>
                                        <span
                                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                                isDraft
                                                    ? "bg-brand-soft text-brand-fg"
                                                    : isReset
                                                      ? "bg-warning-soft text-warning-fg"
                                                      : "bg-surface-muted text-ink-muted"
                                            }`}
                                        >
                                            {t(
                                                `admin.runtime.source.${sourceKey}`,
                                            )}
                                        </span>
                                        {section === "all" && field.section && (
                                            <span className="rounded-full border border-border-subtle bg-surface px-2 py-0.5 text-[11px] text-ink-faint">
                                                {t(`admin.settings.titles.${field.section}`)}
                                            </span>
                                        )}
                                    </div>
                                    {["all", "runtime", "storage", "models"].includes(
                                        section,
                                    ) && (
                                        <div className="mt-1 break-all font-mono text-micro text-ink-faint">
                                            {field.key}
                                        </div>
                                    )}
                                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                                        {field.type === "secret" && (
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="xs"
                                                disabled={pending}
                                                onClick={() =>
                                                    change(field.key, "")
                                                }
                                            >
                                                {t("admin.runtime.clearSecret")}
                                            </Button>
                                        )}
                                        {field.type === "secret" && field.configured && (
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="xs"
                                                disabled={pending}
                                                onClick={() =>
                                                    openReveal(field.key, label)
                                                }
                                            >
                                                {t("admin.runtime.revealSecret")}
                                            </Button>
                                        )}
                                        {!(hasStorageChoice && storageConnectionKeys.includes(field.key)) && (field.source === "admin" ||
                                            isDraft ||
                                            isReset) && (
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="xs"
                                                disabled={pending || isReset}
                                                onClick={() =>
                                                    restore(field.key)
                                                }
                                            >
                                                {t("admin.runtime.restore")}
                                            </Button>
                                        )}
                                    </div>
                                </div>

                                {/* Right: Control */}
                                <div className="min-w-0">
                                    <FormField htmlFor={field.key}>
                                        {field.type === "boolean" ? (
                                            <CustomSelect
                                                id={field.key}
                                                value={value || "false"}
                                                disabled={pending || isReset}
                                                options={[
                                                    {
                                                        value: "true",
                                                        label: t(
                                                            "admin.runtime.on",
                                                        ),
                                                    },
                                                    {
                                                        value: "false",
                                                        label: t(
                                                            "admin.runtime.off",
                                                        ),
                                                    },
                                                ]}
                                                onChange={(next) =>
                                                    change(field.key, next)
                                                }
                                                aria-label={label}
                                            />
                                        ) : field.type === "json" ? (
                                            <textarea
                                                id={field.key}
                                                aria-label={label}
                                                className={`${formInputCls} min-h-28 resize-y font-mono text-caption`}
                                                value={value}
                                                disabled={pending || isReset}
                                                maxLength={16000}
                                                onChange={(event) =>
                                                    change(
                                                        field.key,
                                                        event.target.value,
                                                    )
                                                }
                                            />
                                        ) : field.type === "secret" ? (
                                            <PasswordInput
                                                id={field.key}
                                                aria-label={label}
                                                autoComplete="new-password"
                                                spellCheck={false}
                                                maxLength={8000}
                                                value={value}
                                                disabled={pending || isReset}
                                                maskedHint={
                                                    !isReset && !isDraft
                                                        ? field.maskedValue
                                                        : null
                                                }
                                                placeholder={t(
                                                    field.configured
                                                        ? "admin.runtime.keepSecret"
                                                        : "admin.runtime.noSecret",
                                                )}
                                                onChange={(event) =>
                                                    change(
                                                        field.key,
                                                        event.target.value,
                                                    )
                                                }
                                            />
                                        ) : (
                                            <input
                                                id={field.key}
                                                aria-label={label}
                                                className={formInputCls}
                                                type={
                                                    field.type === "integer"
                                                        ? "number"
                                                        : "text"
                                                }
                                                autoComplete="off"
                                                min={field.min}
                                                max={field.max}
                                                maxLength={8000}
                                                value={value}
                                                disabled={pending || isReset}
                                                onChange={(event) =>
                                                    change(
                                                        field.key,
                                                        event.target.value,
                                                    )
                                                }
                                            />
                                        )}
                                    </FormField>
                                </div>
                            </div>
                        );
                    })}
            </div>

            {/* Sticky action footer bar */}
            <div className="sticky bottom-0 flex flex-wrap items-center gap-2.5 border-t border-border-subtle bg-canvas/95 py-3.5 backdrop-blur-sm">
                <Button
                    type="submit"
                    loading={pending}
                    disabled={
                        !dirty ||
                        resource.loading ||
                        !data.encryptionReady ||
                        !data.enabled
                    }
                >
                    {t("admin.runtime.save")}
                </Button>
                <Button
                    type="button"
                    variant="outline"
                    disabled={pending || syncing}
                    onClick={discard}
                >
                    {t("admin.runtime.discard")}
                </Button>
                {owner === "shared" && (
                    <Button
                        type="button"
                        variant="outline"
                        loading={syncing}
                        disabled={
                            pending ||
                            dirty ||
                            !data.encryptionReady ||
                            !data.enabled
                        }
                        onClick={manualSync}
                    >
                        {t("admin.runtime.syncAll")}
                    </Button>
                )}
                {notice && (
                    <span
                        role="status"
                        className={`text-caption font-medium ${
                            notice === "conflict" ||
                            notice === "saveFailed" ||
                            notice === "syncFailed"
                                ? "text-danger-fg"
                                : "text-success-fg"
                        }`}
                    >
                        {t(`admin.runtime.${notice}`)}
                    </span>
                )}
            </div>
            <Modal
                isOpen={Boolean(revealTarget)}
                onClose={closeReveal}
                title={t("admin.runtime.revealTitle", {
                    name: revealTarget?.label || revealTarget?.key || "",
                })}
                width="max-w-lg"
                height={360}
                hideCloseButton={revealPending}
                closeOnOutsideClick={!revealPending}
                footer={
                    revealedValue === null ? (
                        <>
                            <Button
                                variant="ghost"
                                disabled={revealPending}
                                onClick={closeReveal}
                            >
                                {t("admin.runtime.revealClose")}
                            </Button>
                            <Button
                                type="button"
                                loading={revealPending}
                                disabled={!revealPassword}
                                onClick={submitReveal}
                            >
                                {t("admin.runtime.revealSubmit")}
                            </Button>
                        </>
                    ) : (
                        <>
                            <Button variant="outline" onClick={copyRevealed}>
                                {t(
                                    revealCopied === "copied"
                                        ? "admin.runtime.revealCopied"
                                        : "admin.runtime.revealCopy",
                                )}
                            </Button>
                            <Button onClick={closeReveal}>
                                {t("admin.runtime.revealClose")}
                            </Button>
                        </>
                    )
                }
            >
                {revealTarget && (
                    <div className="space-y-4">
                        <div className="text-caption text-ink-muted">
                            {t("admin.runtime.revealHint")}
                        </div>
                        <div className="break-all font-mono text-micro text-ink-faint">
                            {revealTarget.key}
                        </div>
                        {revealedValue === null ? (
                            <FormField
                                label={t("admin.runtime.revealPassword")}
                                htmlFor="reveal-admin-password"
                            >
                                <PasswordInput
                                    id="reveal-admin-password"
                                    autoComplete="current-password"
                                    value={revealPassword}
                                    disabled={revealPending}
                                    placeholder={t(
                                        "admin.runtime.revealPasswordPlaceholder",
                                    )}
                                    onChange={(event) => {
                                        setRevealPassword(event.target.value);
                                        setRevealError("");
                                    }}
                                    onKeyDown={(event) => {
                                        if (event.key === "Enter") {
                                            void submitReveal(event);
                                        }
                                    }}
                                />
                            </FormField>
                        ) : (
                            <FormField
                                label={t("admin.runtime.revealValue")}
                                htmlFor="revealed-secret-value"
                            >
                                <PasswordInput
                                    id="revealed-secret-value"
                                    readOnly
                                    value={revealedValue}
                                />
                            </FormField>
                        )}
                        {revealError && (
                            <div role="alert" className="text-body text-danger-fg">
                                {revealError}
                            </div>
                        )}
                        {revealCopied === "failed" && (
                            <div role="alert" className="text-caption text-danger-fg">
                                {t("admin.runtime.revealCopyFailed")}
                            </div>
                        )}
                    </div>
                )}
            </Modal>
        </form>
    );
}
