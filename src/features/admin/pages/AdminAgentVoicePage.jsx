import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "@shared/ui/primitives/Button";
import PageSkeleton from "@shared/ui/feedback/PageSkeleton";
import FormField from "@shared/ui/forms/FormField";
import PasswordInput from "@shared/ui/forms/PasswordInput";
import CustomSelect from "@shared/ui/forms/CustomSelect";
import { formInputCls } from "@shared/ui/forms/formStyles";
import { useToast } from "@shared/hooks/useToast";
import { adminService } from "../services/adminService";
import { LoadError, OperationsHeader } from "../components/OperationsUI";

const VOICE_LABEL_KEYS = {
    "zh-CN-XiaoxiaoNeural": "xiaoxiao",
    "zh-CN-XiaoyiNeural": "xiaoyi",
    "zh-CN-YunxiNeural": "yunxi",
    "zh-CN-YunyangNeural": "yunyang",
    "en-US-AriaNeural": "aria",
    "en-US-GuyNeural": "guy",
};

function draftFrom(settings) {
    return {
        enabled: Boolean(settings.enabled),
        region: settings.region || "eastasia",
        defaultVoice: settings.defaultVoice || "zh-CN-XiaoxiaoNeural",
        monthlyCharBudget: String(settings.monthlyCharBudget ?? 450000),
        ownerReserveChars: String(settings.ownerReserveChars ?? 150000),
        userDailyCharCap: String(settings.userDailyCharCap ?? 20000),
        ownerUserIds: (settings.ownerUserIds || []).join(", "),
    };
}

