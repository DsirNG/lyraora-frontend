import { useEffect, useRef } from "react";
import PropTypes from "prop-types";
import {
    ArrowDownToLine,
    Layers,
    LayoutGrid,
    LayoutList,
    Loader2,
} from "lucide-react";
import Button from "@shared/ui/primitives/Button";

export const readStoredPreference = (key, allowed, fallback) => {
    try {
        const value = window.localStorage.getItem(key);
        return allowed.includes(value) ? value : fallback;
    } catch {
        return fallback;
    }
};

export const writeStoredPreference = (key, value) => {
    try {
        window.localStorage.setItem(key, value);
    } catch {
        // Ignore storage errors in restricted contexts.
    }
};

/**
 * Compact toolbar controls for switching between List/Grid layouts
 * and Infinite Scroll / Pagination loading modes.
 */
export const CollectionViewControls = ({
    viewMode,
    onViewModeChange,
    loadMode,
    onLoadModeChange,
    t,
}) => (
    <div className="flex flex-wrap items-center gap-2">
        <div
            role="group"
            aria-label={t("contentLibrary.viewMode", "视图模式")}
            className="hidden items-center rounded-full border border-border-subtle bg-surface p-0.5 md:inline-flex"
        >
            {[
                {
                    id: "list",
                    icon: LayoutList,
                    label: t("contentLibrary.viewList", "列表"),
                },
                {
                    id: "grid",
                    icon: LayoutGrid,
                    label: t("contentLibrary.viewGrid", "网格"),
                },
            ].map(({ id, icon: Icon, label }) => {
                const active = viewMode === id;
                return (
                    <button
                        key={id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onViewModeChange(id)}
                        className={`inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-micro font-medium transition-colors ${
                            active
                                ? "bg-surface-elevated text-ink shadow-2xs"
                                : "text-ink-muted hover:text-ink"
                        }`}
                    >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{label}</span>
                    </button>
                );
            })}
        </div>

        <div
            role="group"
            aria-label={t("contentLibrary.loadMode", "加载方式")}
            className="inline-flex items-center rounded-full border border-border-subtle bg-surface p-0.5"
        >
            {[
                {
                    id: "infinite",
                    icon: ArrowDownToLine,
                    label: t("contentLibrary.loadInfinite", "滚动加载"),
                },
                {
                    id: "pagination",
                    icon: Layers,
                    label: t("contentLibrary.loadPagination", "分页"),
                },
            ].map(({ id, icon: Icon, label }) => {
                const active = loadMode === id;
                return (
                    <button
                        key={id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onLoadModeChange(id)}
                        className={`inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-micro font-medium transition-colors ${
                            active
                                ? "bg-surface-elevated text-ink shadow-2xs"
                                : "text-ink-muted hover:text-ink"
                        }`}
                    >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{label}</span>
                    </button>
                );
            })}
        </div>
    </div>
);

CollectionViewControls.propTypes = {
    viewMode: PropTypes.oneOf(["list", "grid"]).isRequired,
    onViewModeChange: PropTypes.func.isRequired,
    loadMode: PropTypes.oneOf(["infinite", "pagination"]).isRequired,
    onLoadModeChange: PropTypes.func.isRequired,
    t: PropTypes.func.isRequired,
};

/**
 * Sentinel + status footer for infinite-scroll lists and grids.
 */
export const InfiniteLoadFooter = ({
    hasMore,
    loadingMore,
    loadedCount,
    total,
    onLoadMore,
    scrollRootRef,
    t,
}) => {
    const sentinelRef = useRef(null);

    useEffect(() => {
        const sentinel = sentinelRef.current;
        if (
            !sentinel ||
            !hasMore ||
            loadingMore ||
            typeof IntersectionObserver === "undefined"
        ) {
            return undefined;
        }
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((entry) => entry.isIntersecting)) {
                    onLoadMore();
                }
            },
            {
                root: scrollRootRef?.current || null,
                rootMargin: "160px",
            },
        );
        observer.observe(sentinel);
        return () => observer.disconnect();
    }, [hasMore, loadingMore, onLoadMore, scrollRootRef, loadedCount]);

    if (loadedCount === 0) return null;

    return (
        <div
            ref={sentinelRef}
            className="flex items-center justify-center py-4 text-micro text-ink-muted"
        >
            {loadingMore ? (
                <span className="inline-flex items-center gap-2">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {t("contentLibrary.loadingMore", "正在加载更多…")}
                </span>
            ) : hasMore ? (
                <Button
                    variant="outline"
                    size="xs"
                    onClick={onLoadMore}
                    className="rounded-full px-4"
                >
                    {t("contentLibrary.loadMore", "加载更多")}
                </Button>
            ) : (
                <span>
                    {t("contentLibrary.allLoaded", {
                        count: total || loadedCount,
                    })}
                </span>
            )}
        </div>
    );
};

InfiniteLoadFooter.propTypes = {
    hasMore: PropTypes.bool.isRequired,
    loadingMore: PropTypes.bool.isRequired,
    loadedCount: PropTypes.number.isRequired,
    total: PropTypes.number.isRequired,
    onLoadMore: PropTypes.func.isRequired,
    scrollRootRef: PropTypes.shape({ current: PropTypes.any }),
    t: PropTypes.func.isRequired,
};
