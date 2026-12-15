import PropTypes from "prop-types";
import {
    Blocks,
    CalendarClock,
    FileText,
    Image,
    MessageSquare,
} from "lucide-react";
import { useTranslation } from "react-i18next";

const prefetchMobileTab = (view) => {
    if (view === "images") {
        import("@features/agent")
            .then((mod) => mod.prefetchAgentImagesPage?.())
            .catch(() => {});
    }
};

/**
 * Mobile-first bottom TabBar for `/app` workspace (< lg).
 * Provides 44px+ thumb-reachable targets, safe-area inset padding,
 * and active/running indicators without overlapping scroll containers.
 */
const WorkspaceMobileTabBar = ({
    activeView = null,
    chatEnabled = true,
    hasRunningSession = false,
    onSelectView,
}) => {
    const { t } = useTranslation();

    const items = [
        ...(chatEnabled
            ? [
                  {
                      view: "chat",
                      icon: MessageSquare,
                      label: t("workspace.menu.chat"),
                      active:
                          activeView === null ||
                          ["writing", "documents", "memory"].includes(
                              activeView,
                          ),
                      runningDot: hasRunningSession,
                  },
              ]
            : []),
        {
            view: "images",
            icon: Image,
            label: t("workspace.menu.images"),
            active: activeView === "images",
        },
        {
            view: "plugins",
            icon: Blocks,
            label: t("workspace.menu.plugins"),
            active: activeView === "plugins",
        },
        {
            view: "articles",
            icon: FileText,
            label: t("contentLibrary.articles"),
            active: activeView === "articles" || activeView === "publish",
        },
        {
            view: "plans",
            icon: CalendarClock,
            label: t("workspace.menu.plans"),
            active: activeView === "plans",
        },
    ];

    return (
        <nav
            aria-label={t("workspace.agent.workspaceNav")}
            className="relative z-[var(--z-header,40)] flex shrink-0 items-stretch border-t border-border-subtle bg-canvas/95 px-1.5 pt-1 pb-safe backdrop-blur-md lg:hidden"
        >
            {items.map(({ view, icon: Icon, label, active, runningDot }) => (
                <button
                    key={view}
                    type="button"
                    onClick={() => onSelectView(view)}
                    onTouchStart={() => prefetchMobileTab(view)}
                    aria-current={active ? "page" : undefined}
                    className={`relative flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 transition-transform duration-150 active:scale-95 ${
                        active
                            ? "text-brand-fg"
                            : "text-ink-muted hover:text-ink"
                    }`}
                >
                    {active ? (
                        <span
                            aria-hidden="true"
                            className="pointer-events-none absolute top-0 left-1/2 h-[2.5px] w-6 -translate-x-1/2 rounded-full bg-brand"
                        />
                    ) : null}
                    <span
                        className={`relative grid h-7 w-11 place-items-center rounded-full transition-colors duration-150 ${
                            active ? "bg-brand-soft text-brand" : ""
                        }`}
                    >
                        <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                        {runningDot && !active ? (
                            <span
                                aria-hidden="true"
                                className="absolute top-1 right-2.5 h-1.5 w-1.5 animate-pulse rounded-full bg-brand"
                            />
                        ) : null}
                    </span>
                    <span
                        className={`max-w-full truncate text-micro leading-tight ${
                            active ? "font-semibold" : "font-medium"
                        }`}
                    >
                        {label}
                    </span>
                </button>
            ))}
        </nav>
    );
};

WorkspaceMobileTabBar.propTypes = {
    activeView: PropTypes.string,
    chatEnabled: PropTypes.bool,
    hasRunningSession: PropTypes.bool,
    onSelectView: PropTypes.func.isRequired,
};

export default WorkspaceMobileTabBar;
