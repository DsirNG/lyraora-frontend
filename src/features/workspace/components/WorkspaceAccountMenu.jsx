import React, { useEffect, useId, useRef, useState } from "react";
import PropTypes from "prop-types";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
    ArrowUpRight,
    Badge,
    ChevronDown,
    ChevronRight,
    CreditCard,
    Crown,
    Loader2,
    LogOut,
    PenLine,
    Receipt,
    Settings2,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { logout } from "@features/auth";
import { formatPoints, getPointsOverview } from "@features/account";
import { useToast } from "@shared/hooks/useToast";

const MENU_SPRING = {
    type: "spring",
    stiffness: 520,
    damping: 36,
    mass: 0.72,
};

const HOVER_SPRING = {
    type: "spring",
    stiffness: 540,
    damping: 38,
    mass: 0.65,
};

const WorkspaceAccountMenu = ({
    userInfo,
    onOpenSettings,
    collapsed = false,
    compact = false,
    placement = "top",
}) => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const toast = useToast();
    const reduceMotion = useReducedMotion();
    const skipMotion =
        Boolean(reduceMotion) || import.meta.env.MODE === "test";
    const menuId = useId();
    const rootRef = useRef(null);
    const triggerRef = useRef(null);
    const [menuOpen, setMenuOpen] = useState(false);
    const [hoveredItem, setHoveredItem] = useState(null);
    const [loggingOut, setLoggingOut] = useState(false);
    const [points, setPoints] = useState(null);

    const displayName =
        userInfo?.nickname || userInfo?.username || t("blog.agentChat.user");
    const avatarText = displayName.slice(0, 2).toUpperCase();
    const tier = userInfo?.tier || t("blog.agentChat.tierFree");
    const isPaidTier =
        Boolean(userInfo?.tier) &&
        String(userInfo.tier).toUpperCase() !== "FREE";
    const TierIcon = isPaidTier ? Crown : Badge;

    useEffect(() => {
        if (!menuOpen) {
            setHoveredItem(null);
            return undefined;
        }

        const closeOnOutsidePointer = (event) => {
            if (!rootRef.current?.contains(event.target)) setMenuOpen(false);
        };
        const closeOnEscape = (event) => {
            if (event.key !== "Escape") return;
            setMenuOpen(false);
            triggerRef.current?.focus();
        };

        document.addEventListener("pointerdown", closeOnOutsidePointer);
        document.addEventListener("keydown", closeOnEscape);
        return () => {
            document.removeEventListener("pointerdown", closeOnOutsidePointer);
            document.removeEventListener("keydown", closeOnEscape);
        };
    }, [menuOpen]);

    useEffect(() => {
        if (!menuOpen) return undefined;
        let active = true;
        getPointsOverview({ _silent: true })
            .then((data) => active && setPoints(data))
            .catch(() => {});
        return () => {
            active = false;
        };
    }, [menuOpen, userInfo?.id]);

    const handleLogout = async () => {
        setLoggingOut(true);
        try {
            await logout();
            navigate("/", { replace: true });
        } catch {
            setLoggingOut(false);
            toast.error(t("workspace.logoutFailed"));
        }
    };

    const avatar = (
        <span
            className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-surface-muted font-semibold uppercase text-ink ring-1 ring-border ${compact ? "h-7 w-7 text-[11px]" : "h-6 w-6 text-[10px]"}`}
        >
            {avatarText}
            {userInfo?.avatar ? (
                <img
                    src={userInfo.avatar}
                    alt=""
                    className="absolute inset-0 h-full w-full object-cover"
                />
            ) : null}
        </span>
    );

    const isTopBar = placement === "bottom";
    const menuPositionCls =
        compact || isTopBar
            ? "right-0 top-full mt-2 origin-top-right"
            : "bottom-full left-0 mb-2 origin-bottom-left";

    const menuActions = [
        {
            id: "creator",
            icon: PenLine,
            label: t("workspace.creatorCenter"),
            onSelect: () => navigate("/creator"),
        },
        {
            id: "subscription",
            icon: CreditCard,
            label: t("webAccount.subscription"),
            onSelect: () => onOpenSettings("subscription"),
        },
        {
            id: "orders",
            icon: Receipt,
            label: t("webAccount.orders"),
            onSelect: () => onOpenSettings("orders"),
        },
        {
            id: "settings",
            icon: Settings2,
            label: t("workspace.settings"),
            onSelect: () => onOpenSettings(),
        },
    ];

    const renderMenuCard = () => (
        <>
            <button
                type="button"
                onClick={() => {
                    setMenuOpen(false);
                    onOpenSettings("account");
                }}
                className="hover-theme-pill group/profile flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors"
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
                <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-body font-semibold text-ink">
                            {displayName}
                        </span>
                        <span
                            title={t("workspace.accountMenu.subscriptionTier")}
                            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border-subtle bg-brand-soft/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-brand-fg"
                        >
                            <TierIcon
                                className={`h-2.5 w-2.5 ${isPaidTier ? "text-brand" : "text-ink-muted"}`}
                                aria-hidden="true"
                            />
                            {tier}
                        </span>
                    </span>
                    <span className="mt-0.5 block truncate text-micro text-ink-muted">
                        {userInfo?.email || userInfo?.username || "—"}
                    </span>
                </span>
                <ArrowUpRight
                    className="h-3.5 w-3.5 shrink-0 text-ink-faint transition-transform duration-150 group-hover/profile:translate-x-0.5 group-hover/profile:-translate-y-0.5 group-hover/profile:text-ink"
                    aria-hidden="true"
                />
            </button>

            <div className="my-1.5 px-0.5">
                <button
                    type="button"
                    onClick={() => {
                        setMenuOpen(false);
                        onOpenSettings("subscription");
                    }}
                    className="hover-theme-pill group/points flex w-full items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface/60 px-3 py-2 text-left transition-colors duration-150 hover:border-border-strong"
                >
                    <span className="text-caption font-medium text-ink-muted">
                        {t("workspace.points")}
                    </span>
                    <span className="flex items-center gap-1.5">
                        <span className="text-body font-semibold tabular-nums text-ink">
                            {points ? formatPoints(points.balance) : "—"}
                        </span>
                        <ChevronRight
                            className="h-3.5 w-3.5 shrink-0 text-ink-faint transition-transform duration-150 group-hover/points:translate-x-0.5 group-hover/points:text-ink"
                            aria-hidden="true"
                        />
                    </span>
                </button>
            </div>

            <div
                onMouseLeave={() => setHoveredItem(null)}
                className="space-y-0.5 border-t border-border-subtle pt-1.5"
            >
                {menuActions.map((item) => {
                    const Icon = item.icon;
                    const hovered = hoveredItem === item.id;
                    return (
                        <button
                            key={item.id}
                            type="button"
                            role="menuitem"
                            onMouseEnter={() => setHoveredItem(item.id)}
                            onClick={() => {
                                setMenuOpen(false);
                                item.onSelect();
                            }}
                            className="group/item relative flex min-h-9 w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left text-caption font-medium text-ink-secondary transition-colors duration-150 hover:text-ink"
                        >
                            {hovered ? (
                                <motion.span
                                    layoutId={`account-menu-hover-${menuId}`}
                                    aria-hidden="true"
                                    transition={
                                        reduceMotion
                                            ? { duration: 0 }
                                            : HOVER_SPRING
                                    }
                                    className="theme-pill-hover pointer-events-none absolute inset-0 rounded-xl"
                                />
                            ) : null}
                            <span className="relative z-10 flex items-center gap-2.5">
                                <Icon
                                    className="h-4 w-4 text-ink-muted transition-colors duration-150 group-hover/item:text-ink"
                                    aria-hidden="true"
                                />
                                <span>{item.label}</span>
                            </span>
                            <ChevronRight
                                className="relative z-10 h-3.5 w-3.5 shrink-0 text-ink-faint opacity-0 transition-all duration-150 group-hover/item:translate-x-0.5 group-hover/item:opacity-100"
                                aria-hidden="true"
                            />
                        </button>
                    );
                })}
            </div>

            <div className="mt-1.5 border-t border-border-subtle pt-1.5">
                <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    disabled={loggingOut}
                    className="flex min-h-9 w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-caption font-medium text-danger transition-colors duration-150 hover:bg-danger-soft disabled:opacity-60"
                >
                    {loggingOut ? (
                        <Loader2
                            className="h-4 w-4 animate-spin"
                            aria-hidden="true"
                        />
                    ) : (
                        <LogOut className="h-4 w-4" aria-hidden="true" />
                    )}
                    {t("nav.logout")}
                </button>
            </div>
        </>
    );

    const menuCls = `spatial-glass-card absolute z-[var(--z-popover,1100)] w-72 max-w-[calc(100vw-1.5rem)] rounded-panel p-2 ${menuPositionCls}`;

    return (
        <div ref={rootRef} className="relative">
            <button
                ref={triggerRef}
                type="button"
                aria-label={t("workspace.userMenu")}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-controls={menuOpen ? menuId : undefined}
                onClick={() => setMenuOpen((open) => !open)}
                title={collapsed || compact ? displayName : undefined}
                className={
                    compact
                        ? "grid h-8 w-8 place-items-center rounded-full text-ink transition-colors hover:bg-surface-hover"
                        : isTopBar
                          ? `group/account flex h-9 items-center gap-2 rounded-full pl-1 pr-2.5 text-left transition-all duration-150 active:scale-[0.98] ${
                                menuOpen
                                    ? "bg-surface-muted text-ink"
                                    : "text-ink-secondary hover:bg-surface-hover hover:text-ink"
                            }`
                          : `group/account flex min-h-11 items-center rounded-xl border text-left transition-all duration-150 active:scale-[0.985] ${
                                menuOpen
                                    ? "sidebar-pill-active bg-surface-muted"
                                    : "border-transparent hover:border-border hover:bg-surface-elevated hover:shadow-subtle"
                            } ${collapsed ? "mx-auto w-10 justify-center" : "w-full gap-2.5 px-2 py-1.5"}`
                }
            >
                {avatar}
                {!collapsed && !compact ? (
                    isTopBar ? (
                        <span className="hidden min-w-0 max-w-28 items-center gap-1.5 xl:flex">
                            <span className="truncate text-caption font-semibold text-ink">
                                {displayName}
                            </span>
                        </span>
                    ) : (
                        <span className="min-w-0 flex-1">
                            <span className="block truncate text-caption font-semibold text-ink">
                                {displayName}
                            </span>
                            <span className="mt-0.5 inline-flex max-w-full items-center rounded-full border border-border-subtle bg-surface-muted/70 px-1.5 py-[1px] text-[10px] font-medium uppercase tracking-wider text-ink-muted">
                                <span className="truncate">{tier}</span>
                            </span>
                        </span>
                    )
                ) : null}
                {!collapsed && !compact ? (
                    <ChevronDown
                        className={`h-3.5 w-3.5 shrink-0 text-ink-faint transition-all duration-150 group-hover/account:text-ink-secondary ${menuOpen ? "rotate-180 text-ink" : ""}`}
                        aria-hidden="true"
                    />
                ) : null}
            </button>

            {skipMotion ? (
                menuOpen ? (
                    <div
                        id={menuId}
                        role="menu"
                        aria-label={t("workspace.userMenu")}
                        className={menuCls}
                    >
                        {renderMenuCard()}
                    </div>
                ) : null
            ) : (
                <AnimatePresence>
                    {menuOpen ? (
                        <motion.div
                            key="workspace-account-menu"
                            id={menuId}
                            role="menu"
                            aria-label={t("workspace.userMenu")}
                            initial={{
                                opacity: 0,
                                scale: 0.94,
                                y: compact || isTopBar ? -6 : 6,
                            }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{
                                opacity: 0,
                                scale: 0.96,
                                y: compact || isTopBar ? -4 : 4,
                                transition: { duration: 0.14 },
                            }}
                            transition={MENU_SPRING}
                            className={menuCls}
                        >
                            {renderMenuCard()}
                        </motion.div>
                    ) : null}
                </AnimatePresence>
            )}
        </div>
    );
};

WorkspaceAccountMenu.propTypes = {
    userInfo: PropTypes.shape({
        avatar: PropTypes.string,
        email: PropTypes.string,
        id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
        nickname: PropTypes.string,
        role: PropTypes.string,
        tier: PropTypes.string,
        username: PropTypes.string,
    }),
    onOpenSettings: PropTypes.func.isRequired,
    collapsed: PropTypes.bool,
    compact: PropTypes.bool,
    placement: PropTypes.oneOf(["top", "bottom"]),
};

export default WorkspaceAccountMenu;
