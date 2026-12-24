import React, { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pencil, SlidersHorizontal } from "lucide-react";
import DataTable from "@shared/ui/data-display/DataTable";
import RowActionsMenu from "@shared/ui/overlays/RowActionsMenu";
import { useToast } from "@shared/hooks/useToast";
import { isRequestCancelled } from "@api";
import { adminService, FEATURE_KEYS } from "../services/adminService";
import { OperationsHeader } from "../components/OperationsUI";
import FeatureConfigModal from "../components/FeatureConfigModal";

/**
 * 管理台-功能模型配置：为每个功能设置主模型与兜底模型。
 * 全部槽位留空表示未启用管理台路由，模型调用回退环境变量。
 */
const AdminFeatureModelConfigsPage = () => {
    const { t } = useTranslation();
    const toast = useToast();
    const [configs, setConfigs] = useState([]);
    const [providers, setProviders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [editingConfig, setEditingConfig] = useState(null);
    const [savingId, setSavingId] = useState(null);

    const providerName = useCallback(
        (id) => providers.find((p) => p.id === id)?.name || `#${id}`,
        [providers],
    );

    const loadData = useCallback(async () => {
        try {
            setLoading(true);
            const [configData, providerData] = await Promise.all([
                adminService.listFeatureConfigs({ _silent: true }),
                adminService.listProviders({ _silent: true }),
            ]);
            const ordered = FEATURE_KEYS.map(
                (key) =>
                    configData?.find((c) => c.featureKey === key) || {
                        featureKey: key,
                        enabled: false,
                        primaryProviderId: null,
                        primaryModel: null,
                        primaryApiStyle: null,
                        fallbackProviderId: null,
                        fallbackModel: null,
                        fallbackApiStyle: null,
                        updatedAt: null,
                    },
            );
            setConfigs(ordered);
            setProviders(providerData || []);
        } catch (error) {
            if (isRequestCancelled(error)) return;
            toast.error(error?.message || t("admin.configs.loadFailed"));
        } finally {
            setLoading(false);
        }
    }, [toast, t]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const renderSlot = (providerId, model, apiStyle) => {
        if (!providerId || !model) {
            return (
                <span className="text-caption text-ink-faint">
                    {t("admin.configs.none")}
                </span>
            );
        }
        return (
            <span className="inline-flex flex-wrap items-center gap-1.5">
                <span className="rounded-full bg-surface-muted px-2 py-0.5 text-micro font-medium text-ink-secondary">
                    {providerName(providerId)}
                </span>
                <span className="font-mono text-caption font-medium text-ink">
                    {model}
                </span>
                {apiStyle && (
                    <span className="rounded-md border border-border-subtle bg-surface px-1.5 py-0.5 text-micro font-medium text-ink-muted">
                        {apiStyle}
                    </span>
                )}
            </span>
        );
    };

    const columns = [
        {
            key: "feature",
            title: t("admin.configs.feature"),
            width: "22%",
            render: (config) => (
                <div className="min-w-0">
                    <div className="text-caption font-semibold text-ink">
                        {t(`admin.configs.feature.${config.featureKey}`)}
                    </div>
                    <div className="mt-0.5 font-mono text-micro text-ink-faint">
                        {config.featureKey}
                    </div>
                </div>
            ),
        },
        {
            key: "enabled",
            title: t("admin.configs.enabledLabel"),
            width: "10%",
            render: (config) => (
                <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-micro font-medium ${
                        config.enabled
                            ? "bg-success-soft text-success-fg"
                            : "bg-surface-muted text-ink-faint"
                    }`}
                >
                    {config.enabled
                        ? t("admin.configs.enabledOn")
                        : t("admin.configs.enabledOff")}
                </span>
            ),
        },
        {
            key: "primary",
            title: t("admin.configs.primary"),
            width: "28%",
            render: (config) => (
                <div className="space-y-1">
                    {renderSlot(
                        config.primaryProviderId,
                        config.primaryModel,
                        config.primaryApiStyle,
                    )}
                    {config.featureKey === "agent" &&
                        Array.isArray(config.selectableModels) &&
                        config.selectableModels.length > 0 && (
                            <div className="text-micro text-ink-muted">
                                {t("admin.configs.selectableCount", {
                                    count: config.selectableModels.length,
                                })}
                            </div>
                        )}
                </div>
            ),
        },
        {
            key: "fallback",
            title: t("admin.configs.fallback"),
            width: "28%",
            render: (config) =>
                renderSlot(
                    config.fallbackProviderId,
                    config.fallbackModel,
                    config.fallbackApiStyle,
                ),
        },
        {
            key: "actions",
            title: t("admin.configs.actions"),
            width: "80px",
            sticky: "right",
            render: (config) => {
                const items = [
                    {
                        key: "edit",
                        label: t("admin.configs.edit"),
                        icon: Pencil,
                        disabled: savingId === config.featureKey,
                        onClick: () => setEditingConfig(config),
                    },
                ];
                return <RowActionsMenu actions={items} align="right" />;
            },
        },
    ];

    return (
        <div className="flex h-full min-h-0 min-w-0 w-full flex-col overflow-hidden">
            <OperationsHeader
                title={t("admin.configs.title")}
                description={t("admin.configs.subtitle")}
                reload={loadData}
                loading={loading}
            />

            <div className="flex min-h-0 flex-1 flex-col p-4 sm:p-6">
                <DataTable
                    columns={columns}
                    rows={configs}
                    loading={loading}
                    rowKey={(row) => row.featureKey}
                    onRowClick={(config) => {
                        if (savingId !== config.featureKey) {
                            setEditingConfig(config);
                        }
                    }}
                    emptyTitle={t("admin.configs.empty")}
                    emptyHint={t("admin.configs.emptyHint")}
                    emptyIcon={SlidersHorizontal}
                    minWidth="820px"
                />
            </div>

            <FeatureConfigModal
                isOpen={Boolean(editingConfig)}
                config={editingConfig}
                providers={providers}
                onClose={() => setEditingConfig(null)}
                onSaved={() => {
                    setSavingId(editingConfig?.featureKey);
                    loadData().finally(() => setSavingId(null));
                }}
            />
        </div>
    );
};

export default AdminFeatureModelConfigsPage;
