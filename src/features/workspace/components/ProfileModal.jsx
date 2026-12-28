import React, { Suspense, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
    Badge,
    Bell,
    Check,
    CreditCard,
    Crown,
    Monitor,
    Moon,
    PanelLeft,
    PanelTop,
    Plug,
    Receipt,
    Share2,
    Shield,
    ShieldCheck,
    SlidersHorizontal,
    Sun,
    SunMoon,
    UserRound,
    X,
} from "lucide-react";
import Modal from "@shared/ui/overlays/Modal";
import { useAuthSession } from "@features/auth";
import {
    AccountInfoPanel,
    McpAuthorizationPanel,
    TaskEmailPanel,
    PasswordSettingsPanel,
    LanguagePreferencesPanel,
} from "@features/profile";
import { PlatformConnectionsPanel } from "@features/platformIntegrations";
import { WorkspaceAuthenticatorPage } from "@features/authenticator";
import {
    MiniSubscriptionPanel,
    MiniOrdersPanel,
    formatPoints,
    getPointsOverview,
} from "@features/account";
import PageSkeleton from "@shared/ui/feedback/PageSkeleton";

const TABS = [
    { id: "account", icon: UserRound },
    { id: "appearance", icon: SunMoon },
    { id: "preferences", icon: SlidersHorizontal },
    { id: "subscription", icon: CreditCard },
    { id: "orders", icon: Receipt },
    { id: "security", icon: Shield },
    { id: "authenticator", icon: ShieldCheck },
    { id: "notifications", icon: Bell },
    { id: "mcp", icon: Plug },
    { id: "platforms", icon: Share2 },
];

const DOCK_SPRING = {
    type: "spring",
    stiffness: 520,
    damping: 38,
    mass: 0.72,
};

const STAGE_SPRING = {
    type: "spring",
    stiffness: 420,
    damping: 36,
    mass: 0.8,
};

/**
 * Spatial Top-Island + Composer miniature preview (matches v2 workspace architecture).
 */
const SpatialCanvasPreview = ({ surface, island, pill, text, border }) => (
    <div
        className={`flex h-full w-full flex-col justify-between p-2 ${surface}`}
    >
        <div className="flex items-center justify-center">
            <div
                className={`flex h-3.5 items-center gap-1 rounded-full border px-1.5 ${island} ${border}`}
            >
                <span className={`h-1.5 w-3.5 rounded-full ${pill}`} />
                <span className={`h-1 w-2.5 rounded-full ${text}`} />
                <span className={`h-1 w-2.5 rounded-full ${text}`} />
            </div>
        </div>
        <div className="mx-auto flex w-4/5 flex-col items-center gap-1">
            <span className={`h-1.5 w-10 rounded-full ${pill}`} />
            <span className={`h-1 w-14 rounded-full ${text}`} />
        </div>
        <div
            className={`mx-auto flex h-3.5 w-11/12 items-center justify-between rounded-full border px-1.5 ${island} ${border}`}
        >
            <span className={`h-1 w-8 rounded-full ${text}`} />
            <span className={`h-2 w-2 rounded-full ${pill}`} />
        </div>
    </div>
);

const ThemePreview = ({ mode }) => {
    if (mode === "light") {
        return (
            <div
                aria-hidden="true"
                className="h-20 w-full overflow-hidden rounded-xl border border-black/[0.07]"
            >
                <SpatialCanvasPreview
                    surface="bg-[#fafafa]"
                    island="bg-white shadow-2xs"
                    pill="bg-[#171717]"
                    text="bg-black/15"
                    border="border-black/[0.07]"
                />
            </div>
        );
    }

    if (mode === "dark") {
        return (
            <div
                aria-hidden="true"
                className="h-20 w-full overflow-hidden rounded-xl border border-white/[0.08]"
            >
                <SpatialCanvasPreview
                    surface="bg-[#0a0a0a]"
                    island="bg-[#161616]"
                    pill="bg-[#ededed]"
                    text="bg-white/15"
                    border="border-white/[0.08]"
                />
            </div>
        );
    }

    return (
        <div
            aria-hidden="true"
            className="grid h-20 w-full grid-cols-2 overflow-hidden rounded-xl border border-border-subtle"
        >
            <SpatialCanvasPreview
                surface="bg-[#fafafa]"
                island="bg-white"
                pill="bg-[#171717]"
                text="bg-black/15"
                border="border-black/[0.07]"
            />
            <SpatialCanvasPreview
                surface="bg-[#0a0a0a]"
                island="bg-[#161616]"
                pill="bg-[#ededed]"
                text="bg-white/15"
                border="border-white/[0.08]"
            />
        </div>
    );
};

