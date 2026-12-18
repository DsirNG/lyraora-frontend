import { useState, Suspense } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import {
    Activity,
    ArrowLeft,
    CircleDollarSign,
    KeyRound,
    LayoutDashboard,
    Mail,
    Menu,
    MessagesSquare,
    PanelsTopLeft,
    Plug,
    ScrollText,
    Send,
    Server,
    SlidersHorizontal,
    Smartphone,
    Users,
    Volume2,
    Globe,
    Workflow,
    Image,
} from "lucide-react";
import Button from "@shared/ui/primitives/Button";
import Drawer from "@shared/ui/overlays/Drawer";
import PageSkeleton from "@shared/ui/feedback/PageSkeleton";

const FLUID_SPRING = {
    type: "spring",
    stiffness: 520,
    damping: 38,
    mass: 0.75,
};

const groups = [
    {
        key: "operations",
        items: [
            ["overview", "admin.ops.overview", LayoutDashboard],
            ["users", "admin.users.title", Users],
            ["usage", "admin.ops.usage", Activity],
            ["orders", "admin.ops.orders", CircleDollarSign],
            ["billing-rules", "admin.settings.titles.billing", CircleDollarSign],
            ["tasks", "admin.ops.tasks", Workflow],
            ["agent-conversations", "conversationDiagnostics.title", MessagesSquare],
            ["generation-tasks", "admin.ops.generationTasks", Image],
            ["logs", "admin.systemLogs.title", ScrollText],
        ],
    },
    {
        key: "services",
        items: [
            ["services", "admin.servicesHub.navTitle", Server],
            ["storage", "storage.title", Server],
            ["cloud-credentials", "cloudCredentials.title", KeyRound],
            ["mail", "admin.ops.mail", Mail],
            ["domains", "domains.title", Globe],
            ["agent-web-search", "webResearchAdmin.title", Globe],
            ["agent-voice", "voiceAdmin.title", Volume2],
            ["model-providers", "admin.providers.title", Server],
            ["model-pricing", "admin.pricing.title", CircleDollarSign],
            ["feature-model-configs", "admin.configs.title", SlidersHorizontal],
            ["model-playground", "admin.playground.title", MessagesSquare],
        ],
    },
    {
        key: "integrations",
        items: [
            ["payment-settings", "admin.settings.titles.payment", CircleDollarSign],
            ["platform-settings", "admin.settings.titles.platform", PanelsTopLeft],
            ["publishing-settings", "admin.settings.titles.publishing", Send],
            ["wechat-credential", "admin.wechatCredential.title", KeyRound],
            [
                "miniprogram-release",
                "admin.miniprogramRelease.title",
                Smartphone,
            ],
            ["plugins", "adminPlugins.title", Plug],
            ["mcp-servers", "admin.mcpServers.title", PanelsTopLeft],
        ],
    },
];

const ADMIN_ROUTE_PREFETCHERS = {
    overview: () => import("@features/admin/pages/AdminOverviewPage"),
    users: () => import("@features/admin/pages/AdminUsersPage"),
    usage: () => import("@features/admin/pages/AdminOperationsPage"),
    orders: () => import("@features/admin/pages/AdminOperationsPage"),
    "billing-rules": () => import("@features/admin/pages/AdminBusinessSettingsPage"),
    tasks: () => import("@features/admin/pages/AdminOperationsPage"),
    "agent-conversations": () =>
        import("@features/admin/pages/AdminConversationDiagnosticsPage"),
    "generation-tasks": () =>
        import("@features/admin/pages/AdminGenerationTasksPage"),
    logs: () => import("@features/admin/pages/AdminSystemLogsPage"),
    services: () => import("@features/admin/pages/AdminServicesPage"),
    storage: () => import("@features/admin/pages/AdminStoragePage"),
    "cloud-credentials": () =>
        import("@features/admin/pages/AdminCloudCredentialsPage"),
    mail: () => import("@features/admin/pages/AdminMailPage"),
    domains: () => import("@features/admin/pages/AdminDomainsPage"),
    "agent-web-search": () =>
        import("@features/admin/pages/AdminAgentWebSearchPage"),
    "agent-voice": () => import("@features/admin/pages/AdminAgentVoicePage"),
    "model-providers": () =>
        import("@features/admin/pages/AdminModelProvidersPage"),
    "model-pricing": () => import("@features/admin/pages/AdminModelPricingPage"),
    "feature-model-configs": () =>
        import("@features/admin/pages/AdminFeatureModelConfigsPage"),
    "model-playground": () =>
        import("@features/admin/pages/AdminModelPlaygroundPage"),
    "payment-settings": () =>
        import("@features/admin/pages/AdminBusinessSettingsPage"),
    "platform-settings": () =>
        import("@features/admin/pages/AdminRuntimeSettingsPage"),
    "publishing-settings": () =>
        import("@features/admin/pages/AdminBusinessSettingsPage"),
    "wechat-credential": () =>
        import("@features/admin/pages/AdminWechatCredentialPage"),
    "miniprogram-release": () =>
        import("@features/admin/pages/AdminMiniprogramReleasePage"),
    plugins: () => import("@features/admin/pages/AdminPluginsPage"),
    "mcp-servers": () => import("@features/admin/pages/AdminMcpServersPage"),
};

