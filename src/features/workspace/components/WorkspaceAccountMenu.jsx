import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import PropTypes from "prop-types";
import {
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
import Tooltip from "@shared/ui/overlays/Tooltip";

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
    const menuId = useId();
    const rootRef = useRef(null);
    const triggerRef = useRef(null);
    const menuRef = useRef(null);
    const [menuOpen, setMenuOpen] = useState(false);
    const [menuPosition, setMenuPosition] = useState(null);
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

    const isTopBar = placement === "bottom";

    const updateMenuPosition = useCallback(() => {
        const trigger = triggerRef.current;
        const menu = menuRef.current;
        if (!trigger || !menu) return;
        const rect = trigger.getBoundingClientRect();
        const gap = 8;
        const menuWidth = menu.offsetWidth || 288;
        const menuHeight = menu.offsetHeight || 320;
        const vw = window.innerWidth;
        const vh = window.innerHeight;

        const railRect = trigger
            .closest("[data-sidebar-rail]")
            ?.getBoundingClientRect();
        const expandedSidebarMenu = !collapsed && !compact && !isTopBar && Boolean(railRect || rect.width);
        const targetWidth = expandedSidebarMenu
            ? Math.max(188, rect.width || menuWidth)
            : collapsed && !compact && !isTopBar
              ? 256
              : menuWidth;
        const width = Math.min(targetWidth, vw - gap * 2);

        let left =
            compact || isTopBar
                ? rect.right - width
                : collapsed
                  ? (railRect
                        ? Math.max(rect.right, railRect.right)
                        : rect.right) + 8
                  : rect.left;
        left = Math.min(Math.max(left, gap), vw - gap - width);

        let top =
            compact || isTopBar
                ? rect.bottom + 8
                : collapsed
                  ? rect.bottom - menuHeight
                  : rect.top - menuHeight - 8;
        if (top < gap) top = Math.min(rect.bottom + 8, vh - menuHeight - gap);
        if (top + menuHeight > vh - gap) top = Math.max(gap, vh - menuHeight - gap);

        setMenuPosition({ top, left, width });
    }, [collapsed, compact, isTopBar]);

    useEffect(() => {
        if (!menuOpen) {
            setMenuPosition(null);
            return undefined;
        }

        const closeOnOutsidePointer = (event) => {
            if (
                !rootRef.current?.contains(event.target) &&
                !menuRef.current?.contains(event.target)
            ) {
                setMenuOpen(false);
            }
        };
        const closeOnEscape = (event) => {
            if (event.key !== "Escape") return;
            setMenuOpen(false);
            triggerRef.current?.focus({ preventScroll: true });
        };
        const closeOnScroll = (event) => {
            if (menuRef.current?.contains(event.target)) return;
            setMenuOpen(false);
        };

        const observer =
            typeof ResizeObserver !== "undefined" && triggerRef.current
                ? new ResizeObserver(updateMenuPosition)
                : null;
        if (observer && triggerRef.current) observer.observe(triggerRef.current);

        window.addEventListener("resize", updateMenuPosition);
        window.addEventListener("scroll", closeOnScroll, true);
        document.addEventListener("pointerdown", closeOnOutsidePointer);
        document.addEventListener("keydown", closeOnEscape);
        return () => {
            observer?.disconnect();
            window.removeEventListener("resize", updateMenuPosition);
            window.removeEventListener("scroll", closeOnScroll, true);
            document.removeEventListener("pointerdown", closeOnOutsidePointer);
            document.removeEventListener("keydown", closeOnEscape);
        };
    }, [menuOpen, updateMenuPosition]);

    useLayoutEffect(() => {
        if (menuOpen) updateMenuPosition();
    }, [menuOpen, points, updateMenuPosition]);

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
            className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-surface-muted font-semibold uppercase text-ink ${
                compact || collapsed ? "h-7 w-7 text-micro" : "h-6 w-6 text-micro"
            }`}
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

    const menuPositionCls =
        compact || isTopBar ? "origin-top-right" : "origin-bottom-left";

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
                className="group/profile flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-surface-hover"
            >
                <span className="relative grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-surface-muted text-caption font-semibold uppercase text-ink">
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
                            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-micro font-medium uppercase tracking-wider text-brand-fg"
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
            </button>

            <div className="my-1 px-0.5">
                <button
                    type="button"
                    onClick={() => {
                        setMenuOpen(false);
                        onOpenSettings("subscription");
                    }}
                    className="group/points flex w-full min-w-0 items-center justify-between gap-2 rounded-xl bg-surface-muted/50 px-3 py-2 text-left transition-colors duration-150 hover:bg-surface-hover"
                >
                    <span className="shrink-0 text-caption font-normal text-ink-muted">
                        {t("workspace.points")}
                    </span>
                    <span className="flex min-w-0 items-center gap-1">
                        <span className="truncate text-caption font-medium tabular-nums text-ink">
                            {points ? formatPoints(points.balance) : "—"}
                        </span>
                        <ChevronRight
                            className="h-3.5 w-3.5 shrink-0 text-ink-faint transition-colors duration-150 group-hover/points:text-ink"
                            aria-hidden="true"
                        />
                    </span>
                </button>
            </div>

            <div className="mt-1.5 space-y-0.5 pt-1">
                {menuActions.map((item) => {
                    const Icon = item.icon;
                    return (
                        <button
                            key={item.id}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                                setMenuOpen(false);
                                item.onSelect();
                            }}
                            className="group/item flex h-8 w-full items-center gap-2 rounded-menu-item px-2.5 text-left text-caption font-normal text-ink-secondary transition-colors duration-100 hover:bg-surface-hover hover:text-ink"
                        >
                            <Icon
                                className="h-3.5 w-3.5 shrink-0 text-ink-muted transition-colors duration-100 group-hover/item:text-ink"
                                aria-hidden="true"
                            />
                            <span className="truncate">{item.label}</span>
                        </button>
                    );
                })}
            </div>

            <div className="mt-1.5 pt-1">
                <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    disabled={loggingOut}
                    className="flex h-8 w-full items-center gap-2 rounded-menu-item px-2.5 text-left text-caption font-normal text-danger transition-colors duration-100 hover:bg-danger-soft disabled:opacity-60"
                >
                    {loggingOut ? (
                        <Loader2
                            className="h-3.5 w-3.5 shrink-0 animate-spin"
                            aria-hidden="true"
                        />
                    ) : (
                        <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    {t("nav.logout")}
                </button>
            </div>
        </>
    );

    const menuCls = `fixed z-[var(--z-popover,1100)] max-w-[calc(100vw-1.5rem)] rounded-card bg-surface-elevated p-2 shadow-float ${
        compact || isTopBar ? "w-72" : collapsed ? "w-64" : ""
    } ${menuPositionCls} ${menuPosition ? "" : "invisible"}`;
    const menuStyle = menuPosition
        ? {
              top: menuPosition.top,
              left: menuPosition.left,
              width: menuPosition.width,
          }
        : undefined;

    return (
        <div ref={rootRef} className={collapsed ? "relative flex justify-start" : "relative"}>
            <Tooltip
                content={displayName}
                placement={compact || isTopBar ? "bottom" : "right"}
                disabled={(!collapsed && !compact) || menuOpen}
                className={compact || isTopBar || collapsed ? "inline-flex" : "block w-full"}
            >
                <button
                    ref={triggerRef}
                    type="button"
                    aria-label={t("workspace.userMenu")}
                    aria-haspopup="menu"
                    aria-expanded={menuOpen}
                    aria-controls={menuOpen ? menuId : undefined}
                    onClick={() => setMenuOpen((open) => !open)}
                    className={
                    compact
                        ? "grid h-8 w-8 place-items-center rounded-full text-ink transition-colors hover:bg-surface-hover"
                        : isTopBar
                          ? `group/account flex h-9 items-center gap-2 rounded-full pl-1 pr-2.5 text-left transition-colors duration-150 ${
                                menuOpen
                                    ? "bg-surface-muted text-ink"
                                    : "text-ink-secondary hover:bg-surface-hover hover:text-ink"
                            }`
                          : collapsed
                            ? `grid h-10 w-10 place-items-center rounded-full transition-colors duration-150 ${
                                  menuOpen
                                      ? "bg-surface-muted text-ink"
                                      : "hover:bg-surface-hover"
                              }`
                            : `group/account flex min-h-11 w-full items-center justify-start gap-2.5 overflow-hidden rounded-xl px-2.5 py-1.5 text-left transition-colors duration-150 ${
                                  menuOpen
                                      ? "bg-surface-muted text-ink"
                                      : "hover:bg-surface-hover"
                              }`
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
            </Tooltip>

            {typeof document !== "undefined" && menuOpen
                ? createPortal(
                      <div
                          ref={menuRef}
                          id={menuId}
                          role="menu"
                          aria-label={t("workspace.userMenu")}
                          style={menuStyle}
                          className={menuCls}
                      >
                          {renderMenuCard()}
                      </div>,
                      document.body,
                  )
                : null}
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
