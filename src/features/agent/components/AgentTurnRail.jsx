import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Bookmark } from "lucide-react";
import {
    parseBoldSegments,
    readTurnBookmarks,
    saveTurnBookmarks,
} from "../utils/turnNavigation";

const HOVER_CLOSE_DELAY_MS = 130;
const POPOVER_HALF_ESTIMATE_PX = 56;
const ACTIVE_OFFSET_MAX_PX = 160;

function escapeAttrValue(value) {
    const raw = String(value);
    if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
        return CSS.escape(raw);
    }
    return raw.replace(/["\\]/g, "\\$&");
}

function tickClassAndWidth(distance, isActive, isBookmarked) {
    if (distance === 0) {
        return isBookmarked
            ? "w-6 bg-brand"
            : "w-6 bg-ink";
    }
    if (distance === 1) {
        return isBookmarked
            ? "w-[18px] bg-brand/80"
            : "w-[18px] bg-ink-secondary/75";
    }
    if (distance === 2) {
        return isBookmarked
            ? "w-[14px] bg-brand/65"
            : "w-[14px] bg-ink-muted/60";
    }
    if (isActive) {
        return isBookmarked
            ? "w-[18px] bg-brand"
            : "w-[18px] bg-ink";
    }
    if (isBookmarked) {
        return "w-[14px] bg-brand/75";
    }
    return "w-[10px] bg-ink-muted/35";
}

export default function AgentTurnRail({
    turns = [],
    scrollContainerRef,
    onJumpToTurn,
    conversationId,
    t,
}) {
    const reducedMotion = useReducedMotion();
    const wrapperRef = useRef(null);
    const closeTimerRef = useRef(null);
    const tickRefs = useRef(new Map());
    const [activeTurnId, setActiveTurnId] = useState(null);
    const [hoveredIndex, setHoveredIndex] = useState(null);
    const [popoverTop, setPopoverTop] = useState(null);
    const [bookmarkedIds, setBookmarkedIds] = useState(() =>
        readTurnBookmarks(conversationId),
    );

    useEffect(() => {
        setBookmarkedIds(readTurnBookmarks(conversationId));
        setHoveredIndex(null);
        setPopoverTop(null);
    }, [conversationId]);

    useEffect(() => {
        return () => {
            if (closeTimerRef.current) {
                window.clearTimeout(closeTimerRef.current);
                closeTimerRef.current = null;
            }
        };
    }, []);

    const clearCloseTimer = useCallback(() => {
        if (closeTimerRef.current) {
            window.clearTimeout(closeTimerRef.current);
            closeTimerRef.current = null;
        }
    }, []);

    const scheduleClose = useCallback(() => {
        clearCloseTimer();
        closeTimerRef.current = window.setTimeout(() => {
            setHoveredIndex(null);
            setPopoverTop(null);
            closeTimerRef.current = null;
        }, HOVER_CLOSE_DELAY_MS);
    }, [clearCloseTimer]);

    const updateActiveFromScroll = useCallback(() => {
        const container = scrollContainerRef?.current;
        if (!container || turns.length < 2) return;
        const containerRect = container.getBoundingClientRect();
        const threshold = containerRect.top + Math.min(ACTIVE_OFFSET_MAX_PX, container.clientHeight * 0.28);
        let nextId = turns[0].id;
        for (const turn of turns) {
            const node = container.querySelector(`[data-turn-anchor="${escapeAttrValue(turn.id)}"]`);
            if (!node) continue;
            const rect = node.getBoundingClientRect();
            if (rect.top <= threshold) {
                nextId = turn.id;
            } else {
                break;
            }
        }
        setActiveTurnId((prev) => (prev === nextId ? prev : nextId));
    }, [scrollContainerRef, turns]);

    useEffect(() => {
        if (turns.length < 2) return undefined;
        const container = scrollContainerRef?.current;
        if (!container) {
            setActiveTurnId((prev) =>
                prev && turns.some((item) => item.id === prev) ? prev : turns[turns.length - 1].id,
            );
            return undefined;
        }
        let rafId = 0;
        const onScroll = () => {
            if (rafId) return;
            rafId = window.requestAnimationFrame(() => {
                rafId = 0;
                updateActiveFromScroll();
            });
        };
        updateActiveFromScroll();
        container.addEventListener("scroll", onScroll, { passive: true });
        return () => {
            if (rafId) window.cancelAnimationFrame(rafId);
            container.removeEventListener("scroll", onScroll);
        };
    }, [scrollContainerRef, turns, updateActiveFromScroll]);

    const measurePopoverTop = useCallback((index) => {
        const wrapper = wrapperRef.current;
        const tick = tickRefs.current.get(index);
        if (!wrapper || !tick) {
            setPopoverTop(null);
            return;
        }
        const wrapperRect = wrapper.getBoundingClientRect();
        const tickRect = tick.getBoundingClientRect();
        const centerY = tickRect.top - wrapperRect.top + tickRect.height / 2;
        const maxTop = Math.max(16, wrapperRect.height - POPOVER_HALF_ESTIMATE_PX * 2 - 20);
        setPopoverTop(Math.max(16, Math.min(maxTop, centerY - POPOVER_HALF_ESTIMATE_PX)));
    }, []);

    const handleEnterTick = useCallback(
        (index) => {
            clearCloseTimer();
            setHoveredIndex(index);
            measurePopoverTop(index);
        },
        [clearCloseTimer, measurePopoverTop],
    );

    const handleJumpToTurn = useCallback(
        (turn) => {
            setActiveTurnId(turn.id);
            onJumpToTurn?.(turn.id, Boolean(reducedMotion));
        },
        [onJumpToTurn, reducedMotion],
    );

    const handleToggleBookmark = useCallback(
        (turnId) => {
            setBookmarkedIds((prev) => {
                const next = new Set(prev);
                if (next.has(turnId)) {
                    next.delete(turnId);
                } else {
                    next.add(turnId);
                }
                saveTurnBookmarks(conversationId, next);
                return next;
            });
        },
        [conversationId],
    );

    const hoveredTurn = hoveredIndex !== null ? turns[hoveredIndex] : null;
    const hoveredSegments = useMemo(
        () => (hoveredTurn?.snippet ? parseBoldSegments(hoveredTurn.snippet) : []),
        [hoveredTurn],
    );

    if (turns.length < 2) return null;

    const effectiveActiveId =
        activeTurnId && turns.some((item) => item.id === activeTurnId)
            ? activeTurnId
            : turns[turns.length - 1].id;
    const dense = turns.length > 16;

    return (
        <nav
            ref={wrapperRef}
            aria-label={t("blog.agentChat.turnRail.label")}
            className="pointer-events-none absolute inset-y-0 left-2.5 z-20 hidden w-8 items-center @[600px]:flex"
            onKeyDown={(event) => {
                if (event.key === "Escape") {
                    clearCloseTimer();
                    setHoveredIndex(null);
                    setPopoverTop(null);
                }
            }}
        >
            <div
                className={`pointer-events-auto flex max-h-[62vh] flex-col items-start overflow-y-auto py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
                    dense ? "gap-1" : "gap-1.5"
                }`}
                onMouseLeave={scheduleClose}
            >
                {turns.map((turn, index) => {
                    const isActive = turn.id === effectiveActiveId;
                    const isBookmarked = bookmarkedIds.has(turn.id);
                    const distance =
                        hoveredIndex === null ? null : Math.abs(hoveredIndex - index);
                    const barClass = tickClassAndWidth(distance, isActive, isBookmarked);
                    const label = t("blog.agentChat.turnRail.jumpToTurn", {
                        index: index + 1,
                        title: turn.title,
                    });

                    return (
                        <button
                            key={turn.id}
                            ref={(el) => {
                                if (el) tickRefs.current.set(index, el);
                                else tickRefs.current.delete(index);
                            }}
                            type="button"
                            aria-label={label}
                            aria-current={isActive ? "location" : undefined}
                            onMouseEnter={() => handleEnterTick(index)}
                            onFocus={() => handleEnterTick(index)}
                            onBlur={scheduleClose}
                            onClick={() => handleJumpToTurn(turn)}
                            className="group flex h-2.5 w-8 shrink-0 cursor-pointer items-center gap-1 focus:outline-none focus-visible:ring-1 focus-visible:ring-brand"
                        >
                            <span
                                className={`block h-[2px] rounded-full transition-all duration-150 ${barClass}`}
                            />
                            {isBookmarked && distance !== 0 ? (
                                <span
                                    aria-hidden="true"
                                    className="h-1 w-1 shrink-0 rounded-full bg-brand"
                                />
                            ) : null}
                        </button>
                    );
                })}
            </div>

            <AnimatePresence>
                {hoveredTurn ? (
                    <motion.div
                        key={hoveredTurn.id}
                        role="region"
                        aria-label={hoveredTurn.title}
                        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -4 }}
                        transition={{ duration: reducedMotion ? 0.08 : 0.14, ease: "easeOut" }}
                        onMouseEnter={clearCloseTimer}
                        onMouseLeave={scheduleClose}
                        style={
                            popoverTop !== null
                                ? { top: `${popoverTop}px` }
                                : { top: "50%", transform: "translateY(-50%)" }
                        }
                        className="pointer-events-auto absolute left-full ml-2 w-[272px] rounded-2xl border border-border-subtle bg-surface-elevated/95 p-3.5 shadow-float backdrop-blur-md"
                    >
                        <div className="flex items-start gap-2">
                            <p className="min-w-0 flex-1 truncate text-caption font-semibold text-ink">
                                {hoveredTurn.title}
                            </p>
                            <button
                                type="button"
                                aria-label={t(
                                    bookmarkedIds.has(hoveredTurn.id)
                                        ? "blog.agentChat.turnRail.unbookmark"
                                        : "blog.agentChat.turnRail.bookmark",
                                )}
                                aria-pressed={bookmarkedIds.has(hoveredTurn.id)}
                                onClick={(event) => {
                                    event.stopPropagation();
                                    handleToggleBookmark(hoveredTurn.id);
                                }}
                                className={`grid h-6 w-6 shrink-0 cursor-pointer place-items-center rounded-md transition-colors hover:bg-surface-hover ${
                                    bookmarkedIds.has(hoveredTurn.id)
                                        ? "text-brand"
                                        : "text-ink-muted hover:text-ink"
                                }`}
                            >
                                <Bookmark
                                    className="h-3.5 w-3.5"
                                    fill={
                                        bookmarkedIds.has(hoveredTurn.id)
                                            ? "currentColor"
                                            : "none"
                                    }
                                    aria-hidden="true"
                                />
                            </button>
                        </div>
                        {hoveredSegments.length > 0 ? (
                            <p className="mt-1.5 line-clamp-3 text-caption leading-5 text-ink-secondary">
                                {hoveredSegments.map((seg, idx) =>
                                    seg.bold ? (
                                        <strong key={idx} className="font-semibold text-ink">
                                            {seg.text}
                                        </strong>
                                    ) : (
                                        <React.Fragment key={idx}>{seg.text}</React.Fragment>
                                    ),
                                )}
                            </p>
                        ) : (
                            <p className="mt-1.5 text-caption text-ink-muted">
                                {t("blog.agentChat.turnRail.pendingReply")}
                            </p>
                        )}
                    </motion.div>
                ) : null}
            </AnimatePresence>
        </nav>
    );
}
