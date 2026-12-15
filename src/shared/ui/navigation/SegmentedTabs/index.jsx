import { useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import { motion, useReducedMotion } from "framer-motion";

const PILL_SPRING = {
    type: "spring",
    stiffness: 520,
    damping: 38,
    mass: 0.75,
};

/**
 * Spatial pill segmented control / tab switcher.
 * Supports `mode="tablist"` (`role="tab"` + `aria-selected`) or
 * `mode="group"` (`type="button"` + `aria-pressed`) for filter bars.
 * Uses single-row touch horizontal scrolling on mobile (`< sm`) with
 * active-tab auto-centering, and wraps naturally on wider screens.
 */
const SegmentedTabs = ({
    items,
    value,
    onChange,
    ariaLabel,
    layoutId = "segmented-tabs",
    mode = "tablist",
    size = "md",
    className = "",
}) => {
    const reduceMotion = useReducedMotion();
    const [hoveredValue, setHoveredValue] = useState(null);
    const tabRefs = useRef(new Map());
    const isTabList = mode === "tablist";
    const sizeCls =
        size === "sm"
            ? "min-h-[34px] h-8 px-3 text-micro sm:min-h-0 sm:h-7 sm:px-2.5"
            : "min-h-[36px] h-9 px-3.5 text-caption sm:min-h-0 sm:h-8";

    useEffect(() => {
        const activeButton = tabRefs.current.get(value);
        if (typeof activeButton?.scrollIntoView === "function") {
            activeButton.scrollIntoView({
                behavior: reduceMotion ? "auto" : "smooth",
                block: "nearest",
                inline: "center",
            });
        }
    }, [value, reduceMotion]);

    return (
        <div
            role={isTabList ? "tablist" : "group"}
            aria-label={ariaLabel}
            onMouseLeave={() => setHoveredValue(null)}
            className={`no-scrollbar inline-flex max-w-full flex-nowrap items-center gap-0.5 overflow-x-auto scroll-smooth rounded-full border border-border-subtle bg-surface/80 p-1 sm:flex-wrap sm:overflow-visible ${className}`}
        >
            {items.map((item) => {
                const active = item.value === value;
                const hovered = hoveredValue === item.value;
                const Icon = item.icon;
                return (
                    <button
                        key={item.value}
                        ref={(node) => {
                            if (node) tabRefs.current.set(item.value, node);
                            else tabRefs.current.delete(item.value);
                        }}
                        type="button"
                        role={isTabList ? "tab" : undefined}
                        aria-selected={isTabList ? active : undefined}
                        aria-pressed={!isTabList ? active : undefined}
                        disabled={item.disabled}
                        onMouseEnter={() =>
                            !item.disabled && setHoveredValue(item.value)
                        }
                        onClick={() => onChange(item.value)}
                        className={`relative inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${sizeCls} ${
                            active
                                ? "font-semibold text-brand-fg"
                                : "text-ink-muted hover:text-ink"
                        }`}
                    >
                        {hovered && !active ? (
                            <motion.span
                                layoutId={`${layoutId}-hover`}
                                aria-hidden="true"
                                transition={
                                    reduceMotion ? { duration: 0 } : PILL_SPRING
                                }
                                className="theme-pill-hover pointer-events-none absolute inset-0 z-0 rounded-full"
                            />
                        ) : null}
                        {active ? (
                            <motion.span
                                layoutId={layoutId}
                                aria-hidden="true"
                                transition={
                                    reduceMotion ? { duration: 0 } : PILL_SPRING
                                }
                                className="pointer-events-none absolute inset-0 z-[1] rounded-full bg-brand-soft"
                            />
                        ) : null}
                        {Icon ? (
                            <Icon
                                className={`relative z-10 h-3.5 w-3.5 shrink-0 ${
                                    active ? "text-brand" : ""
                                }`}
                                aria-hidden="true"
                            />
                        ) : null}
                        <span className="relative z-10 whitespace-nowrap">
                            {item.label}
                        </span>
                        {item.count !== undefined && item.count !== null ? (
                            <span
                                className={`relative z-10 rounded-full px-1.5 py-[1px] text-[10px] font-medium tabular-nums ${
                                    active
                                        ? "bg-brand/15 text-brand-fg"
                                        : "bg-surface-muted text-ink-muted"
                                }`}
                            >
                                {item.count}
                            </span>
                        ) : null}
                    </button>
                );
            })}
        </div>
    );
};

SegmentedTabs.propTypes = {
    items: PropTypes.arrayOf(
        PropTypes.shape({
            value: PropTypes.string.isRequired,
            label: PropTypes.node.isRequired,
            icon: PropTypes.elementType,
            count: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
            disabled: PropTypes.bool,
        }),
    ).isRequired,
    value: PropTypes.string.isRequired,
    onChange: PropTypes.func.isRequired,
    ariaLabel: PropTypes.string,
    layoutId: PropTypes.string,
    mode: PropTypes.oneOf(["tablist", "group"]),
    size: PropTypes.oneOf(["sm", "md"]),
    className: PropTypes.string,
};

export default SegmentedTabs;
