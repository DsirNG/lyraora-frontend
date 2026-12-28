import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Wallet } from "lucide-react";
import Button from "@shared/ui/primitives/Button";
import ProviderModelsEditor from "./ProviderModelsEditor";
import ProviderPresetPicker from "./ProviderPresetPicker";
import ModelProbeButton from "./ModelProbeButton";
import Drawer from "@shared/ui/overlays/Drawer";
import FormField from "@shared/ui/forms/FormField";
import CustomSelect from "@shared/ui/forms/CustomSelect";
import PasswordInput from "@shared/ui/forms/PasswordInput";
import { formInputCls } from "@shared/ui/forms/formStyles";
import { useToast } from "@shared/hooks/useToast";
import { adminService } from "../services/adminService";

const BALANCE_PROVIDER_OPTIONS = [
    { value: "", labelKey: "admin.providers.balanceProviderNone" },
    { value: "NEW_API", labelKey: "admin.providers.balanceProviderNewApi" },
    { value: "DEEPSEEK", labelKey: "admin.providers.balanceProviderDeepseek" },
    { value: "OPENROUTER", labelKey: "admin.providers.balanceProviderOpenrouter" },
    { value: "MOONSHOT", labelKey: "admin.providers.balanceProviderMoonshot" },
    { value: "SILICONFLOW", labelKey: "admin.providers.balanceProviderSiliconflow" },
];

function formatMoney(amount, currency = "USD") {
    if (typeof amount !== "number" || !Number.isFinite(amount)) return "";
    const symbol = currency === "CNY" ? "¥" : "$";
    return `${symbol}${amount.toFixed(2)}`;
}

/**
 * 模型供应商新建/编辑弹窗。
 * apiKey 只进不出：编辑时留空表示保持原密钥不变。
 */
