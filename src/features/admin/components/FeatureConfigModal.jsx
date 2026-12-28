import React, { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus, Trash2 } from "lucide-react";
import ModelPlaygroundLink from "./ModelPlaygroundLink";
import Button from "@shared/ui/primitives/Button";
import Drawer from "@shared/ui/overlays/Drawer";
import FormField from "@shared/ui/forms/FormField";
import CustomSelect from "@shared/ui/forms/CustomSelect";
import { formInputSmCls } from "@shared/ui/forms/formStyles";
import ProviderModelInput from "./ProviderModelInput";
import { useToast } from "@shared/hooks/useToast";
import { adminService } from "../services/adminService";

/** Edits primary and fallback provider, model, and API style for a feature. */
const API_STYLE_IMAGES = "IMAGES_GENERATIONS";
const API_STYLE_CHAT = "CHAT_COMPLETIONS";
const API_STYLE_CHAT_PROMPT = "CHAT_PROMPT";
const API_STYLE_RESPONSES = "RESPONSES";
const API_STYLE_DASHSCOPE_ASR = "DASHSCOPE_ASR";

const providerLabel = (provider) => {
    if (!provider.baseUrl) return provider.name;
    try {
        return `${provider.name} · ${new URL(provider.baseUrl).hostname}`;
    } catch {
        return provider.name;
    }
};