/** Admin-managed Azure Speech voice replies: write-only key, region, voice, and quota policy. */
export default function AdminAgentVoicePage() {
    const { t } = useTranslation();
    const toast = useToast();
    const [settings, setSettings] = useState(null);
    const [draft, setDraft] = useState(null);
    const [apiKey, setApiKey] = useState("");
    const [clearKey, setClearKey] = useState(false);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(false);
    const [saving, setSaving] = useState(false);
    const [reload, setReload] = useState(0);
    const lock = useRef(false);
    const lifetime = useRef(null);

    useEffect(() => {
        const controller = new AbortController();
        lifetime.current = controller;
        setLoading(true);
        setLoadError(false);
        adminService
            .getAgentVoice({ _silent: true, signal: controller.signal })
            .then((data) => {
                if (controller.signal.aborted) return;
                setSettings(data);
                setDraft(draftFrom(data));
                setApiKey("");
                setClearKey(false);
            })
            .catch(() => {
                if (!controller.signal.aborted) setLoadError(true);
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });
        return () => controller.abort();
    }, [reload]);

    const regionOptions = useMemo(
        () =>
            (settings?.regions || ["eastasia"]).map((region) => ({
                value: region,
                label: t(`voiceAdmin.regions.${region}`, { defaultValue: region }),
            })),
        [settings?.regions, t],
    );
    const voiceOptions = useMemo(
        () =>
            (settings?.voices || Object.keys(VOICE_LABEL_KEYS)).map((voice) => ({
                value: voice,
                label: t(`voiceAdmin.voices.${VOICE_LABEL_KEYS[voice] || ""}`, {
                    defaultValue: voice,
                }),
            })),
        [settings?.voices, t],
    );

    const usagePercent =
        settings && typeof settings.monthUsedChars === "number" && settings.monthlyCharBudget > 0
            ? Math.min(100, Math.round((settings.monthUsedChars / settings.monthlyCharBudget) * 1000) / 10)
            : null;

    const patch = (changes) => setDraft((prev) => ({ ...prev, ...changes }));

    const save = async (event) => {
        event.preventDefault();
        if (lock.current || !draft || !settings) return;
        const monthlyCharBudget = Number(draft.monthlyCharBudget);
        const ownerReserveChars = Number(draft.ownerReserveChars);
        const userDailyCharCap = Number(draft.userDailyCharCap);
        const numbersValid = [monthlyCharBudget, ownerReserveChars, userDailyCharCap].every(
            (value) => Number.isInteger(value) && value >= 0,
        ) && ownerReserveChars <= monthlyCharBudget;
        if (!numbersValid) {
            toast.error(t("voiceAdmin.invalidNumbers"));
            return;
        }
        const ownerUserIds = draft.ownerUserIds
            .split(/[,，\s]+/)
            .map((part) => part.trim())
            .filter(Boolean)
            .map(Number);
        if (ownerUserIds.some((id) => !Number.isSafeInteger(id) || id <= 0)) {
            toast.error(t("voiceAdmin.invalidOwnerIds"));
            return;
        }
        lock.current = true;
        setSaving(true);
        const signal = lifetime.current?.signal;
        try {
            const next = await adminService.saveAgentVoice(
                {
                    enabled: draft.enabled,
                    ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
                    clearApiKey: clearKey,
                    region: draft.region,
                    defaultVoice: draft.defaultVoice,
                    monthlyCharBudget,
                    ownerReserveChars,
                    userDailyCharCap,
                    ownerUserIds,
                },
                { _silent: true, signal },
            );
            if (signal?.aborted) return;
            setSettings(next);
            setDraft(draftFrom(next));
            setApiKey("");
            setClearKey(false);
            toast.success(t("voiceAdmin.saved"));
        } catch (err) {
            if (!signal?.aborted) {
                toast.error(
                    err?.response?.data?.message || t("voiceAdmin.saveFailed"),
                );
            }
        } finally {
            lock.current = false;
            if (!signal?.aborted) setSaving(false);
        }
    };

    if (loading && !settings) return <PageSkeleton variant="form" />;

    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col">
            <OperationsHeader
                title={t("voiceAdmin.title")}
                description={t("voiceAdmin.description")}
                reload={() => setReload((value) => value + 1)}
                loading={loading}
            />
            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
                {loadError && !settings ? (
                    <LoadError reload={() => setReload((value) => value + 1)} />
                ) : settings && draft ? (
                    <form onSubmit={save} className="mx-auto w-full max-w-2xl space-y-5">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-caption">
                            <span
                                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-micro font-medium ${
                                    settings.enabled
                                        ? "bg-success-soft text-success-fg"
                                        : "bg-surface-muted text-ink-muted"
                                }`}
                            >
                                <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                        settings.enabled ? "bg-success" : "bg-ink-faint"
                                    }`}
                                />
                                Azure Speech
                            </span>
                            <span className="text-ink-muted">
                                {t(
                                    settings.source === "admin"
                                        ? "voiceAdmin.sourceAdmin"
                                        : settings.source === "environment"
                                          ? "voiceAdmin.sourceEnvironment"
                                          : "voiceAdmin.sourceUnconfigured",
                                )}
                            </span>
                            {!settings.encryptionReady && (
                                <span className="font-medium text-warning-fg">
                                    {t("voiceAdmin.encryptionMissing")}
                                </span>
                            )}
                        </div>

                        <div className="rounded-card border border-border-subtle bg-surface p-4">
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                                <div className="text-caption font-semibold text-ink">
                                    {t("voiceAdmin.usageTitle")}
                                </div>
                                <div className="text-caption tabular-nums text-ink-secondary">
                                    {typeof settings.monthUsedChars === "number"
                                        ? t("voiceAdmin.usageValue", {
                                              used: settings.monthUsedChars.toLocaleString(),
                                              budget: settings.monthlyCharBudget.toLocaleString(),
                                          })
                                        : t("voiceAdmin.usageUnknown")}
                                </div>
                            </div>
                            {usagePercent !== null && (
                                <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-muted">
                                    <div
                                        className="h-full rounded-full bg-ink transition-[width]"
                                        style={{ width: `${usagePercent}%` }}
                                    />
                                </div>
                            )}
                        </div>

                        <label className="flex cursor-pointer items-center gap-3 rounded-control border border-border-subtle bg-surface px-3.5 py-2.5 text-body font-medium text-ink">
                            <input
                                type="checkbox"
                                className="h-4 w-4 rounded border-border accent-ink"
                                checked={draft.enabled}
                                disabled={saving}
                                onChange={(event) => patch({ enabled: event.target.checked })}
                            />
                            {t("voiceAdmin.enabled")}
                        </label>

                        <FormField
                            htmlFor="voice-key"
                            label={t("voiceAdmin.apiKey")}
                            hint={t(settings.apiKeyConfigured ? "voiceAdmin.keepKey" : "voiceAdmin.needKey")}
                        >
                            <PasswordInput
                                id="voice-key"
                                autoComplete="new-password"
                                spellCheck={false}
                                maxLength={1000}
                                value={apiKey}
                                disabled={saving || clearKey}
                                maskedHint={!clearKey ? settings.apiKeyHint : null}
                                placeholder={t(
                                    settings.apiKeyConfigured
                                        ? "voiceAdmin.keySaved"
                                        : "voiceAdmin.keyPlaceholder",
                                )}
                                onChange={(event) => setApiKey(event.target.value)}
                            />
                        </FormField>

                        {settings.apiKeyConfigured && (
                            <label className="flex cursor-pointer items-center gap-2.5 text-caption text-ink-muted">
                                <input
                                    type="checkbox"
                                    className="h-4 w-4 rounded border-border accent-ink"
                                    checked={clearKey}
                                    disabled={saving}
                                    onChange={(event) => {
                                        setClearKey(event.target.checked);
                                        if (event.target.checked) {
                                            patch({ enabled: false });
                                            setApiKey("");
                                        }
                                    }}
                                />
                                {t("voiceAdmin.clearKey")}
                            </label>
                        )}

                        <div className="grid gap-5 sm:grid-cols-2">
                            <FormField
                                htmlFor="voice-region"
                                label={t("voiceAdmin.region")}
                                hint={t("voiceAdmin.regionHint")}
                            >
                                <CustomSelect
                                    id="voice-region"
                                    options={regionOptions}
                                    value={draft.region}
                                    disabled={saving}
                                    onChange={(value) => patch({ region: value })}
                                />
                            </FormField>
                            <FormField htmlFor="voice-default" label={t("voiceAdmin.defaultVoice")}>
                                <CustomSelect
                                    id="voice-default"
                                    options={voiceOptions}
                                    value={draft.defaultVoice}
                                    disabled={saving}
                                    onChange={(value) => patch({ defaultVoice: value })}
                                />
                            </FormField>
                            <FormField
                                htmlFor="voice-budget"
                                label={t("voiceAdmin.monthlyBudget")}
                                hint={t("voiceAdmin.monthlyBudgetHint")}
                            >
                                <input
                                    id="voice-budget"
                                    type="number"
                                    min="0"
                                    step="1000"
                                    className={formInputCls}
                                    value={draft.monthlyCharBudget}
                                    disabled={saving}
                                    onChange={(event) => patch({ monthlyCharBudget: event.target.value })}
                                />
                            </FormField>
                            <FormField
                                htmlFor="voice-reserve"
                                label={t("voiceAdmin.ownerReserve")}
                                hint={t("voiceAdmin.ownerReserveHint")}
                            >
                                <input
                                    id="voice-reserve"
                                    type="number"
                                    min="0"
                                    step="1000"
                                    className={formInputCls}
                                    value={draft.ownerReserveChars}
                                    disabled={saving}
                                    onChange={(event) => patch({ ownerReserveChars: event.target.value })}
                                />
                            </FormField>
                            <FormField
                                htmlFor="voice-daily-cap"
                                label={t("voiceAdmin.dailyCap")}
                                hint={t("voiceAdmin.dailyCapHint")}
                            >
                                <input
                                    id="voice-daily-cap"
                                    type="number"
                                    min="0"
                                    step="1000"
                                    className={formInputCls}
                                    value={draft.userDailyCharCap}
                                    disabled={saving}
                                    onChange={(event) => patch({ userDailyCharCap: event.target.value })}
                                />
                            </FormField>
                            <FormField
                                htmlFor="voice-owner-ids"
                                label={t("voiceAdmin.ownerIds")}
                                hint={t("voiceAdmin.ownerIdsHint")}
                            >
                                <input
                                    id="voice-owner-ids"
                                    className={formInputCls}
                                    placeholder={t("voiceAdmin.ownerIdsPlaceholder")}
                                    value={draft.ownerUserIds}
                                    disabled={saving}
                                    onChange={(event) => patch({ ownerUserIds: event.target.value })}
                                />
                            </FormField>
                        </div>

                        <div className="flex justify-end border-t border-border-subtle pt-4">
                            <Button
                                type="submit"
                                variant="ink"
                                loading={saving}
                                disabled={Boolean(apiKey.trim()) && !settings.encryptionReady}
                            >
                                {t("voiceAdmin.save")}
                            </Button>
                        </div>
                    </form>
                ) : null}
            </div>
        </div>
    );
}
