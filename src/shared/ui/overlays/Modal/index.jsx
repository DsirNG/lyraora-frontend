import React, { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import Button from "@shared/ui/primitives/Button";

// Only the topmost dialog handles keyboard input; body locking survives nested dialogs.
const openDialogs = [];
let originalBodyStyles;

const MODAL_SPRING = {
    type: "spring",
    stiffness: 460,
    damping: 35,
    mass: 0.78,
};

const MODAL_EXIT = {
    duration: 0.16,
    ease: [0.32, 0.72, 0, 1],
};

/**
 * 通用空间弹窗组件（支持弹簧入场 / 退场过渡、嵌套锁滚动、焦点陷阱与无框自定义模式）
 */
const Modal = ({
    isOpen,
    onClose,
    title,
    children,
    footer,
    width = "max-w-md",
    height = 560,
    bodyScrollable = true,
    closeOnOutsideClick = true,
    hideCloseButton = false,
    showBackdrop = true,
    chromeless = false,
    ariaLabel,
    className = "",
}) => {
    const modalRef = useRef(null);
    const previousFocusRef = useRef(null);
    const { t } = useTranslation();
    const reduceMotion = useReducedMotion();
    const skipMotion =
        Boolean(reduceMotion) || import.meta.env.MODE === "test";

    const instanceId = useId();
    useEffect(() => {
        if (!isOpen) return undefined;
        if (!openDialogs.length) {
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
            if (scrollbarWidth)
                document.body.style.paddingRight = `${padding + scrollbarWidth}px`;
        }
        openDialogs.push(instanceId);
        return () => {
            const index = openDialogs.indexOf(instanceId);
            if (index !== -1) openDialogs.splice(index, 1);
            if (!openDialogs.length && originalBodyStyles) {
                Object.assign(document.body.style, originalBodyStyles);
                originalBodyStyles = undefined;
            }
        };
    }, [isOpen, instanceId]);

    // 焦点陷阱：打开时聚焦弹窗内第一个可聚焦元素，关闭时恢复之前的焦点
    useEffect(() => {
        if (isOpen) {
            previousFocusRef.current = document.activeElement;
            requestAnimationFrame(() => {
                if (modalRef.current) {
                    const focusable = modalRef.current.querySelector(
                        '[autofocus], button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
                    );
                    if (focusable) focusable.focus();
                    else modalRef.current.focus();
                }
            });
        } else if (previousFocusRef.current) {
            previousFocusRef.current.focus?.();
            previousFocusRef.current = null;
        }
    }, [isOpen]);

    // 绑定 ESC 键关闭 + 焦点陷阱 Tab 键循环
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (!isOpen || openDialogs.at(-1) !== instanceId) return;
            if (e.key === "Escape" && closeOnOutsideClick) {
                onClose();
                return;
            }
            if (e.key === "Tab" && modalRef.current) {
                const focusableElements = modalRef.current.querySelectorAll(
                    'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
                );
                if (focusableElements.length === 0) return;
                const first = focusableElements[0];
                const last = focusableElements[focusableElements.length - 1];
                if (e.shiftKey) {
                    if (document.activeElement === first) {
                        e.preventDefault();
                        last.focus();
                    }
                } else if (document.activeElement === last) {
                    e.preventDefault();
                    first.focus();
                }
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isOpen, closeOnOutsideClick, onClose, instanceId]);

    if (typeof document === "undefined") return null;

    const titleId = !chromeless && title ? `modal-title-${instanceId}` : undefined;

    const renderInnerContent = () =>
        chromeless ? (
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                {children}
            </div>
        ) : (
            <>
                {(title || !hideCloseButton) && (
                    <div className="flex shrink-0 items-center justify-between border-b border-border-subtle px-6 py-4">
                        {typeof title === "string" ? (
                            <div
                                id={titleId}
                                className="min-w-0 flex-1 break-words text-title font-semibold tracking-tight text-ink"
                            >
                                {title}
                            </div>
                        ) : (
                            <div id={titleId} className="min-w-0 flex-1">
                                {title}
                            </div>
                        )}

                        {!hideCloseButton && (
                            <Button
                                onClick={onClose}
                                aria-label={t("common.aria.close", "Close")}
                                variant="ghost"
                                size="md"
                                icon={X}
                                className="-mr-2 rounded-full"
                            />
                        )}
                    </div>
                )}

                <div
                    className={`min-h-0 flex-1 ${
                        bodyScrollable
                            ? "overflow-y-auto overscroll-contain"
                            : "overflow-hidden"
                    } overflow-x-hidden custom-scrollbar px-6 py-5 text-ink-secondary`}
                >
                    {children}
                </div>

                {footer && (
                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border-subtle bg-surface/60 px-6 py-4">
                        {footer}
                    </div>
                )}
            </>
        );

    const dialogStyle = {
        height,
        maxHeight: "calc(100dvh - 2.5rem)",
        WebkitFontSmoothing: "antialiased",
    };

    const dialogCls = `relative flex w-full ${width} flex-col overflow-hidden rounded-dialog border border-border-subtle bg-surface-elevated shadow-dialog antialiased outline-none ${className}`;

    if (skipMotion) {
        return createPortal(
            isOpen ? (
                <div
                    className="fixed inset-0 z-[var(--z-modal,1000)] flex items-center justify-center p-4 sm:p-6"
                    onClick={closeOnOutsideClick ? onClose : undefined}
                >
                    {showBackdrop ? (
                        <div
                            aria-hidden="true"
                            data-modal-backdrop
                            className="absolute inset-0 bg-scrim"
                        />
                    ) : null}
                    <div
                        ref={modalRef}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby={titleId}
                        aria-label={!titleId ? ariaLabel : undefined}
                        tabIndex={-1}
                        className={dialogCls}
                        style={dialogStyle}
                        onClick={(e) => e.stopPropagation()}
                    >
                        {renderInnerContent()}
                    </div>
                </div>
            ) : null,
            document.body,
        );
    }

    return createPortal(
        <AnimatePresence>
            {isOpen ? (
                <motion.div
                    key={`modal-${instanceId}`}
                    className="fixed inset-0 z-[var(--z-modal,1000)] flex items-center justify-center p-4 sm:p-6"
                    onClick={closeOnOutsideClick ? onClose : undefined}
                >
                    {showBackdrop ? (
                        <motion.div
                            aria-hidden="true"
                            data-modal-backdrop
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0, transition: MODAL_EXIT }}
                            transition={{ duration: 0.2, ease: "easeOut" }}
                            className="absolute inset-0 bg-scrim"
                        />
                    ) : null}

                    <motion.div
                        ref={modalRef}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby={titleId}
                        aria-label={!titleId ? ariaLabel : undefined}
                        tabIndex={-1}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{
                            opacity: 0,
                            transition: MODAL_EXIT,
                        }}
                        transition={MODAL_SPRING}
                        className={dialogCls}
                        style={dialogStyle}
                        onClick={(e) => e.stopPropagation()}
                    >
                        {renderInnerContent()}
                    </motion.div>
                </motion.div>
            ) : null}
        </AnimatePresence>,
        document.body,
    );
};

export default Modal;