const prefetchedAdminRoutes = new Set();
const prefetchAdminRoute = (to) => {
    if (prefetchedAdminRoutes.has(to)) return;
    const loader = ADMIN_ROUTE_PREFETCHERS[to];
    if (!loader) return;
    prefetchedAdminRoutes.add(to);
    loader().catch(() => {
        prefetchedAdminRoutes.delete(to);
    });
};

const AdminNavGroups = ({ t, onNavigate, layoutPrefix = "desktop" }) => {
    const [hoveredTo, setHoveredTo] = useState(null);
    const reduceMotion = useReducedMotion();

    return (
        <div
            onMouseLeave={() => setHoveredTo(null)}
            className="flex flex-col gap-5"
        >
            {groups.map((group) => (
                <div key={group.key}>
                    <div className="px-2.5 pb-1.5 text-micro font-medium uppercase tracking-[0.12em] text-ink-faint">
                        {t(`admin.ops.group.${group.key}`)}
                    </div>
                    <div className="space-y-0.5">
                        {group.items.map(([to, label, Icon]) => (
                            <NavLink
                                key={to}
                                to={to}
                                onClick={onNavigate}
                                onMouseEnter={() => {
                                    setHoveredTo(to);
                                    prefetchAdminRoute(to);
                                }}
                                onFocus={() => prefetchAdminRoute(to)}
                                className={({ isActive }) =>
                                    `group relative flex min-h-[44px] h-11 min-w-0 items-center gap-2.5 rounded-xl px-2.5 text-body transition-all duration-150 active:scale-[0.985] md:h-9 md:min-h-0 ${
                                        isActive
                                            ? "sidebar-pill-active bg-surface-muted font-semibold text-ink"
                                            : "border border-transparent text-ink-secondary hover:text-ink"
                                    }`
                                }
                            >
                                {({ isActive }) => (
                                    <>
                                        {hoveredTo === to && !isActive ? (
                                            <motion.span
                                                layoutId={`admin-nav-hover-${layoutPrefix}`}
                                                aria-hidden="true"
                                                transition={
                                                    reduceMotion
                                                        ? { duration: 0 }
                                                        : FLUID_SPRING
                                                }
                                                className="pointer-events-none absolute inset-0 rounded-xl bg-surface-hover"
                                            />
                                        ) : null}
                                        {isActive ? (
                                            <motion.span
                                                layoutId={`admin-nav-active-${layoutPrefix}`}
                                                aria-hidden="true"
                                                transition={
                                                    reduceMotion
                                                        ? { duration: 0 }
                                                        : FLUID_SPRING
                                                }
                                                className="pointer-events-none absolute left-1 top-1/2 z-10 h-4 w-[2.5px] -translate-y-1/2 rounded-full bg-brand"
                                            />
                                        ) : null}
                                        <Icon
                                            className={`relative z-10 h-4 w-4 shrink-0 transition-all duration-150 ${
                                                isActive
                                                    ? "text-ink"
                                                    : "text-ink-muted group-hover:scale-105 group-hover:text-ink"
                                            }`}
                                            aria-hidden="true"
                                        />
                                        <span className="relative z-10 truncate">
                                            {t(label)}
                                        </span>
                                    </>
                                )}
                            </NavLink>
                        ))}
                    </div>
                </div>
            ))}
        </div>
    );
};

