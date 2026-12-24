import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import PropTypes from "prop-types";
import {
    AnimatePresence,
    LayoutGroup,
    motion,
    useReducedMotion,
} from "framer-motion";
import {
    Blocks,
    Flame,
    FolderInput,
    History,
    Image,
    Loader2,
    Menu,
    MessageSquare,
    MessageSquareCode,
    PenLine,
    Pin,
    PinOff,
    Plus,
    Search,
    X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import WorkspaceConversationSearchModal from "./WorkspaceConversationSearchModal";
import WorkspaceAccountMenu from "./WorkspaceAccountMenu";
import WorkspaceProjects from "./WorkspaceProjects";
import RenameConversationModal from "./RenameConversationModal";

const FLUID_SPRING = {
    type: "spring",
    stiffness: 520,
    damping: 38,
    mass: 0.75,
};

const SQUEEZE_ENTER_TRANSITION = {
    width: { type: "spring", stiffness: 420, damping: 30, mass: 0.78 },
    scale: { type: "spring", stiffness: 460, damping: 25, mass: 0.72 },
    opacity: { duration: 0.18, ease: [0.16, 1, 0.3, 1] },
};

const SQUEEZE_EXIT_TRANSITION = {
    width: { duration: 0.22, ease: [0.4, 0, 0.2, 1] },
    scale: { duration: 0.18, ease: [0.4, 0, 1, 1] },
    opacity: { duration: 0.14, ease: "easeIn" },
};

const ISLAND_MOUNT_TRANSITION = {
    maxWidth: { type: "spring", stiffness: 260, damping: 28, mass: 0.9 },
    scale: { type: "spring", stiffness: 360, damping: 26, mass: 0.8 },
    y: { type: "spring", stiffness: 360, damping: 28, mass: 0.8 },
    opacity: { duration: 0.24, ease: [0.16, 1, 0.3, 1] },
};

const parseSessionTime = (value) => {
    if (!value) return 0;
    const parsed = new Date(
        typeof value === "string" ? value.replace(" ", "T") : value,
    ).getTime();
    return Number.isNaN(parsed) ? 0 : parsed;
};

const formatSessionTime = (value) => {
    const timestamp = parseSessionTime(value);
    if (!timestamp) return "";
    const date = new Date(timestamp);
    const now = new Date();
    if (date.toDateString() === now.toDateString()) {
        return date.toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
        });
    }
    return `${date.getMonth() + 1}/${date.getDate()}`;
};

const isMacPlatform = () =>
    typeof navigator !== "undefined" &&
    /Mac|iPod|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || "");

