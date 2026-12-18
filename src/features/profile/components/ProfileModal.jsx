import React, { Suspense, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
    Bell,
    CreditCard,
    FileText,
    KeyRound,
    Mail,
    Plug,
    Settings2,
    Shield,
    SlidersHorizontal,
    UserRound,
} from "lucide-react";
import Modal from "@shared/ui/overlays/Modal";
import PageSkeleton from "@shared/ui/feedback/PageSkeleton";
import TaskEmailPanel from "./TaskEmailPanel";
import AccountInfoPanel from "./AccountInfoPanel";
import McpAuthorizationPanel from "./McpAuthorizationPanel";
import PasswordSettingsPanel from "./PasswordSettingsPanel";
import LanguagePreferencesPanel from "./LanguagePreferencesPanel";
import { PlatformConnectionsPanel } from "@features/platformIntegrations";
import { MiniSubscriptionPanel } from "@features/account";

const TABS = [
    { id: "account", icon: UserRound },
    { id: "subscription", icon: CreditCard },
    { id: "security", icon: Shield },
    { id: "notifications", icon: Bell },
    { id: "templates", icon: Mail },
    { id: "history", icon: FileText },
    { id: "apiKeys", icon: KeyRound },
    { id: "mcp", icon: Plug },
    { id: "platforms", icon: Plug },
    { id: "preferences", icon: SlidersHorizontal },
];

const ENABLED_TABS = ["account", "subscription", "security", "notifications", "mcp", "platforms", "preferences"];

const ProfileModal = ({ open, onClose, initialTab = "account" }) => {
    const { t } = useTranslation();
    const [activeTab, setActiveTab] = useState(initialTab);

    useEffect(() => {
        if (open) setActiveTab(initialTab);
    }, [initialTab, open]);

    return (
        <Modal
            isOpen={open}
            onClose={onClose}
            title={t("workspace.settings")}
            width="max-w-4xl"
            height={680}
            bodyScrollable={false}
            showBackdrop={false}
        >
            <div className="flex h-full min-h-0 flex-col gap-4 lg:flex-row lg:gap-6">
                {/* 设置分类导航：移动端横向滚动，桌面端左侧竖排 */}
                <nav
                    className="flex min-h-0 min-w-0 shrink-0 gap-1 overflow-x-auto overscroll-x-contain rounded-xl border border-border bg-surface p-1 custom-scrollbar lg:h-full lg:w-44 lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto"
                    aria-label={t("workspace.settings")}
                >
                    {TABS.map((tab) => {
                        const Icon = tab.icon;
                        const enabled = ENABLED_TABS.includes(tab.id);
                        const active = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                role="tab"
                                aria-selected={active}
                                disabled={!enabled}
                                onClick={() => enabled && setActiveTab(tab.id)}
                                className={`flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-semibold transition lg:w-full lg:min-h-10 lg:py-2 ${
                                    active
                                        ? "bg-accent-soft text-ink"
                                        : enabled
                                          ? "text-ink-muted hover:bg-surface-muted hover:text-ink-secondary"
                                          : "cursor-not-allowed text-ink-faint opacity-50"
                                }`}
                            >
                                <Icon
                                    className="h-3.5 w-3.5 shrink-0"
                                    aria-hidden="true"
                                />
                                <span className="whitespace-nowrap">
                                    {t(`profile.nav.${tab.id}`)}
                                </span>
                            </button>
                        );
                    })}
                </nav>

                {/* 设置内容 */}
                <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-y-contain custom-scrollbar">
                    {activeTab === "account" ? (
                        <AccountInfoPanel />
                    ) : activeTab === "subscription" ? (
                        <Suspense fallback={<PageSkeleton variant="cards" compact />}><MiniSubscriptionPanel /></Suspense>
                    ) : activeTab === "security" ? (
                        <PasswordSettingsPanel />
                    ) : activeTab === "notifications" ? (
                        <TaskEmailPanel />
                    ) : activeTab === "mcp" ? (
                        <McpAuthorizationPanel />
                    ) : activeTab === "platforms" ? (
                        <Suspense fallback={<PageSkeleton variant="cards" compact />}>
                            <PlatformConnectionsPanel />
                        </Suspense>
                    ) : activeTab === "preferences" ? (
                        <LanguagePreferencesPanel />
                    ) : (
                        <div className="flex h-64 flex-col items-center justify-center gap-2 text-center">
                            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-surface text-ink-faint">
                                <Settings2
                                    className="h-6 w-6"
                                    aria-hidden="true"
                                />
                            </span>
                            <div className="text-sm font-bold text-ink-secondary">
                                {t("profile.comingSoon")}
                            </div>
                            <div className="max-w-sm text-xs font-medium leading-5 text-ink-faint">
                                {t("profile.comingSoonHint")}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </Modal>
    );
};

export default ProfileModal;
