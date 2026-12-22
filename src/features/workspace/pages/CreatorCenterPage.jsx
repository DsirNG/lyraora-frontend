import { Suspense, useCallback, useEffect, useId, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { LayoutGroup, motion, useReducedMotion } from "framer-motion";
import {
    ArrowLeft,
    CalendarClock,
    Library,
    PenLine,
    SlidersHorizontal,
} from "lucide-react";
import { ProtectedRoute, useAuthSession } from "@features/auth";
import {
    BlogManagePage,
    BlogPlanDetailPage,
    BlogPlansPage,
    BlogPublishPage,
    preloadBlogManagePage,
    preloadBlogPlansPage,
    preloadBlogPublishPage,
} from "@features/blog";
import PageSkeleton from "@shared/ui/feedback/PageSkeleton";
import WorkspaceAccountMenu from "../components/WorkspaceAccountMenu";
import ProfileModal from "../components/ProfileModal";
import { useWorkspaceTheme } from "../hooks/useWorkspaceTheme";

const CREATOR_TABS = [
    {
        id: "articles",
        icon: Library,
        labelKey: "contentLibrary.articles",
        preload: preloadBlogManagePage,
    },
    {
        id: "plans",
        icon: CalendarClock,
        labelKey: "contentLibrary.plans",
        preload: preloadBlogPlansPage,
    },
    {
        id: "publish",
        icon: PenLine,
        labelKey: "workspace.agent.nav.writing",
        preload: preloadBlogPublishPage,
    },
];

const VALID_TABS = new Set(CREATOR_TABS.map((item) => item.id));

const FLUID_SPRING = {
    type: "spring",
    stiffness: 520,
    damping: 38,
    mass: 0.75,
};

const CreatorCenterInner = () => {
    const { t } = useTranslation();
    const { userInfo } = useAuthSession();
    const navigate = useNavigate();
    const reduceMotion = useReducedMotion();
    const islandId = useId();
    const [searchParams, setSearchParams] = useSearchParams();
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [settingsTab, setSettingsTab] = useState("account");
    const [hoveredTab, setHoveredTab] = useState(null);
    const [islandExpanded, setIslandExpanded] = useState(false);
    const [filterSlotEl, setFilterSlotEl] = useState(null);
    const [actionSlotEl, setActionSlotEl] = useState(null);
    const islandContainerRef = useRef(null);
    const {
        themeMode,
        resolvedTheme,
        accentColor,
        handleThemeModeChange,
        handleAccentColorChange,
    } = useWorkspaceTheme();

    const requestedTab = searchParams.get("tab");
    const activeTab = VALID_TABS.has(requestedTab) ? requestedTab : "articles";
    const planId = searchParams.get("planId");

    const handleSelectTab = useCallback(
        (tabId) => {
            setIslandExpanded(false);
            setSearchParams((current) => {
                const next = new URLSearchParams(current);
                next.set("tab", tabId);
                if (tabId !== "plans") next.delete("planId");
                if (tabId !== "publish") next.delete("id");
                return next;
            });
        },
        [setSearchParams],
    );

    const canExpandIsland =
        activeTab === "articles" ||
        activeTab === "publish" ||
        (activeTab === "plans" && !planId);

    const islandToggleLabel =
        activeTab === "publish"
            ? t("blog.editorMode", "视图")
            : activeTab === "plans"
              ? t("contentLibrary.viewMode", "视图")
              : t("contentLibrary.filter", "筛选");

    // Preload sibling Creator Center route chunks on idle so tab switches are instant.
    useEffect(() => {
        const timer = window.setTimeout(() => {
            preloadBlogManagePage();
            preloadBlogPlansPage();
            preloadBlogPublishPage();
        }, 400);
        return () => window.clearTimeout(timer);
    }, []);

    const prevTabRef = useRef(activeTab);
    useEffect(() => {
        if (prevTabRef.current !== activeTab) {
            prevTabRef.current = activeTab;
            setIslandExpanded(false);
        }
    }, [activeTab]);

    useEffect(() => {
        if (!canExpandIsland && islandExpanded) {
            setIslandExpanded(false);
        }
    }, [canExpandIsland, islandExpanded]);

    useEffect(() => {
        if (!islandExpanded) return undefined;
        const onKeyDown = (event) => {
            if (event.key === "Escape") setIslandExpanded(false);
        };
        const onPointerDown = (event) => {
            const target = event.target;
            if (islandContainerRef.current?.contains(target)) return;
            if (actionSlotEl?.contains(target)) return;
            // Ignore clicks inside portaled CustomSelect dropdown menus.
            if (target?.closest?.('[role="listbox"]')) return;
            setIslandExpanded(false);
        };
        window.addEventListener("keydown", onKeyDown);
        document.addEventListener("pointerdown", onPointerDown);
        return () => {
            window.removeEventListener("keydown", onKeyDown);
            document.removeEventListener("pointerdown", onPointerDown);
        };
    }, [actionSlotEl, islandExpanded]);

    const handleOpenSettings = useCallback((tab = "account") => {
        setSettingsTab(tab);
        setSettingsOpen(true);
    }, []);

    const fallbackVariant =
        activeTab === "publish"
            ? "editor"
            : activeTab === "plans" && planId
              ? "detail"
              : "table";

    const renderIslandTabs = ({ inShell = false } = {}) => (
        <LayoutGroup id={`${islandId}-${inShell ? "desktop" : "mobile"}-island`}>
            <div
                onMouseLeave={() => setHoveredTab(null)}
                className={
                    inShell
                        ? "flex h-8 shrink-0 items-center gap-0.5"
                        : "spatial-island flex h-10 shrink-0 items-center gap-0.5 overflow-hidden rounded-full p-1"
                }
            >
                <button
                    type="button"
                    onClick={() => navigate("/app")}
                    onMouseEnter={() => setHoveredTab("__back__")}
                    className="group/back relative flex h-8 shrink-0 items-center gap-1.5 rounded-full pl-2.5 pr-3 text-caption font-medium text-ink-secondary transition-colors duration-150 hover:text-ink"
                >
                    {hoveredTab === "__back__" ? (
                        <motion.span
                            layoutId="creator-island-hover-pill"
                            aria-hidden="true"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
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
                    <ArrowLeft
                        className="relative z-10 h-3.5 w-3.5 shrink-0 text-ink-muted transition-transform duration-150 group-hover/back:-translate-x-0.5 group-hover/back:text-ink"
                        aria-hidden="true"
                    />
                    <span className="relative z-10 whitespace-nowrap">
                        {t("workspace.backToChat")}
                    </span>
                </button>

                <span
                    className="mx-1 h-4 w-px shrink-0 bg-border"
                    aria-hidden="true"
                />

                <nav
                    role="tablist"
                    aria-label={t("workspace.creatorNav")}
                    className="flex shrink-0 items-center gap-0.5"
                >
                    {CREATOR_TABS.map(({ id, icon: Icon, labelKey, preload }) => {
                        const active = activeTab === id;
                        const hovered = hoveredTab === id;
                        return (
                            <button
                                key={id}
                                type="button"
                                role="tab"
                                aria-selected={active}
                                onMouseEnter={() => {
                                    setHoveredTab(id);
                                    preload?.();
                                }}
                                onClick={() => handleSelectTab(id)}
                                className={`group/nav relative flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-caption transition-colors duration-150 ${
                                    active
                                        ? "font-semibold text-brand-fg"
                                        : "font-medium text-ink-secondary hover:text-ink"
                                }`}
                            >
                                {hovered ? (
                                    <motion.span
                                        layoutId="creator-island-hover-pill"
                                        aria-hidden="true"
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: active ? 0 : 1 }}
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

                                {active ? (
                                    <motion.span
                                        layoutId="creator-island-active-pill"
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

                                <Icon
                                    className={`relative z-10 h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
                                        active
                                            ? "text-brand"
                                            : "text-ink-muted group-hover/nav:scale-110 group-hover/nav:text-ink"
                                    }`}
                                    aria-hidden="true"
                                />
                                <span className="relative z-10 whitespace-nowrap">
                                    {t(labelKey)}
                                </span>

                                {active ? (
                                    <motion.span
                                        layoutId="creator-island-active-dot"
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
                        );
                    })}
                </nav>

                {canExpandIsland ? (
                    <>
                        <span
                            className="mx-1 hidden h-4 w-px shrink-0 bg-border md:inline-block"
                            aria-hidden="true"
                        />
                        <button
                            type="button"
                            onClick={() => setIslandExpanded(true)}
                            onMouseEnter={() => setHoveredTab("__island_tools__")}
                            title={islandToggleLabel}
                            aria-label={islandToggleLabel}
                            className="group/tools relative hidden h-8 shrink-0 items-center gap-1.5 rounded-full pl-2.5 pr-3 text-caption font-medium text-ink-secondary transition-colors duration-150 hover:text-ink md:flex"
                        >
                            {hoveredTab === "__island_tools__" ? (
                                <motion.span
                                    layoutId="creator-island-hover-pill"
                                    aria-hidden="true"
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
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
                            <SlidersHorizontal
                                className="relative z-10 h-3.5 w-3.5 shrink-0 text-ink-muted transition-colors duration-150 group-hover/tools:text-ink"
                                aria-hidden="true"
                            />
                            <span className="relative z-10 whitespace-nowrap">
                                {islandToggleLabel}
                            </span>
                        </button>
                    </>
                ) : null}
            </div>
        </LayoutGroup>
    );

    return (
        <>
            <div className="flex h-dvh min-w-0 flex-col overflow-hidden bg-canvas">
                <header className="relative z-[var(--z-header,40)] flex h-14 shrink-0 items-center justify-between gap-3 bg-canvas px-4 sm:px-5 md:grid md:grid-cols-[1fr_auto_1fr]">
                    <div className="flex min-w-0 items-center gap-2 justify-self-start">
                        <button
                            type="button"
                            onClick={() => navigate("/app")}
                            className="hover-theme-pill flex h-9 items-center gap-2 rounded-full px-2 text-left transition-colors"
                            title={t("workspace.backToChat")}
                        >
                            <img
                                src="/lyraora-logo.svg?v=lyraora2"
                                alt=""
                                className="h-5 w-5 rounded-[5px] object-contain"
                            />
                            <h1 className="truncate text-body font-semibold tracking-tight text-ink">
                                {t("workspace.creatorCenter")}
                            </h1>
                        </button>
                    </div>

                    <div
                        ref={islandContainerRef}
                        className="relative hidden min-w-0 max-w-full justify-self-center md:flex"
                    >
                        <div className="spatial-island relative grid h-10 shrink-0 items-center overflow-hidden rounded-full p-1">
                            {/* Always mounted so the portal ref never flashes empty */}
                            <motion.div
                                ref={setFilterSlotEl}
                                initial={false}
                                animate={{
                                    opacity:
                                        canExpandIsland && islandExpanded
                                            ? 1
                                            : 0,
                                    scale:
                                        canExpandIsland && islandExpanded
                                            ? 1
                                            : 0.96,
                                }}
                                transition={
                                    reduceMotion
                                        ? { duration: 0 }
                                        : {
                                              duration: 0.16,
                                              ease: [0.22, 1, 0.36, 1],
                                          }
                                }
                                style={{ originX: 0.5 }}
                                aria-hidden={!(canExpandIsland && islandExpanded)}
                                className={`col-start-1 row-start-1 flex items-center justify-center gap-1.5 px-0.5 ${
                                    canExpandIsland && islandExpanded
                                        ? "pointer-events-auto relative z-10"
                                        : "pointer-events-none invisible"
                                }`}
                            />
                            <motion.div
                                initial={false}
                                animate={{
                                    opacity:
                                        canExpandIsland && islandExpanded
                                            ? 0
                                            : 1,
                                    scale:
                                        canExpandIsland && islandExpanded
                                            ? 0.96
                                            : 1,
                                }}
                                transition={
                                    reduceMotion
                                        ? { duration: 0 }
                                        : {
                                              duration: 0.16,
                                              ease: [0.22, 1, 0.36, 1],
                                          }
                                }
                                style={{ originX: 0.5 }}
                                aria-hidden={canExpandIsland && islandExpanded}
                                className={`col-start-1 row-start-1 flex items-center justify-center ${
                                    canExpandIsland && islandExpanded
                                        ? "pointer-events-none invisible"
                                        : "pointer-events-auto relative z-10"
                                }`}
                            >
                                {renderIslandTabs({ inShell: true })}
                            </motion.div>
                        </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 justify-self-end">
                        <div
                            ref={setActionSlotEl}
                            className="hidden items-center gap-1.5 md:flex"
                        />
                        <WorkspaceAccountMenu
                            userInfo={userInfo}
                            onOpenSettings={handleOpenSettings}
                            placement="bottom"
                        />
                    </div>
                </header>

                <div className="flex shrink-0 justify-center px-4 pb-2 md:hidden">
                    {renderIslandTabs()}
                </div>

                <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-canvas">
                    <Suspense
                        fallback={<PageSkeleton variant={fallbackVariant} />}
                    >
                        {activeTab === "articles" ? (
                            <BlogManagePage
                                islandExpanded={islandExpanded}
                                onToggleIslandExpanded={setIslandExpanded}
                                filterSlotEl={filterSlotEl}
                                actionSlotEl={actionSlotEl}
                            />
                        ) : activeTab === "publish" ? (
                            <BlogPublishPage
                                islandExpanded={islandExpanded}
                                onToggleIslandExpanded={setIslandExpanded}
                                filterSlotEl={filterSlotEl}
                                actionSlotEl={actionSlotEl}
                            />
                        ) : planId ? (
                            <BlogPlanDetailPage key={planId} />
                        ) : (
                            <BlogPlansPage
                                islandExpanded={islandExpanded}
                                onToggleIslandExpanded={setIslandExpanded}
                                filterSlotEl={filterSlotEl}
                                actionSlotEl={actionSlotEl}
                            />
                        )}
                    </Suspense>
                </main>
            </div>

            <ProfileModal
                open={settingsOpen}
                onClose={() => setSettingsOpen(false)}
                initialTab={settingsTab}
                themeMode={themeMode}
                resolvedTheme={resolvedTheme}
                onThemeModeChange={handleThemeModeChange}
                accentColor={accentColor}
                onAccentColorChange={handleAccentColorChange}
            />
        </>
    );
};

const CreatorCenterPage = () => (
    <ProtectedRoute>
        <CreatorCenterInner />
    </ProtectedRoute>
);

export default CreatorCenterPage;