const FeatureConfigModal = ({
    isOpen,
    config,
    providers,
    onClose,
    onSaved,
}) => {
    const { t } = useTranslation();
    const toast = useToast();
    const [enabled, setEnabled] = useState(false);
    const [primaryProviderId, setPrimaryProviderId] = useState(null);
    const [primaryModel, setPrimaryModel] = useState("");
    const [primaryApiStyle, setPrimaryApiStyle] = useState("");
    const [fallbackProviderId, setFallbackProviderId] = useState(null);
    const [fallbackModel, setFallbackModel] = useState("");
    const [fallbackApiStyle, setFallbackApiStyle] = useState("");
    const [selectableModels, setSelectableModels] = useState([]);
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState("");
    const savingRef = useRef(false);
    const isAgent = config?.featureKey === "agent";
    const isGif = config?.featureKey === "blog_agent_gif";
    const isImageEdit = config?.featureKey === "blog_agent_image_edit";

    const providerOptions = useMemo(
        () =>
            providers.map((p) => ({
                value: p.id,
                label: providerLabel(p),
            })),
        [providers],
    );
    const fallbackOptions = useMemo(
        () => [
            { value: "", label: t("admin.configs.noFallback") },
            ...providerOptions,
        ],
        [providerOptions, t],
    );
    const styleOptions = useMemo(() => {
        const isImage = config?.featureKey === "blog_agent_image";
        const isSpeech = config?.featureKey === "recitation_asr";
        // agent / blog_agent / img2three_vision 的客户端已按 apiStyle 分流：配成
        // CHAT_COMPLETIONS 就发 /chat/completions，否则发 /responses。所以文本功能
        // 这里可以如实给出两个选项，选中哪个就真的走哪个。
        const options = isGif || isImageEdit ? [API_STYLE_IMAGES] : isSpeech
            ? [API_STYLE_DASHSCOPE_ASR]
            : isImage
              ? [API_STYLE_CHAT, API_STYLE_CHAT_PROMPT, API_STYLE_IMAGES]
              : [API_STYLE_RESPONSES, API_STYLE_CHAT];
        return options.map((style) => ({
            value: style,
            label:
                style === API_STYLE_IMAGES
                    ? t("admin.configs.apiStyleImages")
                    : style === API_STYLE_CHAT
                      ? t("admin.configs.apiStyleChat")
                      : style === API_STYLE_CHAT_PROMPT
                        ? t("admin.configs.apiStyleChatPrompt")
                        : style === API_STYLE_DASHSCOPE_ASR
                          ? t("admin.configs.apiStyleDashscopeAsr")
                          : t("admin.configs.apiStyleResponses"),
        }));
    }, [config?.featureKey, isGif, isImageEdit, t]);

    useEffect(() => {
        if (!isOpen) return;
        if (config) {
            setEnabled(config.enabled);
            setPrimaryProviderId(config.primaryProviderId || null);
            setPrimaryModel(config.primaryModel || "");
            // 存量值原样带回：客户端现在按 apiStyle 分流，存 CHAT_COMPLETIONS 也是
            // 合法且会被采纳的，下拉里能找到匹配项，不必再做归一。
            setPrimaryApiStyle(config.primaryApiStyle || "");
            setFallbackProviderId(config.fallbackProviderId || null);
            setFallbackModel(config.fallbackModel || "");
            setFallbackApiStyle(config.fallbackApiStyle || "");
            if (config.featureKey === "agent") {
                if (Array.isArray(config.selectableModels) && config.selectableModels.length > 0) {
                    setSelectableModels(
                        config.selectableModels.map((item, idx) => ({
                            _key: `m-${idx}-${item.model || idx}`,
                            model: item.model || "",
                            label: item.label || "",
                            reasoningEfforts: item.reasoningEfforts,
                            isDefault: Boolean(item.isDefault),
                            primaryProviderId: item.primaryProviderId || null,
                            primaryApiStyle: item.primaryApiStyle || API_STYLE_RESPONSES,
                            fallbackProviderId: item.fallbackProviderId || null,
                            fallbackApiStyle: item.fallbackApiStyle || API_STYLE_RESPONSES,
                        })),
                    );
                } else if (config.primaryProviderId && config.primaryModel) {
                    const sameProviderFallback =
                        config.fallbackProviderId &&
                        config.fallbackProviderId === config.primaryProviderId;
                    setSelectableModels([
                        {
                            _key: "m-0-default",
                            model: config.primaryModel,
                            label: config.primaryModel,
                            isDefault: true,
                            primaryProviderId: config.primaryProviderId,
                            primaryApiStyle: config.primaryApiStyle || API_STYLE_RESPONSES,
                            fallbackProviderId: sameProviderFallback
                                ? null
                                : config.fallbackProviderId || null,
                            fallbackApiStyle: sameProviderFallback
                                ? API_STYLE_RESPONSES
                                : config.fallbackApiStyle || API_STYLE_RESPONSES,
                        },
                    ]);
                } else {
                    setSelectableModels([]);
                }
            } else {
                setSelectableModels([]);
            }
        } else {
            setEnabled(false);
            setPrimaryProviderId(null);
            setPrimaryModel("");
            setPrimaryApiStyle("");
            setFallbackProviderId(null);
            setFallbackModel("");
            setFallbackApiStyle("");
            setSelectableModels([]);
        }
        setFormError("");
    }, [isOpen, config, isGif]);

    const handlePrimaryProviderChange = (providerId) => {
        setPrimaryProviderId(providerId);
        setPrimaryModel("");
        setPrimaryApiStyle(styleOptions[0]?.value ?? "");
        if (providerId && config?.featureKey === "recitation_asr") {
            setPrimaryApiStyle(API_STYLE_DASHSCOPE_ASR);
        }
    };

    const updateSelectableItem = (index, patch) => {
        setSelectableModels((prev) =>
            prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
        );
    };

    const setDefaultSelectable = (index) => {
        setSelectableModels((prev) =>
            prev.map((item, idx) => ({ ...item, isDefault: idx === index })),
        );
    };

    const addSelectableModel = () => {
        setSelectableModels((prev) => [
            ...prev,
            {
                _key: `m-${Date.now()}-${prev.length}`,
                model: "",
                label: "",
                isDefault: prev.length === 0,
                primaryProviderId: providers[0]?.id ?? null,
                primaryApiStyle: API_STYLE_RESPONSES,
                fallbackProviderId: null,
                fallbackApiStyle: API_STYLE_RESPONSES,
            },
        ]);
    };

    const removeSelectableModel = (index) => {
        setSelectableModels((prev) => {
            const next = prev.filter((_, idx) => idx !== index);
            if (next.length > 0 && !next.some((item) => item.isDefault)) {
                next[0] = { ...next[0], isDefault: true };
            }
            return next;
        });
    };

    const handleSubmit = async () => {
        if (savingRef.current) return;
        if (isAgent && enabled && selectableModels.length > 0) {
            const seen = new Set();
            const normalized = [];
            for (const item of selectableModels) {
                const modelName = item.model.trim();
                if (!modelName) {
                    setFormError(t("admin.configs.selectableModelRequired"));
                    return;
                }
                const key = modelName.toLowerCase();
                if (seen.has(key)) {
                    setFormError(t("admin.configs.selectableModelDuplicate"));
                    return;
                }
                seen.add(key);
                if (!item.primaryProviderId || !item.primaryApiStyle) {
                    setFormError(t("admin.configs.selectablePrimaryRequired"));
                    return;
                }
                if (
                    item.fallbackProviderId &&
                    item.fallbackProviderId === item.primaryProviderId
                ) {
                    setFormError(t("admin.configs.selectableSameProvider"));
                    return;
                }
                normalized.push({
                    model: modelName,
                    label: item.label.trim() || modelName,
                    reasoningEfforts: item.reasoningEfforts,
                    isDefault: Boolean(item.isDefault),
                    primaryProviderId: item.primaryProviderId,
                    primaryApiStyle: item.primaryApiStyle,
                    fallbackProviderId: item.fallbackProviderId || null,
                    fallbackApiStyle: item.fallbackProviderId
                        ? item.fallbackApiStyle || API_STYLE_RESPONSES
                        : null,
                });
            }
            let defaultIndex = normalized.findIndex((item) => item.isDefault);
            if (defaultIndex < 0) defaultIndex = 0;
            normalized.forEach((item, idx) => {
                item.isDefault = idx === defaultIndex;
            });
            const def = normalized[defaultIndex];
            try {
                savingRef.current = true;
                setSaving(true);
                await adminService.updateFeatureConfig(config.featureKey, {
                    enabled: true,
                    primaryProviderId: def.primaryProviderId,
                    primaryModel: def.model,
                    primaryApiStyle: def.primaryApiStyle,
                    fallbackProviderId: def.fallbackProviderId,
                    fallbackModel: def.fallbackProviderId ? def.model : null,
                    fallbackApiStyle: def.fallbackApiStyle,
                    selectableModels: normalized,
                });
                toast.success(t("admin.configs.updated"));
                onClose();
                onSaved?.();
            } catch (err) {
                setFormError(
                    err?.response?.data?.message || t("admin.configs.saveFailed"),
                );
            } finally {
                savingRef.current = false;
                setSaving(false);
            }
            return;
        }
        const primaryModelTrimmed = primaryModel.trim();
        const fallbackModelTrimmed = fallbackModel.trim();
        const fallbackActive = Boolean(fallbackProviderId);
        if (
            !enabled &&
            (primaryProviderId ||
                primaryModelTrimmed ||
                primaryApiStyle ||
                fallbackProviderId ||
                fallbackModelTrimmed ||
                fallbackApiStyle)
        ) {
            setFormError(t("admin.configs.formUntypedWhileEnabled"));
            return;
        }
        if (enabled && !primaryProviderId) {
            setFormError(t("admin.configs.formPrimaryRequired"));
            return;
        }
        if (primaryProviderId && (!primaryModelTrimmed || !primaryApiStyle)) {
            setFormError(t("admin.configs.formModelRequired"));
            return;
        }
        if (fallbackActive && (!fallbackModelTrimmed || !fallbackApiStyle)) {
            setFormError(t("admin.configs.formModelRequired"));
            return;
        }
        if (
            primaryProviderId &&
            fallbackActive &&
            primaryProviderId === fallbackProviderId &&
            primaryModelTrimmed === fallbackModelTrimmed
        ) {
            setFormError(t("admin.configs.formFallbackDuplicate"));
            return;
        }
        try {
            savingRef.current = true;
            setSaving(true);
            await adminService.updateFeatureConfig(config.featureKey, {
                enabled,
                primaryProviderId,
                primaryModel: primaryModelTrimmed || null,
                primaryApiStyle: primaryApiStyle || null,
                fallbackProviderId: fallbackActive ? fallbackProviderId : null,
                fallbackModel: fallbackActive
                    ? fallbackModelTrimmed || null
                    : null,
                fallbackApiStyle: fallbackActive
                    ? fallbackApiStyle || null
                    : null,
            });
            toast.success(t("admin.configs.updated"));
            onClose();
            onSaved?.();
        } catch (err) {
            setFormError(
                err?.response?.data?.message || t("admin.configs.saveFailed"),
            );
        } finally {
            savingRef.current = false;
            setSaving(false);
        }
    };

    const footer = (
        <>
            <Button variant="ghost" onClick={onClose} disabled={saving}>
                {t("common.cancel")}
            </Button>
            <Button
                variant="ink"
                onClick={handleSubmit}
                loading={saving}
                debounceMs={300}
            >
                {t("common.save")}
            </Button>
        </>
    );

    return (
        <Drawer
            isOpen={isOpen}
            onClose={() => { if (!savingRef.current) onClose(); }}
            title={t("admin.configs.editTitle", {
                feature: t(`admin.configs.feature.${config?.featureKey}`),
            })}
            width="max-w-2xl"
            footer={footer}
        >
            <div className="space-y-5">
                <div className="flex flex-wrap gap-3">
                    <ModelPlaygroundLink
                        active={isOpen}
                        featureKey={config?.featureKey}
                        label={t("admin.probe.primary")}
                        disabled={
                            saving ||
                            !primaryProviderId ||
                            !primaryModel.trim() ||
                            !primaryApiStyle
                        }
                        payload={{
                            providerId: primaryProviderId,
                            model: primaryModel.trim(),
                            apiStyle: primaryApiStyle,
                        }}
                    />
                    <ModelPlaygroundLink
                        active={isOpen}
                        featureKey={config?.featureKey}
                        label={t("admin.probe.fallback")}
                        disabled={
                            saving ||
                            !fallbackProviderId ||
                            !fallbackModel.trim() ||
                            !fallbackApiStyle
                        }
                        payload={{
                            providerId: fallbackProviderId,
                            model: fallbackModel.trim(),
                            apiStyle: fallbackApiStyle,
                        }}
                    />
                </div>
                <label className="flex cursor-pointer items-center gap-2.5 rounded-control border border-border-subtle bg-surface px-3.5 py-2.5 text-caption font-medium text-ink">
                    <input
                        type="checkbox"
                        checked={enabled}
                        onChange={(e) => setEnabled(e.target.checked)}
                        className="h-4 w-4 rounded border-border accent-ink"
                    />
                    <span>{t("admin.configs.formEnabled")}</span>
                    <span className="text-micro font-normal text-ink-faint">
                        {t(isGif ? "admin.configs.gifEnabledHint" : isImageEdit ? "admin.configs.imageEditEnabledHint" : "admin.configs.formEnabledHint")}
                    </span>
                </label>

                <p className="rounded-control bg-surface-muted px-3 py-2.5 text-micro leading-relaxed text-ink-muted">
                    {t("admin.configs.configHint")}
                </p>
                {isGif && <div className="rounded-control bg-surface-muted px-3 py-2.5 text-caption text-ink-muted">{t("admin.configs.gifHint")}</div>}
                {isImageEdit && <div className="rounded-control bg-surface-muted px-3 py-2.5 text-caption text-ink-muted">{t("admin.configs.imageEditHint")}</div>}

                {isAgent ? (
                    <section className="space-y-3 rounded-card border border-border-subtle bg-surface p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <p className="text-caption font-semibold text-ink">
                                    {t("admin.configs.selectableModelsTitle")}
                                </p>
                                <p className="mt-0.5 text-micro text-ink-muted">
                                    {t("admin.configs.selectableModelsHint")}
                                </p>
                            </div>
                            <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                icon={Plus}
                                onClick={addSelectableModel}
                                disabled={saving || selectableModels.length >= 20}
                            >
                                {t("admin.configs.addSelectableModel")}
                            </Button>
                        </div>
                        {selectableModels.length === 0 ? (
                            <p className="rounded-control border border-dashed border-border bg-surface-muted/40 px-3 py-4 text-center text-micro text-ink-muted">
                                {t("admin.configs.selectableModelsEmpty")}
                            </p>
                        ) : (
                            <div className="space-y-3">
                                {selectableModels.map((item, index) => (
                                    <div
                                        key={item._key}
                                        className="space-y-3 rounded-xl border border-border-subtle bg-surface-elevated p-3.5"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <label className="flex cursor-pointer items-center gap-2 text-caption font-medium text-ink">
                                                <input
                                                    type="radio"
                                                    name="agent-default-model"
                                                    checked={item.isDefault}
                                                    onChange={() =>
                                                        setDefaultSelectable(index)
                                                    }
                                                    className="h-3.5 w-3.5 accent-ink"
                                                />
                                                <span>
                                                    {item.isDefault
                                                        ? t("admin.configs.defaultModelBadge")
                                                        : t("admin.configs.setAsDefaultModel")}
                                                </span>
                                            </label>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    removeSelectableModel(index)
                                                }
                                                disabled={saving}
                                                aria-label={t("common.delete")}
                                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-micro text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger-fg disabled:opacity-40"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                                <span>{t("common.delete")}</span>
                                            </button>
                                        </div>
                                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                            <FormField
                                                label={t("admin.configs.modelId")}
                                            >
                                                <ProviderModelInput
                                                    key={`${item._key}-${item.primaryProviderId ?? "none"}`}
                                                    id={`selectable-model-${index}`}
                                                    provider={providers.find(
                                                        (p) =>
                                                            p.id ===
                                                            item.primaryProviderId,
                                                    )}
                                                    value={item.model}
                                                    onChange={(val) =>
                                                        updateSelectableItem(
                                                            index,
                                                            { model: val, reasoningEfforts: undefined },
                                                        )
                                                    }
                                                    placeholder={t(
                                                        "admin.providers.manualModel",
                                                    )}
                                                />
                                            </FormField>
                                            <FormField
                                                label={t("admin.configs.modelDisplayLabel")}
                                            >
                                                <input
                                                    type="text"
                                                    maxLength={60}
                                                    value={item.label}
                                                    onChange={(e) =>
                                                        updateSelectableItem(
                                                            index,
                                                            { label: e.target.value },
                                                        )
                                                    }
                                                    placeholder={
                                                        item.model ||
                                                        t(
                                                            "admin.configs.modelDisplayLabelPlaceholder",
                                                        )
                                                    }
                                                    className={formInputSmCls}
                                                />
                                            </FormField>
                                        </div>
                                        <fieldset className="flex flex-wrap gap-x-4 gap-y-2 text-caption" disabled={saving}>
                                            <legend className="mb-1 text-ink-secondary">{t("admin.configs.effortLevels")}</legend>
                                            <label className="flex items-center gap-1">
                                                <input type="checkbox" checked={!Array.isArray(item.reasoningEfforts)}
                                                    onChange={event => updateSelectableItem(index, {
                                                        reasoningEfforts: event.target.checked ? undefined : [],
                                                    })} />
                                                {t("admin.configs.effortAuto")}
                                            </label>
                                            {Array.isArray(item.reasoningEfforts) && ["none", "minimal", "low", "medium", "high", "xhigh", "max"].map(level => (
                                                <label key={level} className="flex items-center gap-1">
                                                    <input type="checkbox" checked={item.reasoningEfforts.includes(level)}
                                                        onChange={event => updateSelectableItem(index, {
                                                            reasoningEfforts: event.target.checked ? [...item.reasoningEfforts, level]
                                                                : item.reasoningEfforts.filter(value => value !== level),
                                                        })} />
                                                    {level}
                                                </label>
                                            ))}
                                            <p className="w-full text-ink-muted">{t("admin.configs.effortHint")}</p>
                                        </fieldset>
                                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                            <FormField
                                                label={t("admin.configs.firstProvider")}
                                            >
                                                <CustomSelect
                                                    size="xs"
                                                    options={providerOptions}
                                                    value={item.primaryProviderId}
                                                    onChange={(val) =>
                                                        updateSelectableItem(
                                                            index,
                                                            {
                                                                primaryProviderId:
                                                                    val,
                                                            },
                                                        )
                                                    }
                                                    placeholder={t(
                                                        "admin.configs.selectProvider",
                                                    )}
                                                />
                                            </FormField>
                                            <FormField
                                                label={t("admin.configs.primaryApiStyle")}
                                            >
                                                <CustomSelect
                                                    size="xs"
                                                    options={styleOptions}
                                                    value={item.primaryApiStyle || ""}
                                                    onChange={(val) =>
                                                        updateSelectableItem(
                                                            index,
                                                            {
                                                                primaryApiStyle:
                                                                    val ||
                                                                    API_STYLE_RESPONSES,
                                                            },
                                                        )
                                                    }
                                                    placeholder={t(
                                                        "admin.configs.selectProvider",
                                                    )}
                                                />
                                            </FormField>
                                        </div>
                                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                            <FormField
                                                label={t("admin.configs.secondProvider")}
                                            >
                                                <CustomSelect
                                                    size="xs"
                                                    options={fallbackOptions}
                                                    value={
                                                        item.fallbackProviderId || ""
                                                    }
                                                    onChange={(val) =>
                                                        updateSelectableItem(
                                                            index,
                                                            {
                                                                fallbackProviderId:
                                                                    val === ""
                                                                        ? null
                                                                        : val,
                                                                fallbackApiStyle:
                                                                    val === ""
                                                                        ? ""
                                                                        : item.fallbackApiStyle ||
                                                                          API_STYLE_RESPONSES,
                                                            },
                                                        )
                                                    }
                                                    placeholder={t(
                                                        "admin.configs.noFallback",
                                                    )}
                                                />
                                            </FormField>
                                            <FormField
                                                label={t("admin.configs.fallbackApiStyle")}
                                            >
                                                <CustomSelect
                                                    size="xs"
                                                    options={styleOptions}
                                                    value={
                                                        item.fallbackProviderId
                                                            ? item.fallbackApiStyle ||
                                                              ""
                                                            : ""
                                                    }
                                                    onChange={(val) =>
                                                        updateSelectableItem(
                                                            index,
                                                            {
                                                                fallbackApiStyle:
                                                                    val ||
                                                                    API_STYLE_RESPONSES,
                                                            },
                                                        )
                                                    }
                                                    placeholder={t(
                                                        "admin.configs.noFallback",
                                                    )}
                                                />
                                            </FormField>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                ) : (
                    <>
                <section className="rounded-card border border-border-subtle bg-surface p-4">
                    <p className="mb-3 text-caption font-semibold text-ink">
                        {t("admin.configs.primary")}
                    </p>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <FormField label={t("admin.configs.primaryProvider")}>
                            <CustomSelect
                                size="xs"
                                options={providerOptions}
                                value={primaryProviderId}
                                onChange={handlePrimaryProviderChange}
                                placeholder={t("admin.configs.selectProvider")}
                            />
                        </FormField>
                        <FormField
                            label={t("admin.configs.primaryModel")}
                            htmlFor="admin-config-primary-model"
                        >
                            <ProviderModelInput
                                key={primaryProviderId ?? "none"}
                                id="admin-config-primary-model"
                                provider={providers.find(
                                    (provider) =>
                                        provider.id === primaryProviderId,
                                )}
                                value={primaryModel}
                                onChange={setPrimaryModel}
                                placeholder={t("admin.providers.manualModel")}
                            />
                        </FormField>
                        <FormField label={t("admin.configs.primaryApiStyle")}>
                            <CustomSelect
                                size="xs"
                                options={styleOptions}
                                value={primaryApiStyle || ""}
                                onChange={(value) =>
                                    setPrimaryApiStyle(value || "")
                                }
                                placeholder={t("admin.configs.selectProvider")}
                            />
                        </FormField>
                    </div>
                </section>

                <section className="rounded-card border border-border-subtle bg-surface p-4">
                    <p className="mb-3 text-caption font-semibold text-ink">
                        {t("admin.configs.fallback")}
                    </p>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <FormField label={t("admin.configs.fallbackProvider")}>
                            <CustomSelect
                                size="xs"
                                options={fallbackOptions}
                                value={fallbackProviderId || ""}
                                onChange={(value) => {
                                    setFallbackProviderId(
                                        value === "" ? null : value,
                                    );
                                    setFallbackModel("");
                                    setFallbackApiStyle(
                                        styleOptions[0]?.value ?? "",
                                    );
                                    if (value === "") {
                                        setFallbackModel("");
                                        setFallbackApiStyle("");
                                    } else if (
                                        config?.featureKey === "recitation_asr"
                                    ) {
                                        setFallbackApiStyle(
                                            API_STYLE_DASHSCOPE_ASR,
                                        );
                                    }
                                }}
                                placeholder={t("admin.configs.selectProvider")}
                            />
                        </FormField>
                        <FormField
                            label={t("admin.configs.fallbackModel")}
                            htmlFor="admin-config-fallback-model"
                        >
                            <ProviderModelInput
                                key={fallbackProviderId ?? "none"}
                                id="admin-config-fallback-model"
                                provider={providers.find(
                                    (provider) =>
                                        provider.id === fallbackProviderId,
                                )}
                                value={fallbackModel}
                                onChange={setFallbackModel}
                                placeholder={t("admin.providers.manualModel")}
                            />
                        </FormField>
                        <FormField label={t("admin.configs.fallbackApiStyle")}>
                            <CustomSelect
                                size="xs"
                                options={styleOptions}
                                value={fallbackApiStyle || ""}
                                onChange={(value) =>
                                    setFallbackApiStyle(value || "")
                                }
                                placeholder={t("admin.configs.selectProvider")}
                            />
                        </FormField>
                    </div>
                </section>
                    </>
                )}

                <p className="text-micro text-ink-faint">
                    {t("admin.configs.apiStyleHint")}
                </p>

                {formError && (
                    <p className="text-caption font-medium text-danger-fg">
                        {formError}
                    </p>
                )}
            </div>
        </Drawer>
    );
};

export default FeatureConfigModal;