const ProviderFormModal = ({
    isOpen,
    provider,
    providers,
    onClose,
    onSaved,
}) => {
    const { t } = useTranslation();
    const toast = useToast();
    const [name, setName] = useState("");
    const [vendor, setVendor] = useState("");
    const [baseUrl, setBaseUrl] = useState("");
    const [apiKey, setApiKey] = useState("");
    const [balanceProvider, setBalanceProvider] = useState("");
    const [balanceToken, setBalanceToken] = useState("");
    const [clearBalanceToken, setClearBalanceToken] = useState(false);
    const [balanceUserId, setBalanceUserId] = useState("");
    const [testingBalance, setTestingBalance] = useState(false);
    const [balanceResult, setBalanceResult] = useState(null);
    const [description, setDescription] = useState("");
    const [enabled, setEnabled] = useState(true);
    const [priority, setPriority] = useState("0");
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState("");

    const [models, setModels] = useState([]);
    const [choosing, setChoosing] = useState(false);
    const savingRef = useRef(false);
    const close = () => {
        if (!savingRef.current) onClose();
    };
    const editing = Boolean(provider);

    useEffect(() => {
        if (!isOpen) return;
        setChoosing(!provider);
        setModels(provider?.models ?? []);
        if (provider) {
            setName(provider.name || "");
            setVendor(provider.vendor || "OPENAI_COMPATIBLE");
            setBaseUrl(provider.baseUrl || "");
            setApiKey("");
            setBalanceProvider(provider.balanceProvider || "");
            setBalanceToken("");
            setClearBalanceToken(false);
            setBalanceUserId(provider.balanceUserId || "");
            setDescription(provider.description || "");
            setEnabled(provider.enabled !== false);
            setPriority(String(provider.priority ?? 0));
        } else {
            setName("");
            setVendor("OPENAI_COMPATIBLE");
            setBaseUrl("");
            setApiKey("");
            setBalanceProvider("");
            setBalanceToken("");
            setClearBalanceToken(false);
            setBalanceUserId("");
            setDescription("");
            setEnabled(true);
            setPriority("0");
        }
        setBalanceResult(null);
        setFormError("");
    }, [isOpen, provider]);

    const handleTestBalance = async () => {
        if (testingBalance || !balanceProvider || !baseUrl.trim()) return;
        try {
            setTestingBalance(true);
            setBalanceResult(null);
            const res = await adminService.testProviderBalance(
                {
                    providerId: provider?.id,
                    baseUrl: baseUrl.trim().replace(/\/+$/, ""),
                    apiKey: apiKey.trim() || undefined,
                    balanceProvider,
                    balanceToken: balanceToken.trim() || undefined,
                    balanceUserId: balanceUserId.trim() || null,
                },
                { _silent: true },
            );
            setBalanceResult(res);
        } catch (err) {
            setBalanceResult({
                ok: false,
                message:
                    err?.response?.data?.message ||
                    t("admin.providers.balanceQueryFailed"),
            });
        } finally {
            setTestingBalance(false);
        }
    };

    const handleSubmit = async () => {
        if (savingRef.current) return;
        const trimmedName = name.trim();
        const trimmedBaseUrl = baseUrl.trim();
        const trimmedKey = apiKey.trim();
        if (!trimmedName || !trimmedBaseUrl) {
            setFormError(t("admin.providers.formRequired"));
            return;
        }
        if (!editing && !trimmedKey) {
            setFormError(t("admin.providers.formKeyRequired"));
            return;
        }
        const nameTaken = providers?.some(
            (p) =>
                p.name?.toLowerCase() === trimmedName.toLowerCase() &&
                p.id !== provider?.id,
        );
        if (nameTaken) {
            setFormError(t("admin.providers.nameTaken"));
            return;
        }
        const payload = {
            models,
            name: trimmedName,
            vendor: vendor.trim() || "OPENAI_COMPATIBLE",
            baseUrl: trimmedBaseUrl.replace(/\/+$/, ""),
            apiKey: editing && !trimmedKey ? null : trimmedKey,
            balanceProvider: balanceProvider || null,
            balanceToken: balanceToken.trim() || null,
            clearBalanceToken: Boolean(editing && clearBalanceToken && !balanceToken.trim()),
            balanceUserId: balanceUserId.trim() || null,
            description: description.trim() || null,
            enabled,
            priority: Number(priority) || 0,
        };
        try {
            savingRef.current = true;
            setSaving(true);
            if (editing) {
                await adminService.updateProvider(provider.id, payload);
                toast.success(t("admin.providers.updated"));
            } else {
                await adminService.createProvider(payload);
                toast.success(t("admin.providers.created"));
            }
            onClose();
            onSaved?.();
        } catch (err) {
            setFormError(
                err?.response?.data?.message || t("admin.providers.saveFailed"),
            );
        } finally {
            savingRef.current = false;
            setSaving(false);
        }
    };

    const footer = choosing ? (
        <Button variant="ghost" onClick={close}>
            {t("common.cancel")}
        </Button>
    ) : (
        <>
            <Button variant="ghost" onClick={close} disabled={saving}>
                {t("common.cancel")}
            </Button>
            <Button variant="ink" onClick={handleSubmit} loading={saving}>
                {editing ? t("common.save") : t("admin.providers.create")}
            </Button>
        </>
    );

    return (
        <Drawer
            isOpen={isOpen}
            onClose={close}
            title={
                editing
                    ? t("admin.providers.editTitle")
                    : t("admin.providers.createTitle")
            }
            description={choosing ? undefined : t("admin.providers.setupHint")}
            width="max-w-2xl"
            footer={footer}
        >
            {choosing ? (
                <ProviderPresetPicker
                    onSelect={(preset) => {
                        setName(preset.name);
                        setBaseUrl(preset.baseUrl);
                        setVendor("OPENAI_COMPATIBLE");
                        setApiKey("");
                        setModels([]);
                        setChoosing(false);
                    }}
                />
            ) : (
                <fieldset disabled={saving} className="min-w-0 space-y-4">
                    {!editing && (
                        <div className="flex items-center justify-between rounded-card border border-border-subtle bg-surface p-3.5">
                            <div className="text-body font-semibold text-ink">
                                {name || t("admin.providers.custom")}
                            </div>
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setChoosing(true)}
                            >
                                {t("admin.providers.changePreset")}
                            </Button>
                        </div>
                    )}
                    <FormField
                        label={t("admin.providers.name")}
                        htmlFor="admin-provider-name"
                    >
                        <input
                            id="admin-provider-name"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder={t("admin.providers.namePlaceholder")}
                            className={formInputCls}
                        />
                    </FormField>

                    <FormField
                        label={t("admin.providers.baseUrl")}
                        htmlFor="admin-provider-base-url"
                    >
                        <input
                            id="admin-provider-base-url"
                            value={baseUrl}
                            onChange={(e) => setBaseUrl(e.target.value)}
                            placeholder="https://api.example.com/v1"
                            className={formInputCls}
                        />
                    </FormField>

                    <FormField
                        label={t("admin.providers.apiKey")}
                        hint={
                            editing
                                ? t("admin.providers.apiKeyHint")
                                : undefined
                        }
                        htmlFor="admin-provider-api-key"
                    >
                        <PasswordInput
                            id="admin-provider-api-key"
                            value={apiKey}
                            onChange={(e) => setApiKey(e.target.value)}
                            maskedHint={editing ? provider?.apiKeyHint : null}
                            placeholder={
                                editing
                                    ? t("admin.providers.apiKeyEditPlaceholder")
                                    : t("admin.providers.apiKeyPlaceholder")
                            }
                            spellCheck={false}
                            autoComplete="new-password"
                        />
                    </FormField>

                    <ModelProbeButton
                        active={isOpen}
                        label={t("admin.probe.provider")}
                        disabled={
                            saving ||
                            !baseUrl.trim() ||
                            (!apiKey.trim() && !provider?.apiKeyConfigured)
                        }
                        payload={{
                            providerId: provider?.id,
                            baseUrl: baseUrl.trim(),
                            apiKey: apiKey.trim() || undefined,
                        }}
                    />
                    <ProviderModelsEditor
                        key={`${isOpen}:${provider?.id ?? "new"}:${baseUrl}:${apiKey}`}
                        payload={{
                            providerId: provider?.id,
                            baseUrl: baseUrl.trim(),
                            apiKey: apiKey.trim() || undefined,
                        }}
                        models={models}
                        onChange={setModels}
                        disabled={
                            saving ||
                            !baseUrl.trim() ||
                            (!apiKey.trim() && !provider?.apiKeyConfigured)
                        }
                    />
                    <div className="space-y-3 rounded-card border border-border p-4">
                        <div className="flex items-center gap-2 text-body font-semibold text-ink">
                            <Wallet className="h-4 w-4 text-ink-muted" />
                            <span>{t("admin.providers.balanceSection")}</span>
                        </div>
                        <FormField
                            label={t("admin.providers.balanceProvider")}
                            htmlFor="admin-provider-balance-provider"
                        >
                            <CustomSelect
                                id="admin-provider-balance-provider"
                                portal
                                value={balanceProvider}
                                onChange={(val) => {
                                    setBalanceProvider(val);
                                    setBalanceResult(null);
                                }}
                                options={BALANCE_PROVIDER_OPTIONS.map((opt) => ({
                                    value: opt.value,
                                    label: t(opt.labelKey),
                                }))}
                            />
                        </FormField>

                        {balanceProvider === "NEW_API" && (
                            <>
                                <FormField
                                    label={t("admin.providers.balanceToken")}
                                    hint={t("admin.providers.balanceTokenHint")}
                                    htmlFor="admin-provider-balance-token"
                                >
                                    <PasswordInput
                                        id="admin-provider-balance-token"
                                        value={balanceToken}
                                        onChange={(e) => {
                                            setBalanceToken(e.target.value);
                                            if (e.target.value) setClearBalanceToken(false);
                                        }}
                                        maskedHint={
                                            editing && !clearBalanceToken
                                                ? provider?.balanceTokenHint
                                                : null
                                        }
                                        placeholder={
                                            editing && provider?.balanceTokenConfigured && !clearBalanceToken
                                                ? t("admin.providers.balanceTokenEditPlaceholder")
                                                : t("admin.providers.balanceTokenPlaceholder")
                                        }
                                        spellCheck={false}
                                        autoComplete="new-password"
                                    />
                                </FormField>
                                {editing && provider?.balanceTokenConfigured && (
                                    <label className="flex cursor-pointer items-center gap-2 text-caption text-ink-muted">
                                        <input
                                            type="checkbox"
                                            checked={clearBalanceToken}
                                            onChange={(e) => {
                                                setClearBalanceToken(e.target.checked);
                                                if (e.target.checked) setBalanceToken("");
                                            }}
                                            className="h-4 w-4 rounded border-border accent-ink"
                                        />
                                        {t("admin.providers.balanceTokenClear")}
                                    </label>
                                )}
                                <FormField
                                    label={t("admin.providers.balanceUserId")}
                                    htmlFor="admin-provider-balance-user-id"
                                >
                                    <input
                                        id="admin-provider-balance-user-id"
                                        value={balanceUserId}
                                        onChange={(e) => setBalanceUserId(e.target.value)}
                                        placeholder={t("admin.providers.balanceUserIdPlaceholder")}
                                        className={formInputCls}
                                    />
                                </FormField>
                            </>
                        )}

                        {balanceProvider && (
                            <div className="space-y-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    icon={Wallet}
                                    loading={testingBalance}
                                    disabled={saving || !baseUrl.trim()}
                                    onClick={handleTestBalance}
                                >
                                    {t("admin.providers.balanceTest")}
                                </Button>
                                {balanceResult && (
                                    <div
                                        className={`rounded-control border px-3 py-2 text-caption ${
                                            balanceResult.ok
                                                ? "border-success-soft bg-success-soft/40 text-success-fg"
                                                : "border-danger/30 bg-danger/5 text-danger"
                                        }`}
                                    >
                                        {balanceResult.ok ? (
                                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                                <span className="font-semibold">
                                                    {balanceResult.unlimited
                                                        ? t("admin.providers.balanceUnlimited")
                                                        : t("admin.providers.balanceRemaining", {
                                                              amount: formatMoney(
                                                                  balanceResult.remaining,
                                                                  balanceResult.currency,
                                                              ),
                                                          })}
                                                </span>
                                                {typeof balanceResult.used === "number" && (
                                                    <span>
                                                        {t("admin.providers.balanceUsed", {
                                                            amount: formatMoney(
                                                                balanceResult.used,
                                                                balanceResult.currency,
                                                            ),
                                                        })}
                                                    </span>
                                                )}
                                                {typeof balanceResult.requestCount === "number" && (
                                                    <span>
                                                        {t("admin.providers.balanceRequests", {
                                                            count: balanceResult.requestCount.toLocaleString(),
                                                        })}
                                                    </span>
                                                )}
                                            </div>
                                        ) : (
                                            <span>
                                                {balanceResult.message ||
                                                    t("admin.providers.balanceQueryFailed")}
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    <FormField
                        label={t("admin.providers.description")}
                        htmlFor="admin-provider-description"
                    >
                        <textarea
                            id="admin-provider-description"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            rows={2}
                            className={`${formInputCls} resize-none`}
                        />
                    </FormField>

                    <details className="rounded-card border border-border p-4">
                        <summary className="cursor-pointer text-body font-semibold">
                            {t("admin.providers.advanced")}
                        </summary>
                        <FormField
                            label={t("admin.providers.vendor")}
                            htmlFor="admin-provider-vendor"
                        >
                            <input
                                id="admin-provider-vendor"
                                value={vendor}
                                onChange={(e) => setVendor(e.target.value)}
                                placeholder="OPENAI_COMPATIBLE"
                                className={formInputCls}
                            />
                        </FormField>

                        <div className="mt-4 flex flex-wrap gap-4">
                            <label className="flex cursor-pointer items-center gap-2 text-caption font-medium text-ink-muted">
                                <input
                                    type="checkbox"
                                    checked={enabled}
                                    onChange={(e) =>
                                        setEnabled(e.target.checked)
                                    }
                                    className="h-4 w-4 rounded border-border accent-ink"
                                />
                                {t("admin.providers.enabled")}
                            </label>
                            <label className="flex items-center gap-2 text-caption font-medium text-ink-muted">
                                <span>{t("admin.providers.priority")}</span>
                                <input
                                    type="number"
                                    min="0"
                                    value={priority}
                                    onChange={(e) =>
                                        setPriority(e.target.value)
                                    }
                                    className={`${formInputCls} max-w-24`}
                                />
                            </label>
                        </div>
                    </details>
                    {formError && (
                        <p className="text-caption font-medium text-danger">
                            {formError}
                        </p>
                    )}
                </fieldset>
            )}
        </Drawer>
    );
};

export default ProviderFormModal;
