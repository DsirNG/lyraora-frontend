import React, {
    useCallback,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
} from "react";
import { createPortal } from "react-dom";
import { Loader2, MoreHorizontal } from "lucide-react";

const TRIGGER_SIZE_CLASSES = {
    sm: "h-7 w-7 rounded-md",
    md: "h-8 w-8 rounded-lg",
    lg: "h-9 w-9 rounded-lg",
};

const TRIGGER_ICON_CLASSES = {
    sm: "h-3.5 w-3.5",
    md: "h-4 w-4",
    lg: "h-4 w-4",
};

const VIEWPORT_GAP = 8;

/**
 * 列表行操作菜单：单个图标按钮触发，点击外部 / Esc / 页面滚动自动关闭，
 * 纯净扁平 Web 风格，零缩放/位移动画，带视口边界自适应与键盘上下键导航。
 */
const RowActionsMenu = ({
    actions = [],
    size = "md",
    align = "right",
    ariaLabel,
}) => {
    const [open, setOpen] = useState(false);
    const anchorRef = useRef(null);
    const triggerRef = useRef(null);
    const menuRef = useRef(null);
    const [position, setPosition] = useState(null);

    const closeMenu = useCallback((restoreFocus = false) => {
        setOpen(false);
        if (restoreFocus) {
            triggerRef.current?.focus({ preventScroll: true });
        }
    }, []);

    const layoutMenu = useCallback(() => {
        const anchor = anchorRef.current;
        const menu = menuRef.current;
        if (!anchor || !menu) return;

        const anchorRect = anchor.getBoundingClientRect();
        const menuWidth = menu.offsetWidth;
        const menuHeight = menu.offsetHeight;
        const viewportWidth = window.innerWidth;
        const viewportHeight = window.innerHeight;

        const spaceBelow = viewportHeight - anchorRect.bottom;
        const spaceAbove = anchorRect.top;
        const placeAbove = menuHeight > spaceBelow && spaceAbove > spaceBelow;

        const maxWidth = Math.min(menuWidth, viewportWidth - VIEWPORT_GAP * 2);

        let left =
            align === "left" ? anchorRect.left : anchorRect.right - maxWidth;
        left = Math.min(
            Math.max(left, VIEWPORT_GAP),
            viewportWidth - VIEWPORT_GAP - maxWidth,
        );

        let top = placeAbove
            ? anchorRect.top - menuHeight - 4
            : anchorRect.bottom + 4;
        top = placeAbove
            ? Math.max(top, VIEWPORT_GAP)
            : Math.min(top, viewportHeight - menuHeight - VIEWPORT_GAP);

        setPosition({ top, left });
    }, [align]);

    useEffect(() => {
        if (!open) {
            setPosition(null);
            return undefined;
        }

        const handlePointerDown = (event) => {
            if (
                anchorRef.current?.contains(event.target) ||
                menuRef.current?.contains(event.target)
            ) {
                return;
            }
            closeMenu(false);
        };
        const handleKeyDown = (event) => {
            if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                closeMenu(true);
            }
        };
        const handleScroll = (event) => {
            if (menuRef.current?.contains(event.target)) return;
            closeMenu(false);
        };
        const handleResize = () => layoutMenu();

        window.addEventListener("resize", handleResize);
        window.addEventListener("scroll", handleScroll, true);
        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            window.removeEventListener("resize", handleResize);
            window.removeEventListener("scroll", handleScroll, true);
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [open, layoutMenu, closeMenu]);

    useLayoutEffect(() => {
        if (open) layoutMenu();
    }, [open, layoutMenu, actions.length]);

    const handleItemClick = (item) => {
        closeMenu(false);
        item.onClick?.();
    };

    const handleMenuKeyDown = (event) => {
        const items = Array.from(
            menuRef.current?.querySelectorAll(
                '[role="menuitem"]:not(:disabled)',
            ) || [],
        );
        if (!items.length) return;
        const currentIndex = items.indexOf(document.activeElement);
        if (event.key === "ArrowDown") {
            event.preventDefault();
            items[(currentIndex + 1) % items.length]?.focus();
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            items[(currentIndex - 1 + items.length) % items.length]?.focus();
        } else if (event.key === "Home") {
            event.preventDefault();
            items[0]?.focus();
        } else if (event.key === "End") {
            event.preventDefault();
            items[items.length - 1]?.focus();
        }
    };

    const triggerCls = TRIGGER_SIZE_CLASSES[size] || TRIGGER_SIZE_CLASSES.md;
    const iconCls = TRIGGER_ICON_CLASSES[size] || TRIGGER_ICON_CLASSES.md;

    const menuCls = `fixed z-[var(--z-popover,1100)] max-h-[70vh] min-w-[132px] max-w-[240px] w-max overflow-y-auto overflow-x-hidden rounded-menu border border-border bg-surface-elevated p-1 shadow-float ${
        position ? "" : "invisible"
    }`;

    return (
        <>
            <div className="relative" ref={anchorRef}>
                <button
                    ref={triggerRef}
                    type="button"
                    onClick={() => setOpen((current) => !current)}
                    aria-haspopup="menu"
                    aria-expanded={open}
                    aria-label={ariaLabel}
                    className={`inline-flex shrink-0 items-center justify-center text-ink-muted transition-colors duration-150 hover:bg-surface-hover hover:text-ink aria-expanded:bg-surface-hover aria-expanded:text-ink ${triggerCls}`}
                >
                    <MoreHorizontal className={iconCls} aria-hidden="true" />
                </button>
            </div>

            {typeof document !== "undefined" && open
                ? createPortal(
                      <div
                          ref={menuRef}
                          role="menu"
                          onKeyDown={handleMenuKeyDown}
                          style={
                              position
                                  ? { top: position.top, left: position.left }
                                  : undefined
                          }
                          className={menuCls}
                      >
                          {actions.map((item) => {
                              const Icon = item.icon;
                              return (
                                  <button
                                      key={item.key}
                                      type="button"
                                      role="menuitem"
                                      disabled={item.disabled || item.loading}
                                      onClick={() => handleItemClick(item)}
                                      className={`flex h-8 w-full items-center gap-2 whitespace-nowrap rounded-menu-item px-2.5 text-left text-caption font-normal transition-colors duration-100 disabled:pointer-events-none disabled:opacity-45 ${
                                          item.danger
                                              ? "text-danger hover:bg-danger-soft hover:text-danger-fg"
                                              : "text-ink-secondary hover:bg-surface-hover hover:text-ink"
                                      }`}
                                  >
                                      {item.loading ? (
                                          <Loader2
                                              className="h-3.5 w-3.5 shrink-0 animate-spin"
                                              aria-hidden="true"
                                          />
                                      ) : Icon ? (
                                          <Icon
                                              className={`h-3.5 w-3.5 shrink-0 ${
                                                  item.danger
                                                      ? "text-danger"
                                                      : "text-ink-muted"
                                              }`}
                                              aria-hidden="true"
                                          />
                                      ) : null}
                                      <span className="truncate">
                                          {item.loading && item.loadingLabel
                                              ? item.loadingLabel
                                              : item.label}
                                      </span>
                                  </button>
                              );
                          })}
                      </div>,
                      document.body,
                  )
                : null}
        </>
    );
};

export default RowActionsMenu;
