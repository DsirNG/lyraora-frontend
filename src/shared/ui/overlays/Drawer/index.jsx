import React, { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import Button from "@shared/ui/primitives/Button";

const openDrawers = [];
let originalBodyStyles;

const DRAWER_SPRING = {
    type: "spring",
    stiffness: 420,
    damping: 38,
    mass: 0.85,
};

const DRAWER_EXIT = {
    duration: 0.2,
    ease: [0.32, 0.72, 0, 1],
};

/**
 * 通用侧滑抽屉组件（Portal 脱离文档流，带阻尼弹簧滑入 / 滑出过渡）。
 * 适用于：详情查看、复杂配置编辑、沉浸阅读等保留主画布上下文的场景。
 */
const Drawer = ({
    isOpen,
    onClose,
    title,
    description,
    children,
    footer,
    side = "right",
    width = "max-w-xl",
    bodyScrollable = true,
    closeOnOutsideClick = true,
    hideCloseButton = false,
    showBackdrop = true,
    className = "",
}) => {
    const drawerRef = useRef(null);
    const previousFocusRef = useRef(null);
    const { t } = useTranslation();
    const instanceId = useId();
    const reduceMotion = useReducedMotion();
    const skipMotion =
        Boolean(reduceMotion) || import.meta.env.MODE === "test";

    useEffect(() => {
        if (!isOpen) return undefined;
        if (!openDrawers.length) {
            originalBodyStyles = {
                overflow: document.body.style.overflow,
                paddingRight: document.body.style.paddingRight,
            };
            const scrollbarWidth = Math.max(
                0,
                window.innerWidth - document.documentElement.clientWidth,
            );
            const padding =
                parseFloat(
                    window.getComputedStyle(document.body).paddingRight,
                ) || 0;
            document.body.style.overflow = "hidden";
            if (scrollbarWidth) {
                document.body.style.paddingRight = `${padding + scrollbarWidth}px`;
            }
        }
        openDrawers.push(instanceId);
        return () => {
            const index = openDrawers.indexOf(instanceId);
            if (index !== -1) openDrawers.splice(index, 1);
            if (!openDrawers.length && originalBodyStyles) {
                Object.assign(document.body.style, originalBodyStyles);
                originalBodyStyles = undefined;
            }
        };
    }, [isOpen, instanceId]);

    useEffect(() => {
        if (isOpen) {
            previousFocusRef.current = document.activeElement;
            requestAnimationFrame(() => {
                if (!drawerRef.current) return;
                const focusable = drawerRef.current.querySelector(
                    '[autofocus], button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
                );
                if (focusable) focusable.focus();
                else drawerRef.current.focus();
            });
        } else if (previousFocusRef.current) {
            previousFocusRef.current.focus?.();
            previousFocusRef.current = null;
        }
    }, [isOpen]);

    useEffect(() => {
        const handleKeyDown = (event) => {
            if (!isOpen || openDrawers.at(-1) !== instanceId) return;
            if (event.key === "Escape" && closeOnOutsideClick) {
                onClose();
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isOpen, closeOnOutsideClick, onClose, instanceId]);

    if (typeof document === "undefined") return null;

    const isLeft = side === "left";
    const titleId = title ? `drawer-title-${instanceId}` : undefined;
    const panelCls = `relative flex h-dvh w-full ${width} flex-col overflow-hidden bg-surface-elevated shadow-dialog outline-none ${
        isLeft ? "border-r border-border-subtle" : "border-l border-border-subtle"
    } ${className}`;

    const renderPanelChildren = () => (
        <>
            {(title || !hideCloseButton) && (
                <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border-subtle px-5 py-4 sm:px-6">
                    <div className="min-w-0 flex-1">
                        {typeof title === "string" ? (
                            <div
                                id={titleId}
                                className="break-words text-title font-semibold tracking-tight text-ink"
                            >
                                {title}
                            </div>
                        ) : (
                            <div id={titleId}>{title}</div>
                        )}
                        {description ? (
                            <div className="mt-1 text-caption text-ink-muted">
                                {description}
                            </div>
                        ) : null}
                    </div>

                    {!hideCloseButton && (
                        <Button
                            onClick={onClose}
                            aria-label={t("common.aria.close", "Close")}
                            variant="ghost"
                            size="sm"
                            icon={X}
                            className="-mr-1.5 -mt-0.5 rounded-full"
                        />
                    )}
                </div>
            )}

            <div
                className={`min-h-0 flex-1 ${
                    bodyScrollable
                        ? "overflow-y-auto overscroll-contain"
                        : "overflow-hidden"
                } overflow-x-hidden custom-scrollbar px-5 py-5 text-ink-secondary sm:px-6`}
            >
                {children}
            </div>

            {footer ? (
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border-subtle bg-surface/60 px-5 py-4 sm:px-6">
                    {footer}
                </div>
            ) : null}
        </>
    );

    if (skipMotion) {
        return createPortal(
            isOpen ? (
                <div
                    className={`fixed inset-0 z-[var(--z-drawer,900)] flex ${
                        isLeft ? "justify-start" : "justify-end"
                    }`}
                    onClick={closeOnOutsideClick ? onClose : undefined}
                >
                    {showBackdrop ? (
                        <div
                            aria-hidden="true"
                            data-drawer-backdrop
                            className="absolute inset-0 bg-scrim"
                        />
                    ) : null}
                    <div
                        ref={drawerRef}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby={titleId}
                        tabIndex={-1}
                        className={panelCls}
                        onClick={(event) => event.stopPropagation()}
                    >
                        {renderPanelChildren()}
                    </div>
                </div>
            ) : null,
            document.body,
        );
    }

    const slideOffset = isLeft ? "-100%" : "100%";

    return createPortal(
        <AnimatePresence>
            {isOpen ? (
                <motion.div
                    key={`drawer-${instanceId}`}
                    className={`fixed inset-0 z-[var(--z-drawer,900)] flex ${
                        isLeft ? "justify-start" : "justify-end"
                    }`}
                    onClick={closeOnOutsideClick ? onClose : undefined}
                >
                    {showBackdrop ? (
                        <motion.div
                            aria-hidden="true"
                            data-drawer-backdrop
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0, transition: DRAWER_EXIT }}
                            transition={{ duration: 0.22, ease: "easeOut" }}
                            className="absolute inset-0 bg-scrim"
                        />
                    ) : null}

                    <motion.div
                        ref={drawerRef}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby={titleId}
                        tabIndex={-1}
                        initial={{ x: slideOffset }}
                        animate={{ x: 0 }}
                        exit={{ x: slideOffset, transition: DRAWER_EXIT }}
                        transition={DRAWER_SPRING}
                        className={panelCls}
                        onClick={(event) => event.stopPropagation()}
                    >
                        {renderPanelChildren()}
                    </motion.div>
                </motion.div>
            ) : null}
        </AnimatePresence>,
        document.body,
    );
};

export default Drawer;