const SessionRow = ({
    session,
    active,
    hovered,
    onHoverStart,
    onSelect,
    onTogglePin,
    onRename,
    onMove,
    reduceMotion,
    t,
}) => {
    const pinned = Number(session.isPinned) === 1;
    const running = session.status === "running";
    const unread = !running && !active && Boolean(session.unread);
    const title = session.title || t("blog.agent.untitled", "未命名对话");

    return (
        <div
            onMouseEnter={onHoverStart}
            className={`group relative flex min-w-0 items-center rounded-xl transition-colors duration-150 ${
                active
                    ? "bg-brand-soft font-semibold text-brand-fg"
                    : "border border-transparent text-ink-secondary hover:text-ink"
            }`}
        >
            {hovered ? (
                <motion.span
                    layoutId="workspace-session-hover-pill"
                    aria-hidden="true"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: active ? 0 : 1 }}
                    transition={
                        reduceMotion
                            ? { duration: 0 }
                            : {
                                  layout: FLUID_SPRING,
                                  opacity: { duration: 0.14 },
                              }
                    }
                    className="theme-pill-hover pointer-events-none absolute inset-0 rounded-xl"
                />
            ) : null}

            {active ? (
                <motion.span
                    layoutId="workspace-session-active-bar"
                    aria-hidden="true"
                    transition={reduceMotion ? { duration: 0 } : FLUID_SPRING}
                    className="pointer-events-none absolute left-1 top-1/2 z-10 h-3.5 w-[2.5px] -translate-y-1/2 rounded-full bg-brand"
                />
            ) : null}

            <button
                type="button"
                onClick={() => onSelect(session.id)}
                className="relative z-10 flex min-h-[44px] min-w-0 flex-1 items-center gap-2 px-3 py-2 text-left transition-transform duration-100 active:scale-[0.99] lg:min-h-0"
            >
                {running || unread ? (
                    <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full bg-brand ${
                            running ? "animate-pulse" : ""
                        }`}
                    />
                ) : pinned ? (
                    <Pin
                        className="h-3 w-3 shrink-0 -rotate-12 text-ink-faint"
                        aria-hidden="true"
                    />
                ) : null}
                <span
                    className={`min-w-0 flex-1 truncate text-caption ${
                        active ? "font-semibold text-ink" : "font-normal"
                    }`}
                >
                    {title}
                </span>
                <span className="shrink-0 text-micro tabular-nums text-ink-faint transition-opacity duration-150 lg:group-hover:opacity-0 lg:group-focus-within:opacity-0">
                    {formatSessionTime(session.updatedAt || session.createdAt)}
                </span>
            </button>

            <div className="relative z-20 flex shrink-0 items-center gap-0.5 pr-1 lg:pointer-events-none lg:absolute lg:right-1.5 lg:top-1/2 lg:-translate-y-1/2 lg:rounded-lg lg:border lg:border-border-subtle lg:bg-surface-elevated/95 lg:p-0.5 lg:shadow-subtle lg:backdrop-blur-sm lg:opacity-0 lg:transition-all lg:duration-150 lg:group-hover:pointer-events-auto lg:group-hover:opacity-100 lg:group-focus-within:pointer-events-auto lg:group-focus-within:opacity-100">
                <button
                    type="button"
                    onClick={() => onTogglePin(session.id, !pinned)}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink lg:h-6 lg:w-6"
                    title={
                        pinned
                            ? t("workspace.agent.unpin", "取消置顶")
                            : t("workspace.agent.pin", "置顶")
                    }
                    aria-label={
                        pinned
                            ? t("workspace.agent.unpin", "取消置顶")
                            : t("workspace.agent.pin", "置顶")
                    }
                >
                    {pinned ? (
                        <PinOff className="h-3 w-3" aria-hidden="true" />
                    ) : (
                        <Pin className="h-3 w-3" aria-hidden="true" />
                    )}
                </button>
                <button
                    type="button"
                    onClick={() => onMove(session)}
                    disabled={running || session.status === "awaiting_approval"}
                    title={t(running || session.status === "awaiting_approval" ? "workspace.projects.busy" : "workspace.projects.move")}
                    aria-label={t("workspace.projects.move")}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-ink-muted hover:bg-surface-hover disabled:opacity-40 lg:h-6 lg:w-6"
                >
                    <FolderInput className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                    type="button"
                    onClick={() => onRename(session)}
                    aria-label={t("webAccount.rename")}
                    title={t("webAccount.rename")}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink lg:h-6 lg:w-6"
                >
                    <PenLine className="h-3 w-3" aria-hidden="true" />
                </button>
            </div>
        </div>
    );
};

SessionRow.propTypes = {
    session: PropTypes.shape({
        id: PropTypes.oneOfType([PropTypes.string, PropTypes.number])
            .isRequired,
        createdAt: PropTypes.string,
        isPinned: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
        status: PropTypes.string,
        title: PropTypes.string,
        unread: PropTypes.bool,
        updatedAt: PropTypes.string,
    }).isRequired,
    active: PropTypes.bool.isRequired,
    hovered: PropTypes.bool,
    onHoverStart: PropTypes.func,
    onSelect: PropTypes.func.isRequired,
    onTogglePin: PropTypes.func.isRequired,
    onMove: PropTypes.func,
    onRename: PropTypes.func,
    reduceMotion: PropTypes.bool,
    t: PropTypes.func.isRequired,
};

const WorkspaceSidebar = ({
    userInfo,
    sessions,
    activeConversationId,
    sessionsLoading,
    sessionsHasMore,
    sessionsLoadingMore,
    sessionsLoadError,
    sessionsLoadMoreError,
    onNewConversation,
    onSelectConversation,
    onTogglePin,
    onLoadSessions,
    onLoadMoreSessions,
    onOpenSettings,
    activeView,
    onSelectView,
    onRenameConversation,
    projects,
    onProjectChat,
    onOpenProjectKnowledge,
    chatEnabled = true,
}) => {
    const { t } = useTranslation();
    const reduceMotion = useReducedMotion();
    const sidebarInstanceId = useId();
    const [historyOpen, setHistoryOpen] = useState(false);
    const [narrowMenuOpen, setNarrowMenuOpen] = useState(false);
    const [historyPinned, setHistoryPinned] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);
    const [moving, setMoving] = useState(null);
    const [renaming, setRenaming] = useState(null);
    const [hoveredNav, setHoveredNav] = useState(null);
    const [hoveredSessionId, setHoveredSessionId] = useState(null);
    const sessionListRef = useRef(null);
    const loadMoreSentinelRef = useRef(null);
    const shortcutLabel = useMemo(() => (isMacPlatform() ? "⌘K" : "Ctrl K"), []);

    const openSearch = (event) => {
        if (import.meta.env.DEV) {
            console.debug("[ConversationSearch] open-click", {
                at: new Date().toISOString(),
                sidebarInstanceId,
                clickCount: event?.detail,
                alreadyOpen: searchOpen,
            });
        }
        setSearchOpen(true);
    };

    // Global Cmd/Ctrl+K search shortcut & Escape to dismiss floating history card.
    useEffect(() => {
        if (!chatEnabled) return undefined;
        const handleKeyDown = (event) => {
            if (
                (event.metaKey || event.ctrlKey) &&
                event.key.toLowerCase() === "k"
            ) {
                event.preventDefault();
                setSearchOpen((current) => !current);
                return;
            }
            if (event.key === "Escape" && historyOpen && !historyPinned) {
                setHistoryOpen(false);
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [chatEnabled, historyOpen, historyPinned]);

    const prefetchViewChunk = (view) => {
        // 走特性出口而不是直接引页面文件；悬停时才真正加载，避免侧边栏常驻依赖整个 agent 特性。
        if (view === "images") {
            import("@features/agent")
                .then((mod) => mod.prefetchAgentImagesPage?.())
                .catch(() => {});
        }
        if (view === "hot-topics") {
            import("@features/agent")
                .then((mod) => mod.prefetchHotTopicsPage?.())
                .catch(() => {});
        }
        if (view === "sms") {
            import("@features/sms")
                .then((mod) => mod.prefetchSmsReceivePage?.())
                .catch(() => {});
        }
    };

    const isViewActive = (view) =>
        view === "chat"
            ? activeView === null && Boolean(activeConversationId)
            : activeView === view;
    const chatIsActive = activeView === null && !activeConversationId;
    const newConversationClass = chatIsActive
        ? "font-semibold text-brand-fg"
        : "font-medium text-ink-secondary hover:text-ink";

    const activeSessionTitle = useMemo(() => {
        if (!activeConversationId) return "";
        const matched = (sessions || []).find(
            (session) => String(session.id) === String(activeConversationId),
        );
        return (
            matched?.title?.trim() || t("workspace.menu.currentChat")
        );
    }, [activeConversationId, sessions, t]);

    const currentChatItem = useMemo(
        () =>
            chatEnabled && activeConversationId
                ? {
                      view: "chat",
                      icon: MessageSquare,
                      label: activeSessionTitle,
                      isCurrentChat: true,
                  }
                : null,
        [activeConversationId, activeSessionTitle, chatEnabled],
    );

    const staticUtilityItems = useMemo(
        () => [
            { view: "hot-topics", icon: Flame, label: t("workspace.menu.hotTopics") },
            { view: "images", icon: Image, label: t("workspace.menu.images") },
            { view: "sms", icon: MessageSquareCode, label: t("workspace.menu.smsReceive") },
            { view: "plugins", icon: Blocks, label: t("workspace.menu.plugins") },
        ],
        [t],
    );

    const effectiveHoveredNav =
        hoveredNav === "chat" && !currentChatItem ? null : hoveredNav;

    const { pinnedSessions, recentSessions, hasRunningSession } = useMemo(() => {
        const sorted = [...(sessions || [])].sort((a, b) => {
            const timeDifference =
                parseSessionTime(b.updatedAt || b.createdAt) -
                parseSessionTime(a.updatedAt || a.createdAt);
            return timeDifference || Number(b.id) - Number(a.id);
        });
        return {
            pinnedSessions: sorted.filter(
                (session) => Number(session.isPinned) === 1,
            ),
            recentSessions: sorted.filter(
                (session) => !session.projectId && Number(session.isPinned) !== 1,
            ),
            hasRunningSession: sorted.some(
                (session) => session.status === "running",
            ),
        };
    }, [sessions]);

    useEffect(() => {
        const root = sessionListRef.current;
        const sentinel = loadMoreSentinelRef.current;
        if (
            !root ||
            !sentinel ||
            !sessionsHasMore ||
            sessionsLoadingMore ||
            sessionsLoadMoreError ||
            typeof onLoadMoreSessions !== "function" ||
            typeof IntersectionObserver === "undefined"
        ) {
            return undefined;
        }

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((entry) => entry.isIntersecting))
                    onLoadMoreSessions();
            },
            { root, rootMargin: "120px" },
        );
        observer.observe(sentinel);
        return () => observer.disconnect();
    }, [
        onLoadMoreSessions,
        sessionsHasMore,
        sessionsLoadMoreError,
        sessionsLoadingMore,
        sessions.length,
    ]);

    const handleSelectSession = (sessionId) => {
        onSelectConversation(sessionId);
        if (!historyPinned) setHistoryOpen(false);
    };

    const handleNewChat = () => {
        onNewConversation();
        if (!historyPinned) setHistoryOpen(false);
    };

    const renderIslandNavItem = ({
        view,
        icon: Icon,
        label,
        isCurrentChat = false,
    }) => {
        const active = isViewActive(view);
        const hovered = effectiveHoveredNav === view;
        return (
            <button
                key={view}
                type="button"
                onClick={() => onSelectView(view)}
                onMouseEnter={() => {
                    setHoveredNav(view);
                    prefetchViewChunk(view);
                }}
                onFocus={() => prefetchViewChunk(view)}
                title={isCurrentChat ? label : undefined}
                aria-label={label}
                aria-current={active ? "page" : undefined}
                className={`group/nav relative flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-caption transition-colors duration-150 xl:px-3 ${
                    active
                        ? "font-semibold text-brand-fg"
                        : "font-medium text-ink-secondary hover:text-ink"
                }`}
            >
                {hovered ? (
                    <motion.span
                        layoutId="workspace-island-hover-pill"
                        data-island-hover-pill="true"
                        aria-hidden="true"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: active ? 0 : 1 }}
                        transition={
                            reduceMotion
                                ? { duration: 0 }
                                : {
                                      layout: FLUID_SPRING,
                                      opacity: { duration: 0.14 },
                                  }
                        }
                        style={{ borderRadius: 9999 }}
                        className="theme-pill-hover pointer-events-none absolute inset-0 z-0 rounded-full"
                    />
                ) : null}

                {active ? (
                    <motion.span
                        layoutId="workspace-island-active-pill"
                        data-island-active-pill="true"
                        aria-hidden="true"
                        transition={
                            reduceMotion ? { duration: 0 } : FLUID_SPRING
                        }
                        style={{ borderRadius: 9999 }}
                        className="spatial-island-active-pill pointer-events-none absolute inset-0 z-[1] rounded-full"
                    />
                ) : null}

                <Icon
                    className={`relative z-10 h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
                        active
                            ? "text-brand"
                            : "text-ink-muted group-hover/nav:scale-110 group-hover/nav:text-ink"
                    }`}
                    aria-hidden="true"
                />
                <span
                    className={
                        isCurrentChat
                            ? "relative z-10 max-w-[120px] truncate xl:max-w-[156px]"
                            : "relative z-10 whitespace-nowrap"
                    }
                >
                    {label}
                </span>

                {active ? (
                    <motion.span
                        layoutId="workspace-island-active-dot"
                        aria-hidden="true"
                        transition={
                            reduceMotion ? { duration: 0 } : FLUID_SPRING
                        }
                        className="pointer-events-none absolute bottom-[1px] left-1/2 z-[2] h-[2px] w-4 -translate-x-1/2 rounded-full bg-brand"
                    />
                ) : null}
            </button>
        );
    };


    return (
        <>
            {/* Borderless Spatial Top Bar: Quiet edges + Single Hero Dynamic Island (desktop lg+) */}
            <header
                aria-label="Lyraora Agent"
                className="relative z-[var(--z-header,40)] hidden h-16 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-4 bg-canvas px-5 lg:grid"
            >
                {/* Left quiet anchor: Brand -> Home (no heavy pill border) */}
                <div className="flex shrink-0 items-center gap-1 justify-self-start">
                    <Link
                        to="/"
                        className="flex h-9 items-center gap-2 rounded-full px-2 text-left transition-colors hover:bg-surface-hover"
                        title="Lyraora"
                    >
                        <img
                            src="/lyraora-logo.svg?v=lyraora2"
                            alt=""
                            className="h-5 w-5 rounded-[5px] object-contain"
                        />
                        <span className="text-body font-semibold tracking-tight text-ink">
                            Lyraora
                        </span>
                    </Link>
                    {chatEnabled ? (
                        <button
                            type="button"
                            onClick={() => setHistoryOpen((open) => !open)}
                            aria-expanded={historyOpen}
                            aria-label={t("blog.agentChat.recentChats")}
                            title={t("blog.agentChat.recentChats")}
                            className={`relative flex h-8 items-center gap-1.5 rounded-full px-2.5 text-caption font-medium transition-colors duration-150 ${
                                historyOpen
                                    ? "bg-brand-soft text-brand-fg"
                                    : "hover-theme-pill text-ink-muted hover:text-ink"
                            }`}
                        >
                            <History className="h-3.5 w-3.5" aria-hidden="true" />
                            {hasRunningSession ? (
                                <span
                                    className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand"
                                    aria-hidden="true"
                                />
                            ) : null}
                        </button>
                    ) : null}
                </div>

                {/* Center Hero: Single Floating Dynamic Pill Island (zero scrollbars, full rounded caps) */}
                <LayoutGroup id={`${sidebarInstanceId}-island`}>
                    <motion.div
                        onMouseLeave={() => setHoveredNav(null)}
                        initial={
                            reduceMotion
                                ? false
                                : {
                                      maxWidth: 44,
                                      scale: 0.82,
                                      opacity: 0,
                                      y: -4,
                                  }
                        }
                        animate={{
                            maxWidth: 960,
                            scale: 1,
                            opacity: 1,
                            y: 0,
                        }}
                        transition={
                            reduceMotion
                                ? { duration: 0 }
                                : ISLAND_MOUNT_TRANSITION
                        }
                        style={{ originX: 0.5 }}
                        className="spatial-island flex h-10 shrink-0 items-center gap-0.5 justify-self-center overflow-hidden rounded-full p-1"
                    >
                        {chatEnabled ? (
                            <>
                                <button
                                    type="button"
                                    onClick={handleNewChat}
                                    onMouseEnter={() =>
                                        setHoveredNav("__new__")
                                    }
                                    aria-label={t(
                                        "workspace.agent.newConversation",
                                        "新建对话",
                                    )}
                                    aria-current={
                                        chatIsActive ? "page" : undefined
                                    }
                                    className={`group/new-chat relative flex h-8 shrink-0 items-center gap-1.5 rounded-full pl-2 pr-3 text-caption transition-colors duration-150 ${newConversationClass}`}
                                >
                                    {effectiveHoveredNav === "__new__" ? (
                                        <motion.span
                                            layoutId="workspace-island-hover-pill"
                                            data-island-hover-pill="true"
                                            aria-hidden="true"
                                            initial={{ opacity: 0 }}
                                            animate={{
                                                opacity: chatIsActive ? 0 : 1,
                                            }}
                                            transition={
                                                reduceMotion
                                                    ? { duration: 0 }
                                                    : {
                                                          layout: FLUID_SPRING,
                                                          opacity: {
                                                              duration: 0.14,
                                                          },
                                                      }
                                            }
                                            style={{ borderRadius: 9999 }}
                                            className="theme-pill-hover pointer-events-none absolute inset-0 z-0 rounded-full"
                                        />
                                    ) : null}
                                    {chatIsActive ? (
                                        <motion.span
                                            layoutId="workspace-island-active-pill"
                                            data-island-active-pill="true"
                                            aria-hidden="true"
                                            transition={
                                                reduceMotion
                                                    ? { duration: 0 }
                                                    : FLUID_SPRING
                                            }
                                            style={{ borderRadius: 9999 }}
                                            className="spatial-island-active-pill pointer-events-none absolute inset-0 z-[1] rounded-full"
                                        />
                                    ) : null}
                                    <span
                                        className={`relative z-10 grid h-5 w-5 shrink-0 place-items-center rounded-full transition-all duration-200 ${
                                            chatIsActive
                                                ? "bg-brand text-brand-contrast"
                                                : "bg-surface-muted text-ink-secondary group-hover/new-chat:bg-brand group-hover/new-chat:text-brand-contrast"
                                        }`}
                                    >
                                        <Plus
                                            className="h-3 w-3 transition-transform duration-200 group-hover/new-chat:rotate-90"
                                            aria-hidden="true"
                                        />
                                    </span>
                                    <span className="relative z-10 whitespace-nowrap">
                                        {t(
                                            "workspace.agent.newConversation",
                                            "新建对话",
                                        )}
                                    </span>
                                    {chatIsActive ? (
                                        <motion.span
                                            layoutId="workspace-island-active-dot"
                                            aria-hidden="true"
                                            transition={
                                                reduceMotion
                                                    ? { duration: 0 }
                                                    : FLUID_SPRING
                                            }
                                            className="pointer-events-none absolute bottom-[1px] left-1/2 z-[2] h-[2px] w-4 -translate-x-1/2 rounded-full bg-brand"
                                        />
                                    ) : null}
                                </button>

                                <span
                                    className="mx-1 h-4 w-px shrink-0 bg-border"
                                    aria-hidden="true"
                                />
                            </>
                        ) : null}

                        <nav
                            aria-label={t("workspace.agent.tools")}
                            className="flex shrink-0 items-center"
                        >
                            <AnimatePresence initial={false}>
                                {currentChatItem ? (
                                    <motion.div
                                        key="workspace-island-current-chat"
                                        data-testid="island-current-chat-shell"
                                        initial={
                                            reduceMotion
                                                ? false
                                                : {
                                                      width: 0,
                                                      opacity: 0,
                                                      scale: 0.74,
                                                  }
                                        }
                                        animate={{
                                            width: "auto",
                                            opacity: 1,
                                            scale: 1,
                                            transition: reduceMotion
                                                ? { duration: 0 }
                                                : SQUEEZE_ENTER_TRANSITION,
                                        }}
                                        exit={
                                            reduceMotion
                                                ? {
                                                      opacity: 0,
                                                      transition: {
                                                          duration: 0,
                                                      },
                                                  }
                                                : {
                                                      width: 0,
                                                      opacity: 0,
                                                      scale: 0.74,
                                                      transition:
                                                          SQUEEZE_EXIT_TRANSITION,
                                                  }
                                        }
                                        style={{ originX: 0.2 }}
                                        className="flex shrink-0 items-center overflow-hidden"
                                    >
                                        <div className="pr-0.5">
                                            {renderIslandNavItem(
                                                currentChatItem,
                                            )}
                                        </div>
                                    </motion.div>
                                ) : null}
                            </AnimatePresence>

                            <div className="flex shrink-0 items-center gap-0.5">
                                {staticUtilityItems.map(renderIslandNavItem)}
                            </div>
                        </nav>
                    </motion.div>
                </LayoutGroup>

                {/* Right quiet utilities: Clean Search trigger + Account menu */}
                <div className="flex shrink-0 items-center gap-1.5 justify-self-end">
                    {chatEnabled ? (
                        <button
                            type="button"
                            onClick={openSearch}
                            className="hover-theme-pill group/search flex h-9 items-center gap-2 rounded-full px-2.5 text-caption text-ink-muted transition-colors duration-150 hover:text-ink"
                            title={`${t("workspace.agent.searchPlaceholder", "搜索对话")} (${shortcutLabel})`}
                            aria-label={t(
                                "workspace.agent.searchPlaceholder",
                                "搜索对话",
                            )}
                        >
                            <Search className="h-4 w-4" aria-hidden="true" />
                            <span className="hidden rounded-md border border-border bg-surface-muted/80 px-1.5 py-0.5 text-[11px] font-medium text-ink-secondary transition-colors group-hover/search:text-ink xl:inline">
                                {shortcutLabel}
                            </span>
                        </button>
                    ) : null}

                    <WorkspaceAccountMenu
                        userInfo={userInfo}
                        onOpenSettings={onOpenSettings}
                        placement="bottom"
                    />
                </div>
            </header>

            {/* Compact Top Bar with official-style hamburger menu when width < lg */}
            <header
                aria-label="Lyraora Agent"
                className="relative z-[var(--z-header,40)] shrink-0 border-b border-border-subtle bg-canvas lg:hidden"
            >
                <div className="flex h-14 items-center justify-between gap-3 px-4">
                    <Link
                        to="/"
                        className="flex h-9 min-w-0 items-center gap-2 rounded-full px-1 text-left transition-colors hover:bg-surface-hover"
                        title="Lyraora"
                    >
                        <img
                            src="/lyraora-logo.svg?v=lyraora2"
                            alt="Lyraora"
                            className="h-6 w-6 shrink-0 rounded-md object-contain"
                        />
                        <span className="truncate text-body font-semibold tracking-tight text-ink">
                            Lyraora
                        </span>
                    </Link>

                    <div className="flex shrink-0 items-center gap-2">
                        <WorkspaceAccountMenu
                            userInfo={userInfo}
                            onOpenSettings={onOpenSettings}
                            compact
                        />
                        <button
                            type="button"
                            onClick={() => setNarrowMenuOpen((open) => !open)}
                            aria-expanded={narrowMenuOpen}
                            aria-label={
                                narrowMenuOpen
                                    ? t("home.nav.closeMenu", "关闭菜单")
                                    : t("home.nav.openMenu", "打开菜单")
                            }
                            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border text-ink transition-colors duration-150 hover:bg-surface"
                        >
                            {narrowMenuOpen ? (
                                <X className="h-5 w-5" aria-hidden="true" />
                            ) : (
                                <Menu className="h-5 w-5" aria-hidden="true" />
                            )}
                        </button>
                    </div>
                </div>

                <AnimatePresence initial={false}>
                    {narrowMenuOpen ? (
                        <>
                            <div
                                aria-hidden="true"
                                onClick={() => setNarrowMenuOpen(false)}
                                className="fixed inset-0 top-14 z-40 bg-scrim/20 backdrop-blur-[1px]"
                            />
                            <motion.div
                                initial={reduceMotion ? false : { opacity: 0, y: -8 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
                                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                                className="absolute left-0 right-0 top-full z-50 border-b border-t border-border bg-surface-elevated px-4 py-4 shadow-lg"
                            >
                            <nav className="flex flex-col gap-1">
                                {chatEnabled ? (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setNarrowMenuOpen(false);
                                            handleNewChat();
                                        }}
                                        className={`flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-body font-medium transition-colors ${
                                            chatIsActive
                                                ? "bg-brand-soft text-brand-fg"
                                                : "text-ink-secondary hover:bg-surface hover:text-ink"
                                        }`}
                                    >
                                        <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                                        <span>
                                            {t("workspace.agent.newConversation", "新建对话")}
                                        </span>
                                    </button>
                                ) : null}

                                {staticUtilityItems.map((item) => {
                                    const Icon = item.icon;
                                    return (
                                        <button
                                            key={item.key}
                                            type="button"
                                            onClick={() => {
                                                setNarrowMenuOpen(false);
                                                item.onClick?.();
                                            }}
                                            className={`flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-body font-medium transition-colors ${
                                                item.active
                                                    ? "bg-brand-soft text-brand-fg"
                                                    : "text-ink-secondary hover:bg-surface hover:text-ink"
                                            }`}
                                        >
                                            {Icon ? (
                                                <Icon
                                                    className="h-4 w-4 shrink-0"
                                                    aria-hidden="true"
                                                />
                                            ) : null}
                                            <span>{item.label}</span>
                                        </button>
                                    );
                                })}

                                {chatEnabled ? (
                                    <>
                                        <div className="my-1.5 h-px bg-border-subtle" />
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setNarrowMenuOpen(false);
                                                setHistoryOpen(true);
                                            }}
                                            className="flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-body font-medium text-ink-secondary transition-colors hover:bg-surface hover:text-ink"
                                        >
                                            <History className="h-4 w-4 shrink-0" aria-hidden="true" />
                                            <span>
                                                {t("blog.agentChat.recentChats", "历史对话")}
                                            </span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setNarrowMenuOpen(false);
                                                openSearch();
                                            }}
                                            className="flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-body font-medium text-ink-secondary transition-colors hover:bg-surface hover:text-ink"
                                        >
                                            <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                                            <span>
                                                {t("workspace.agent.searchPlaceholder", "搜索对话")}
                                            </span>
                                        </button>
                                    </>
                                ) : null}
                            </nav>
                            </motion.div>
                        </>
                    ) : null}
                </AnimatePresence>
            </header>

            {/* Transparent click-away layer when floating glass history card is unpinned */}
            {chatEnabled ? (
                <>
                    {historyOpen && !historyPinned ? (
                        <div
                            aria-hidden="true"
                            onClick={() => setHistoryOpen(false)}
                            className="fixed inset-0 z-[calc(var(--z-drawer,900)-1)] bg-scrim/45 backdrop-blur-[1px] lg:bg-transparent lg:backdrop-blur-none"
                        />
                    ) : null}

                    {/* Mobile full-height slide-over drawer (< lg); Desktop floating glass card (lg+) */}
                    <aside
                aria-label={t("blog.agentChat.recentChats")}
                aria-hidden={!historyOpen}
                className={`spatial-glass-card fixed inset-y-0 left-0 z-[var(--z-drawer,900)] flex w-[min(84vw,320px)] flex-col overflow-hidden rounded-r-2xl pt-safe pb-safe transition-all duration-200 ease-out motion-reduce:transition-none lg:inset-y-auto lg:bottom-3 lg:left-3 lg:top-[64px] lg:w-72 lg:max-w-[calc(100vw-1.5rem)] lg:rounded-panel lg:pt-0 lg:pb-0 ${
                    historyOpen
                        ? "pointer-events-auto translate-x-0 scale-100 opacity-100"
                        : "pointer-events-none -translate-x-full opacity-0 lg:-translate-x-4 lg:scale-[0.98]"
                }`}
            >
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border-subtle px-3.5 py-3">
                    <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-caption font-semibold text-ink">
                            {t("blog.agentChat.recentChats")}
                        </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                        <button
                            type="button"
                            onClick={openSearch}
                            className="grid h-7 w-7 place-items-center rounded-lg text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
                            title={t(
                                "workspace.agent.searchPlaceholder",
                                "搜索对话",
                            )}
                            aria-label={t(
                                "workspace.agent.searchPlaceholder",
                                "搜索对话",
                            )}
                        >
                            <Search className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                            type="button"
                            onClick={() => setHistoryPinned((pinned) => !pinned)}
                            aria-pressed={historyPinned}
                            className={`hidden h-7 w-7 place-items-center rounded-lg transition-colors lg:grid ${
                                historyPinned
                                    ? "bg-surface-muted text-ink"
                                    : "text-ink-muted hover:bg-surface-hover hover:text-ink"
                            }`}
                            title={
                                historyPinned
                                    ? t("workspace.agent.unpin", "取消置顶")
                                    : t("workspace.agent.pin", "置顶")
                            }
                            aria-label={
                                historyPinned
                                    ? t("workspace.agent.unpin", "取消置顶")
                                    : t("workspace.agent.pin", "置顶")
                            }
                        >
                            {historyPinned ? (
                                <PinOff
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                />
                            ) : (
                                <Pin
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                />
                            )}
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setHistoryPinned(false);
                                setHistoryOpen(false);
                            }}
                            className="grid h-7 w-7 place-items-center rounded-lg text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
                            aria-label={t("common.aria.close", "Close")}
                            title={t("common.aria.close", "Close")}
                        >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                    </div>
                </div>

                <div
                    ref={sessionListRef}
                    onMouseLeave={() => setHoveredSessionId(null)}
                    className="sidebar-scroll min-h-0 flex-1 overflow-y-auto px-2 py-2.5"
                >
                    {projects ? <WorkspaceProjects
                        projects={projects} sessions={sessions} moving={moving} onClose={() => setMoving(null)}
                        onNew={(id) => { onProjectChat(id); if (!historyPinned) setHistoryOpen(false); }}
                        onOpenKnowledge={onOpenProjectKnowledge ? (target) => { onOpenProjectKnowledge(target); if (!historyPinned) setHistoryOpen(false); } : undefined}
                        renderSession={(session) => <SessionRow key={session.id} session={session}
                            active={activeView === null && String(activeConversationId) === String(session.id)}
                            hovered={String(hoveredSessionId) === String(session.id)} onHoverStart={() => setHoveredSessionId(session.id)}
                            onSelect={handleSelectSession} onTogglePin={onTogglePin} onRename={setRenaming}
                            onMove={setMoving} reduceMotion={reduceMotion} t={t} />}
                    /> : null}
                    {pinnedSessions.length > 0 ? (
                        <div className="mb-3">
                            <div className="mb-1 px-2.5 text-micro font-medium text-ink-faint">
                                {t("workspace.agent.groups.pinned", "置顶")}
                            </div>
                            <div className="space-y-0.5">
                                {pinnedSessions.map((session) => (
                                    <SessionRow
                                        key={session.id}
                                        session={session}
                                        active={
                                            activeView === null &&
                                            String(activeConversationId) ===
                                                String(session.id)
                                        }
                                        hovered={
                                            String(hoveredSessionId) ===
                                            String(session.id)
                                        }
                                        onHoverStart={() =>
                                            setHoveredSessionId(session.id)
                                        }
                                        onSelect={handleSelectSession}
                                        onTogglePin={onTogglePin}
                                        onMove={setMoving}
                                        onRename={setRenaming}
                                        reduceMotion={reduceMotion}
                                        t={t}
                                    />
                                ))}
                            </div>
                        </div>
                    ) : null}

                    <div>
                        <div className="mb-1 px-2.5 text-micro font-medium text-ink-faint">
                            {t("workspace.agent.groups.recent", "最近")}
                        </div>
                        <div className="space-y-0.5">
                            {recentSessions.length ? (
                                recentSessions.map((session) => (
                                    <SessionRow
                                        key={session.id}
                                        session={session}
                                        active={
                                            activeView === null &&
                                            String(activeConversationId) ===
                                                String(session.id)
                                        }
                                        hovered={
                                            String(hoveredSessionId) ===
                                            String(session.id)
                                        }
                                        onHoverStart={() =>
                                            setHoveredSessionId(session.id)
                                        }
                                        onSelect={handleSelectSession}
                                        onTogglePin={onTogglePin}
                                        onMove={setMoving}
                                        onRename={setRenaming}
                                        reduceMotion={reduceMotion}
                                        t={t}
                                    />
                                ))
                            ) : sessionsLoadError && sessions.length === 0 ? (
                                <button
                                    type="button"
                                    onClick={() => onLoadSessions?.()}
                                    className="w-full rounded-lg px-2.5 py-1.5 text-left text-micro text-ink hover:bg-surface-hover"
                                >
                                    {t(
                                        "workspace.agent.loadSessionsFailed",
                                        "加载失败，点击重试",
                                    )}
                                </button>
                            ) : sessionsLoading && sessions.length === 0 ? (
                                <div
                                    className="space-y-1.5 px-2 py-1"
                                    aria-busy="true"
                                    aria-label={t(
                                        "workspace.agent.loadingSessions",
                                        "正在加载对话…",
                                    )}
                                >
                                    {["w-4/5", "w-3/5", "w-2/3", "w-1/2"].map(
                                        (width, idx) => (
                                            <div
                                                key={idx}
                                                className={`flex h-8 items-center rounded-lg px-2 ${
                                                    idx >= 2 ? "opacity-60" : ""
                                                }`}
                                            >
                                                <div
                                                    className={`h-2.5 animate-pulse rounded-full bg-ink-muted/10 ${width}`}
                                                />
                                            </div>
                                        ),
                                    )}
                                </div>
                            ) : (
                                <div className="px-2.5 py-1.5 text-micro text-ink-faint">
                                    {t(
                                        "workspace.agent.noConversations",
                                        "暂无会话",
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                    <div
                        ref={loadMoreSentinelRef}
                        className="flex min-h-8 items-center justify-center px-2"
                    >
                        {sessionsLoadingMore ? (
                            <span className="flex items-center gap-2 text-micro text-ink-muted">
                                <Loader2
                                    className="h-3.5 w-3.5 animate-spin"
                                    aria-hidden="true"
                                />
                                {t(
                                    "workspace.agent.loadingSessions",
                                    "正在加载对话…",
                                )}
                            </span>
                        ) : sessionsLoadMoreError ? (
                            <button
                                type="button"
                                onClick={onLoadMoreSessions}
                                className="text-micro text-ink hover:underline"
                            >
                                {t(
                                    "workspace.agent.loadSessionsFailed",
                                    "加载失败，点击重试",
                                )}
                            </button>
                        ) : sessionsHasMore ? (
                            <button
                                type="button"
                                onClick={onLoadMoreSessions}
                                className="rounded-full px-2.5 py-1 text-micro text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
                            >
                                {t(
                                    "workspace.agent.loadMoreSessions",
                                    "加载更多对话",
                                )}
                            </button>
                        ) : null}
                    </div>
                </div>
            </aside>

            {renaming ? (
                <RenameConversationModal
                    key={renaming.id}
                    session={renaming}
                    onClose={() => setRenaming(null)}
                    onSave={onRenameConversation}
                />
            ) : null}
            <WorkspaceConversationSearchModal
                open={searchOpen}
                onClose={() => setSearchOpen(false)}
                onSelect={handleSelectSession}
            />
                </>
            ) : null}
        </>
    );
};

WorkspaceSidebar.propTypes = {
    projects: PropTypes.object,
    onProjectChat: PropTypes.func,
    onRenameConversation: PropTypes.func,
    userInfo: PropTypes.shape({
        avatar: PropTypes.string,
        email: PropTypes.string,
        nickname: PropTypes.string,
        role: PropTypes.string,
        tier: PropTypes.string,
        username: PropTypes.string,
    }),
    sessions: PropTypes.arrayOf(PropTypes.object),
    sessionsLoading: PropTypes.bool,
    sessionsHasMore: PropTypes.bool,
    sessionsLoadingMore: PropTypes.bool,
    sessionsLoadError: PropTypes.bool,
    sessionsLoadMoreError: PropTypes.bool,
    activeConversationId: PropTypes.oneOfType([
        PropTypes.string,
        PropTypes.number,
    ]),
    onNewConversation: PropTypes.func.isRequired,
    onSelectConversation: PropTypes.func.isRequired,
    onTogglePin: PropTypes.func.isRequired,
    onMove: PropTypes.func,
    onRename: PropTypes.func,
    onLoadSessions: PropTypes.func,
    onLoadMoreSessions: PropTypes.func,
    onOpenSettings: PropTypes.func.isRequired,
    activeView: PropTypes.oneOf([
        "articles",
        "plans",
        "hot-topics",
        "images",
        "sms",
        "plugins",
        "authenticator",
        "writing",
        "documents",
        "memory",
        null,
    ]),
    onSelectView: PropTypes.func.isRequired,
    chatEnabled: PropTypes.bool,
};

WorkspaceSidebar.defaultProps = {
    userInfo: null,
    sessions: [],
    sessionsLoading: false,
    sessionsHasMore: false,
    sessionsLoadingMore: false,
    sessionsLoadError: false,
    sessionsLoadMoreError: false,
    activeConversationId: null,
    activeView: null,
    chatEnabled: true,
};

export default WorkspaceSidebar;