export default function AdminLayout() {
    const { t } = useTranslation();
    const location = useLocation();
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    const activeRoute = groups
        .flatMap((group) => group.items)
        .find(([to]) => {
            const path = location.pathname.replace(/^\/admin\/?/, "");
            return path === to || path.startsWith(`${to}/`);
        });
    const currentPageTitle = activeRoute
        ? t(activeRoute[1])
        : t("admin.menuLabel");

    return (
        <div className="flex h-dvh min-h-0 min-w-0 flex-col overflow-hidden bg-canvas md:flex-row">
            {/* Mobile top header */}
            <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border-subtle bg-canvas/95 px-3 pt-safe backdrop-blur-md md:hidden">
                <div className="flex h-12 min-w-0 flex-1 items-center gap-2">
                    <Button
                        variant="ghost"
                        size="sm"
                        icon={Menu}
                        aria-label={t("admin.ops.toggleMenu")}
                        aria-expanded={mobileMenuOpen}
                        onClick={() => setMobileMenuOpen(true)}
                    />
                    <div className="min-w-0 flex-1">
                        <div className="truncate text-body font-semibold text-ink">
                            {currentPageTitle}
                        </div>
                        <div className="truncate text-micro text-ink-faint">
                            {t("admin.menuLabel")}
                        </div>
                    </div>
                </div>
                <Link
                    to="/app"
                    className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full border border-border-subtle bg-surface px-3 text-micro font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
                >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t("admin.ops.backWorkspace")}</span>
                </Link>
            </header>

            {/* Mobile navigation drawer */}
            <Drawer
                isOpen={mobileMenuOpen}
                onClose={() => setMobileMenuOpen(false)}
                side="left"
                width="max-w-xs"
                title={t("admin.menuLabel")}
                description={t("admin.ops.workspace")}
                footer={
                    <Link
                        to="/app"
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-caption font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
                    >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        {t("admin.ops.backWorkspace")}
                    </Link>
                }
            >
                <nav aria-label={t("admin.menuLabel")}>
                    <AdminNavGroups
                        t={t}
                        layoutPrefix="mobile"
                        onNavigate={() => setMobileMenuOpen(false)}
                    />
                </nav>
            </Drawer>

            {/* Desktop sidebar */}
            <aside className="hidden h-full w-56 shrink-0 flex-col border-r border-border-subtle bg-surface px-2.5 py-3 md:flex">
                <div className="shrink-0 px-2.5 pb-4 pt-1">
                    <div className="text-title font-semibold tracking-tight text-ink">
                        {t("admin.menuLabel")}
                    </div>
                    <div className="mt-0.5 text-micro text-ink-faint">
                        {t("admin.ops.workspace")}
                    </div>
                </div>
                <nav
                    aria-label={t("admin.menuLabel")}
                    className="sidebar-scroll min-h-0 flex-1 overflow-y-auto pb-3 pr-0.5"
                >
                    <AdminNavGroups t={t} layoutPrefix="desktop" />
                </nav>
                <div className="shrink-0 border-t border-border-subtle pt-2.5">
                    <Link
                        to="/app"
                        className="flex h-9 items-center gap-2 rounded-xl px-2.5 text-caption font-medium text-ink-muted transition-all duration-150 hover:bg-surface-hover hover:text-ink active:scale-[0.985]"
                    >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        {t("admin.ops.backWorkspace")}
                    </Link>
                </div>
            </aside>

            <main className="min-h-0 min-w-0 flex-1 overflow-hidden bg-canvas">
                <Suspense fallback={<PageSkeleton variant="default" />}>
                    <Outlet />
                </Suspense>
            </main>
        </div>
    );
}
