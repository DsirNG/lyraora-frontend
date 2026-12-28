import React, {
    useCallback,
    useEffect,
    useId,
    useLayoutEffect,
    useRef,
    useState,
} from "react";
import { createPortal } from "react-dom";
import PropTypes from "prop-types";

const VIEWPORT_GAP = 8;

/**
 * 轻量悬浮标签提示：通过 Portal 挂载到 body，避免被收起侧栏等 overflow-hidden 容器裁切。
 */
const Tooltip = ({
    content,
    shortcut,
    placement = "right",
    disabled = false,
    className = "block w-full",
    offset = 8,
    children,
}) => {
    const tooltipId = useId();
    const anchorRef = useRef(null);
    const tipRef = useRef(null);
    const [open, setOpen] = useState(false);
    const [position, setPosition] = useState(null);

    const active = open && !disabled && Boolean(content);

    const updatePosition = useCallback(() => {
        const anchor = anchorRef.current;
        const tip = tipRef.current;
        if (!anchor || !tip) return;

        const rect = anchor.getBoundingClientRect();
        const tipWidth = tip.offsetWidth || 80;
        const tipHeight = tip.offsetHeight || 30;
        const vw = window.innerWidth;
        const vh = window.innerHeight;

        let top = 0;
        let left = 0;

        if (placement === "top") {
            left = rect.left + rect.width / 2 - tipWidth / 2;
            top = rect.top - tipHeight - offset;
            if (top < VIEWPORT_GAP) top = rect.bottom + offset;
        } else if (placement === "bottom") {
            left = rect.left + rect.width / 2 - tipWidth / 2;
            top = rect.bottom + offset;
            if (top + tipHeight > vh - VIEWPORT_GAP) {
                top = rect.top - tipHeight - offset;
            }
        } else {
            const railRect = anchor
                .closest("[data-sidebar-rail]")
                ?.getBoundingClientRect();
            const rightAnchor = railRect
                ? Math.max(rect.right, railRect.right)
                : rect.right;
            left = rightAnchor + offset;
            top = rect.top + rect.height / 2 - tipHeight / 2;
            if (left + tipWidth > vw - VIEWPORT_GAP) {
                left = rect.left - tipWidth - offset;
            }
        }

        left = Math.min(Math.max(left, VIEWPORT_GAP), vw - VIEWPORT_GAP - tipWidth);
        top = Math.min(Math.max(top, VIEWPORT_GAP), vh - VIEWPORT_GAP - tipHeight);
        setPosition({ top, left });
    }, [offset, placement]);

    useEffect(() => {
        if (disabled) setOpen(false);
    }, [disabled]);

    useEffect(() => {
        if (!active) {
            setPosition(null);
            return undefined;
        }
        const close = () => setOpen(false);
        const onKeyDown = (event) => {
            if (event.key === "Escape") setOpen(false);
        };
        window.addEventListener("resize", updatePosition);
        window.addEventListener("scroll", close, true);
        window.addEventListener("keydown", onKeyDown);
        return () => {
            window.removeEventListener("resize", updatePosition);
            window.removeEventListener("scroll", close, true);
            window.removeEventListener("keydown", onKeyDown);
        };
    }, [active, updatePosition]);

    useLayoutEffect(() => {
        if (active) updatePosition();
    }, [active, content, shortcut, updatePosition]);

    const show = () => {
        if (!disabled && content) setOpen(true);
    };
    const hide = () => setOpen(false);

    return (
        <div
            ref={anchorRef}
            className={className}
            onMouseEnter={show}
            onMouseLeave={hide}
            onFocus={show}
            onBlur={hide}
            onClick={hide}
        >
            {children}
            {typeof document !== "undefined" && active
                ? createPortal(
                      <div
                          ref={tipRef}
                          id={tooltipId}
                          role="tooltip"
                          style={
                              position
                                  ? { top: position.top, left: position.left }
                                  : { top: -9999, left: -9999 }
                          }
                          className={`pointer-events-none fixed z-[var(--z-popover,1100)] flex items-center gap-2 whitespace-nowrap rounded-lg bg-surface-elevated px-2.5 py-1.5 text-caption font-medium text-ink shadow-float transition-opacity duration-100 motion-reduce:transition-none ${
                              position ? "opacity-100" : "opacity-0"
                          }`}
                      >
                          <span>{content}</span>
                          {shortcut ? (
                              <span className="rounded bg-surface-muted px-1.5 py-0.5 text-micro font-medium text-ink-muted">
                                  {shortcut}
                              </span>
                          ) : null}
                      </div>,
                      document.body,
                  )
                : null}
        </div>
    );
};

Tooltip.propTypes = {
    content: PropTypes.node,
    shortcut: PropTypes.node,
    placement: PropTypes.oneOf(["right", "top", "bottom"]),
    disabled: PropTypes.bool,
    className: PropTypes.string,
    offset: PropTypes.number,
    children: PropTypes.node.isRequired,
};

export default Tooltip;