const LayoutPreview = ({ mode, resolvedTheme }) => {
    const isDark = resolvedTheme === "dark";
    const surface = isDark ? "bg-[#0a0a0a]" : "bg-[#fafafa]";
    const chrome = isDark ? "bg-[#161616]" : "bg-white";
    const border = isDark ? "border-white/[0.08]" : "border-black/[0.07]";
    const pill = isDark ? "bg-[#ededed]" : "bg-[#171717]";
    const muted = isDark ? "bg-white/15" : "bg-black/15";
    const faint = isDark ? "bg-white/8" : "bg-black/[0.06]";

    if (mode === "sidebar") {
        return (
            <div
                aria-hidden="true"
                className={`flex h-20 w-full overflow-hidden rounded-xl border ${border} ${surface}`}
            >
                <div
                    className={`flex h-full w-[30%] shrink-0 flex-col justify-between border-r p-2 ${chrome} ${border}`}
                >
                    <div className="space-y-1.5">
                        <span className={`block h-1.5 w-7 rounded-full ${pill}`} />
                        <span className={`block h-1.5 w-full rounded-md ${muted}`} />
                        <span className={`block h-1 w-4/5 rounded-full ${faint}`} />
                        <span className={`block h-1 w-3/5 rounded-full ${faint}`} />
                    </div>
                    <div className="flex items-center gap-1">
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${pill}`} />
                        <span className={`h-1 w-6 rounded-full ${muted}`} />
                    </div>
                </div>
                <div className="flex flex-1 flex-col justify-between p-2.5">
                    <div className="space-y-1">
                        <span className={`block h-1.5 w-10 rounded-full ${pill}`} />
                        <span className={`block h-1 w-16 rounded-full ${muted}`} />
                    </div>
                    <div
                        className={`flex h-3.5 w-full items-center justify-between rounded-full border px-1.5 ${chrome} ${border}`}
                    >
                        <span className={`h-1 w-8 rounded-full ${muted}`} />
                        <span className={`h-2 w-2 rounded-full ${pill}`} />
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div
            aria-hidden="true"
            className={`h-20 w-full overflow-hidden rounded-xl border ${border}`}
        >
            <SpatialCanvasPreview
                surface={surface}
                island={chrome}
                pill={pill}
                text={muted}
                border={border}
            />
        </div>
    );
};

const ACCENT_PRESETS = [
    { id: "mono", lightSwatch: "#171717", darkSwatch: "#ededed" },
    { id: "blue", lightSwatch: "#2563eb", darkSwatch: "#60a5fa" },
    { id: "emerald", lightSwatch: "#059669", darkSwatch: "#34d399" },
    { id: "violet", lightSwatch: "#7c3aed", darkSwatch: "#a78bfa" },
    { id: "amber", lightSwatch: "#d97706", darkSwatch: "#fbbf24" },
    { id: "rose", lightSwatch: "#e11d48", darkSwatch: "#fb7185" },
];

/**
 * Spatial Personal Hub & Settings Studio (v2):
 * Replaces the legacy left-sidebar-tabs + right-box modal with:
 * - Top Identity & Quick-Theme Masthead
 * - Floating Horizontal Dynamic Pill Dock (spring active/hover capsules + arrow keys)
 * - Directional spring-animated content stage
 */
const ProfileModal = ({
    open,
    onClose,
    initialTab = "account",
    themeMode,
    resolvedTheme,
    onThemeModeChange,
    accentColor = "mono",
    onAccentColorChange,
    navLayout = "top",
    onNavLayoutChange,
}) => {
    const { t } = useTranslation();
    const { userInfo } = useAuthSession();
    const reduceMotion = useReducedMotion();
    const skipMotion =
        Boolean(reduceMotion) || import.meta.env.MODE === "test";
    const [activeTab, setActiveTab] = useState("account");
    const [direction, setDirection] = useState(0);
    const [points, setPoints] = useState(null);
    const tabRefs = useRef(new Map());

    useEffect(() => {
        if (!open) return;
        const activeEl = tabRefs.current.get(activeTab);
        if (typeof activeEl?.scrollIntoView === "function") {
            activeEl.scrollIntoView({
                behavior: skipMotion ? "auto" : "smooth",
                block: "nearest",
            });
        }
    }, [activeTab, open, skipMotion]);

    useEffect(() => {
        if (open) {
            setActiveTab(initialTab);
            setDirection(0);
        }
    }, [initialTab, open]);

    useEffect(() => {
        if (!open) return undefined;
        let active = true;
        getPointsOverview({ _silent: true })
            .then((data) => active && setPoints(data))
            .catch(() => {});
        return () => {
            active = false;
        };
    }, [open, userInfo?.id]);

    const selectTab = (nextId) => {
        if (nextId === activeTab) return;
        const prevIdx = TABS.findIndex((item) => item.id === activeTab);
        const nextIdx = TABS.findIndex((item) => item.id === nextId);
        setDirection(nextIdx >= prevIdx ? 1 : -1);
        setActiveTab(nextId);
    };

    const handleDockKeyDown = (event, index) => {
        const isNext =
            event.key === "ArrowDown" || event.key === "ArrowRight";
        const isPrev = event.key === "ArrowUp" || event.key === "ArrowLeft";
        if (!isNext && !isPrev) return;
        event.preventDefault();
        const delta = isNext ? 1 : -1;
        const nextIdx = (index + delta + TABS.length) % TABS.length;
        selectTab(TABS[nextIdx].id);
    };

    const displayName =
        userInfo?.nickname || userInfo?.username || t("profile.title");
    const avatarText = displayName.slice(0, 2).toUpperCase();
    const tier = userInfo?.tier || t("blog.agentChat.tierFree", "FREE");
    const isPaidTier =
        Boolean(userInfo?.tier) &&
        String(userInfo.tier).toUpperCase() !== "FREE";
    const TierIcon = isPaidTier ? Crown : Badge;

    const renderActivePanel = () => {
        if (activeTab === "subscription") {
            return (
                <Suspense fallback={<PageSkeleton variant="cards" compact />}>
                    <MiniSubscriptionPanel />
                </Suspense>
            );
        }
        if (activeTab === "orders") {
            return (
                <Suspense fallback={<PageSkeleton variant="list" compact />}>
                    <MiniOrdersPanel />
                </Suspense>
            );
        }
        if (activeTab === "account") return <AccountInfoPanel />;
        if (activeTab === "security") return <PasswordSettingsPanel />;
        if (activeTab === "authenticator") {
            return (
                <Suspense fallback={<PageSkeleton variant="cards" compact />}>
                    <WorkspaceAuthenticatorPage embedded />
                </Suspense>
            );
        }
        if (activeTab === "notifications") return <TaskEmailPanel />;
        if (activeTab === "mcp") return <McpAuthorizationPanel />;
        if (activeTab === "platforms") {
            return (
                <Suspense fallback={<PageSkeleton variant="cards" compact />}>
                    <PlatformConnectionsPanel />
                </Suspense>
            );
        }
        if (activeTab === "preferences") return <LanguagePreferencesPanel />;
        if (activeTab === "appearance") {
            return (
                <section className="space-y-6">
                    <div>
                        <div className="text-title font-semibold tracking-tight text-ink">
                            {t("profile.appearance.title")}
                        </div>
                        <div className="mt-1 text-caption leading-5 text-ink-muted">
                            {t("profile.appearance.description")}
                        </div>
                    </div>

                    <div
                        role="group"
                        aria-label={t("profile.appearance.title")}
                        className="grid gap-3.5 sm:grid-cols-3"
                    >
                        {[
                            { id: "light", icon: Sun },
                            { id: "dark", icon: Moon },
                            { id: "system", icon: Monitor },
                        ].map(({ id, icon: Icon }) => {
                            const selected = themeMode === id;
                            return (
                                <button
                                    key={id}
                                    type="button"
                                    aria-pressed={selected}
                                    onClick={(event) =>
                                        onThemeModeChange?.(id, event)
                                    }
                                    className={`group relative flex flex-col gap-3 rounded-card border p-3 text-left transition-colors duration-150 ${
                                        selected
                                            ? "border-brand bg-brand-soft/60 text-ink shadow-subtle"
                                            : "border-border-subtle bg-surface/50 text-ink-secondary hover:border-border-strong hover:bg-surface-hover hover:text-ink"
                                    }`}
                                >
                                    <ThemePreview mode={id} />
                                    <div className="flex items-center justify-between gap-2 px-0.5">
                                        <span className="flex items-center gap-1.5 text-caption font-semibold">
                                            <Icon
                                                className={`h-3.5 w-3.5 ${
                                                    selected
                                                        ? "text-brand"
                                                        : "text-ink-muted"
                                                }`}
                                                aria-hidden="true"
                                            />
                                            {t(`profile.appearance.${id}`)}
                                        </span>
                                        {selected ? (
                                            <span className="grid h-4 w-4 place-items-center rounded-full bg-brand text-brand-contrast">
                                                <Check
                                                    className="h-2.5 w-2.5"
                                                    aria-hidden="true"
                                                />
                                            </span>
                                        ) : null}
                                    </div>
                                </button>
                            );
                        })}
                    </div>

                    {onAccentColorChange ? (
                        <div className="space-y-3 border-t border-border-subtle pt-5">
                            <div>
                                <div className="text-body font-semibold text-ink">
                                    {t("profile.appearance.accentTitle")}
                                </div>
                                <div className="mt-1 text-caption leading-5 text-ink-muted">
                                    {t("profile.appearance.accentDescription")}
                                </div>
                            </div>
                            <div
                                role="group"
                                aria-label={t("profile.appearance.accentTitle")}
                                className="flex flex-wrap gap-2"
                            >
                                {ACCENT_PRESETS.map((preset) => {
                                    const selected = accentColor === preset.id;
                                    const swatch =
                                        resolvedTheme === "dark"
                                            ? preset.darkSwatch
                                            : preset.lightSwatch;
                                    return (
                                        <button
                                            key={preset.id}
                                            type="button"
                                            aria-pressed={selected}
                                            onClick={(event) =>
                                                onAccentColorChange(
                                                    preset.id,
                                                    event,
                                                )
                                            }
                                            className={`inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-caption font-medium transition-colors duration-150 ${
                                                selected
                                                    ? "border-brand bg-brand-soft text-ink shadow-subtle"
                                                    : "border-border-subtle bg-surface/60 text-ink-secondary hover:border-border-strong hover:bg-surface-hover hover:text-ink"
                                            }`}
                                        >
                                            <span
                                                className="grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full ring-1 ring-black/10 dark:ring-white/20"
                                                style={{
                                                    backgroundColor: swatch,
                                                }}
                                                aria-hidden="true"
                                            >
                                                {selected ? (
                                                    <Check
                                                        className={`h-2.5 w-2.5 ${
                                                            resolvedTheme ===
                                                                "dark" &&
                                                            preset.id === "mono"
                                                                ? "text-[#0a0a0a]"
                                                                : "text-white"
                                                        }`}
                                                    />
                                                ) : null}
                                            </span>
                                            <span>
                                                {t(
                                                    `profile.appearance.accents.${preset.id}`,
                                                )}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    ) : null}

                    {onNavLayoutChange ? (
                        <div className="space-y-3 border-t border-border-subtle pt-5">
                            <div>
                                <div className="text-body font-semibold text-ink">
                                    {t("profile.appearance.layoutTitle")}
                                </div>
                                <div className="mt-1 text-caption leading-5 text-ink-muted">
                                    {t("profile.appearance.layoutDescription")}
                                </div>
                            </div>
                            <div
                                role="group"
                                aria-label={t("profile.appearance.layoutTitle")}
                                className="grid gap-3.5 sm:grid-cols-2"
                            >
                                {[
                                    { id: "top", icon: PanelTop },
                                    { id: "sidebar", icon: PanelLeft },
                                ].map(({ id, icon: Icon }) => {
                                    const selected = navLayout === id;
                                    return (
                                        <button
                                            key={id}
                                            type="button"
                                            aria-pressed={selected}
                                            onClick={() => onNavLayoutChange(id)}
                                            className={`group relative flex flex-col gap-3 rounded-card border p-3 text-left transition-colors duration-150 ${
                                                selected
                                                    ? "border-brand bg-brand-soft/60 text-ink shadow-subtle"
                                                    : "border-border-subtle bg-surface/50 text-ink-secondary hover:border-border-strong hover:bg-surface-hover hover:text-ink"
                                            }`}
                                        >
                                            <LayoutPreview
                                                mode={id}
                                                resolvedTheme={resolvedTheme}
                                            />
                                            <div className="flex items-center justify-between gap-2 px-0.5">
                                                <span className="flex items-center gap-1.5 text-caption font-semibold">
                                                    <Icon
                                                        className={`h-3.5 w-3.5 ${
                                                            selected
                                                                ? "text-brand"
                                                                : "text-ink-muted"
                                                        }`}
                                                        aria-hidden="true"
                                                    />
                                                    {t(
                                                        `profile.appearance.layouts.${id}`,
                                                    )}
                                                </span>
                                                {selected ? (
                                                    <span className="grid h-4 w-4 place-items-center rounded-full bg-brand text-brand-contrast">
                                                        <Check
                                                            className="h-2.5 w-2.5"
                                                            aria-hidden="true"
                                                        />
                                                    </span>
                                                ) : null}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    ) : null}

                    <div className="rounded-xl border border-border-subtle bg-surface/50 px-4 py-3 text-caption leading-5 text-ink-muted">
                        {themeMode === "system"
                            ? t("profile.appearance.systemStatus", {
                                  mode: t(
                                      `profile.appearance.${resolvedTheme}`,
                                  ),
                              })
                            : t("profile.appearance.savedHint")}
                    </div>
                </section>
            );
        }
        return null;
    };

    return (
        <Modal
            isOpen={open}
            onClose={onClose}
            chromeless
            ariaLabel={t("workspace.settings")}
            width="max-w-4xl"
            height={680}
            bodyScrollable={false}
            className="bg-canvas"
        >
            <div className="flex h-full min-h-0 flex-col">
                {/* Spatial Identity Masthead + Quick Theme Switcher */}
                <div className="shrink-0 border-b border-border-subtle bg-surface/40 px-5 py-3.5 sm:px-6">
                    <div className="flex items-center justify-between gap-3">
                        <button
                            type="button"
                            onClick={() => selectTab("account")}
                            className="group flex min-w-0 items-center gap-3 rounded-full pr-2 text-left transition-opacity hover:opacity-90"
                        >
                            <span className="relative grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-surface-muted text-body font-semibold uppercase text-ink ring-1 ring-border">
                                {avatarText}
                                {userInfo?.avatar ? (
                                    <img
                                        src={userInfo.avatar}
                                        alt=""
                                        className="absolute inset-0 h-full w-full object-cover"
                                    />
                                ) : null}
                            </span>
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="truncate text-title font-semibold tracking-tight text-ink">
                                        {displayName}
                                    </span>
                                    <span className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface-elevated px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-ink-secondary">
                                        <TierIcon
                                            className={`h-2.5 w-2.5 ${isPaidTier ? "text-brand" : "text-ink-muted"}`}
                                            aria-hidden="true"
                                        />
                                        {tier}
                                    </span>
                                </div>
                                <div className="truncate text-micro text-ink-muted">
                                    {userInfo?.email ||
                                        userInfo?.username ||
                                        t("profile.subtitle")}
                                </div>
                            </div>
                        </button>

                        <div className="flex shrink-0 items-center gap-2">
                            {points ? (
                                <button
                                    type="button"
                                    onClick={() => selectTab("subscription")}
                                    className="hidden h-8 items-center gap-2 rounded-full border border-border-subtle bg-surface px-3 text-micro transition-colors hover:border-border-strong hover:bg-surface-elevated sm:inline-flex"
                                    title={t("webAccount.subscription")}
                                >
                                    <span className="text-ink-muted">
                                        {t("workspace.points")}
                                    </span>
                                    <span
                                        className="h-3 w-px bg-border-subtle"
                                        aria-hidden="true"
                                    />
                                    <span className="font-semibold tabular-nums text-ink">
                                        {formatPoints(points.balance)}
                                    </span>
                                </button>
                            ) : null}

                            {onThemeModeChange ? (
                                <div
                                    role="group"
                                    aria-label={t("profile.appearance.title")}
                                    className="relative hidden items-center gap-0.5 rounded-full border border-border-subtle bg-surface p-0.5 sm:flex"
                                >
                                    {[
                                        { id: "light", icon: Sun },
                                        { id: "dark", icon: Moon },
                                        { id: "system", icon: Monitor },
                                    ].map(({ id, icon: Icon }) => {
                                        const active = themeMode === id;
                                        const label = t(
                                            `profile.appearance.${id}`,
                                        );
                                        return (
                                            <button
                                                key={id}
                                                type="button"
                                                title={label}
                                                aria-label={label}
                                                aria-pressed={active}
                                                onClick={(event) =>
                                                    onThemeModeChange(id, event)
                                                }
                                                className={`relative grid h-7 w-7 place-items-center rounded-full transition-colors duration-150 ${
                                                    active
                                                        ? "bg-surface-elevated text-ink shadow-subtle ring-1 ring-border-subtle"
                                                        : "text-ink-muted hover:text-ink"
                                                }`}
                                            >
                                                <Icon
                                                    className={`h-3.5 w-3.5 transition-colors duration-150 ${
                                                        active
                                                            ? "text-brand"
                                                            : ""
                                                    }`}
                                                    aria-hidden="true"
                                                />
                                            </button>
                                        );
                                    })}
                                </div>
                            ) : null}

                            <button
                                type="button"
                                onClick={onClose}
                                aria-label={t("common.aria.close", "Close")}
                                className="grid h-8 w-8 place-items-center rounded-full border border-transparent text-ink-muted transition-colors duration-150 hover:border-border-subtle hover:bg-surface-hover hover:text-ink"
                            >
                                <X className="h-4 w-4" aria-hidden="true" />
                            </button>
                        </div>
                    </div>
                </div>

                {/* Left-Right Studio Body: Always Vertical Left Navigation Rail + Content Stage */}
                <div className="flex min-h-0 flex-1 flex-row">
                    <nav
                        aria-label={t("workspace.settings")}
                        className="relative w-14 shrink-0 border-r border-border-subtle bg-surface/40 p-2 min-[480px]:w-44 min-[480px]:p-3 md:w-52"
                    >
                        <div
                            role="tablist"
                            aria-orientation="vertical"
                            aria-label={t("workspace.settings")}
                            className="flex h-full flex-col gap-0.5 overflow-y-auto overflow-x-hidden custom-scrollbar"
                        >
                            {TABS.map((tab, index) => {
                                const Icon = tab.icon;
                                const active = activeTab === tab.id;
                                const label = t(`profile.nav.${tab.id}`);
                                return (
                                    <button
                                        key={tab.id}
                                        ref={(node) => {
                                            if (node)
                                                tabRefs.current.set(
                                                    tab.id,
                                                    node,
                                                );
                                            else tabRefs.current.delete(tab.id);
                                        }}
                                        type="button"
                                        role="tab"
                                        aria-selected={active}
                                        aria-label={label}
                                        title={label}
                                        tabIndex={active ? 0 : -1}
                                        onKeyDown={(event) =>
                                            handleDockKeyDown(event, index)
                                        }
                                        onClick={() => selectTab(tab.id)}
                                        className={`relative flex h-9 w-full shrink-0 items-center justify-center rounded-xl px-2 text-left text-caption font-medium transition-colors duration-150 min-[480px]:justify-start min-[480px]:gap-2.5 min-[480px]:px-3 ${
                                            active
                                                ? "bg-brand-soft text-brand-fg"
                                                : "text-ink-secondary hover:bg-surface-hover hover:text-ink"
                                        }`}
                                    >
                                        <Icon
                                            className={`h-4 w-4 shrink-0 ${
                                                active
                                                    ? "text-brand"
                                                    : "text-ink-muted"
                                            }`}
                                            aria-hidden="true"
                                        />
                                        <span className="hidden truncate min-[480px]:inline">
                                            {label}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </nav>

                    {/* Directional Spatial Stage */}
                    <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain custom-scrollbar px-4 py-5 sm:px-6 lg:px-8">
                        <div className="mx-auto w-full max-w-2xl">
                            {skipMotion ? (
                                renderActivePanel()
                            ) : (
                                <AnimatePresence
                                    mode="wait"
                                    initial={false}
                                    custom={direction}
                                >
                                    <motion.div
                                        key={activeTab}
                                        custom={direction}
                                        initial={{
                                            opacity: 0,
                                            y:
                                                direction === 0
                                                    ? 6
                                                    : direction * 12,
                                        }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{
                                            opacity: 0,
                                            y:
                                                direction === 0
                                                    ? 0
                                                    : direction * -8,
                                            transition: { duration: 0.12 },
                                        }}
                                        transition={STAGE_SPRING}
                                    >
                                        {renderActivePanel()}
                                    </motion.div>
                                </AnimatePresence>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </Modal>
    );
};

export default ProfileModal;
