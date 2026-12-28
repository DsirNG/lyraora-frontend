import React, { forwardRef, useRef } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@shared/ui/utils/cn";

/**
 * 全局统一按钮组件（按钮规范见根目录 COMPONENTS.md「通用交互」Button 条目）。
 *
 * 规格约定：
 * - size：xs(32px) / sm(36px) / md(40px) / lg(44px)，均为固定高度 + 圆角 + 字号
 *   的组合，禁止在业务里另写高度 / padding / 圆角 / 字号类覆盖（有特殊排版诉求时
 *   才允许通过 className 增量覆盖）。
 * - variant：primary / ink / outline / ghost / danger / dangerOutline / link，
 *   同一语义的按钮全项目只允许使用对应 variant，禁止手写底色类。
 * - loading 内置 spinner 并自动禁用；带 icon 时 spinner 替换图标。
 * - 纯图标按钮（有 icon 且无 children）自动正方形（w=h），且必须传 aria-label。
 */
const SIZE_CLASSES = {
    xs: "h-8 px-3 gap-1.5 text-caption rounded-lg",
    sm: "h-9 px-3.5 gap-1.5 text-caption rounded-lg",
    md: "h-10 px-4 gap-2 text-sm rounded-xl",
    lg: "h-11 px-5 gap-2 text-sm rounded-xl",
};

const ICON_CLASSES = {
    xs: "h-4 w-4",
    sm: "h-4 w-4",
    md: "h-5 w-5",
    lg: "h-5 w-5",
};

const SQUARE_CLASSES = {
    xs: "h-8 w-8",
    sm: "h-9 w-9",
    md: "h-10 w-10",
    lg: "h-11 w-11",
};

const VARIANT_CLASSES = {
    primary: "bg-accent text-brand-contrast shadow-subtle hover:bg-accent-700",
    ink: "bg-ink text-canvas shadow-subtle hover:bg-ink-secondary",
    outline:
        "border border-border bg-surface-elevated text-ink-secondary shadow-subtle hover:border-border-strong hover:bg-surface-hover hover:text-ink",
    ghost: "text-ink-muted hover:bg-surface-hover hover:text-ink",
    danger: "bg-danger text-white shadow-subtle hover:bg-danger-fg",
    dangerOutline:
        "border border-danger/30 bg-surface-elevated text-danger hover:border-danger/55 hover:bg-danger-soft",
    link: "text-accent hover:text-brand hover:underline underline-offset-4",
};

const BASE =
    "inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap font-semibold transition-[background-color,border-color,color,box-shadow] duration-150 motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-50";

const Button = forwardRef(
    (
        {
            variant = "primary",
            size = "md",
            icon: Icon,
            iconPosition = "left",
            loading = false,
            debounceMs = 0,
            onClick,
            disabled = false,
            block = false,
            className = "",
            type = "button",
            children,
            ...rest
        },
        ref,
    ) => {
        const lastClickRef = useRef(-Infinity);
        const handleClick = (event) => {
            if (
                disabled ||
                loading ||
                performance.now() - lastClickRef.current < debounceMs
            ) {
                event.preventDefault();
                return;
            }
            lastClickRef.current = performance.now();
            onClick?.(event);
        };
        const isLink = variant === "link";
        const iconOnly = !!Icon && !children;

        const classes = cn(
            BASE,
            !isLink && SIZE_CLASSES[size],
            !isLink && iconOnly && SQUARE_CLASSES[size],
            VARIANT_CLASSES[variant],
            block && "w-full",
            className,
        );

        const renderIcon = () =>
            loading ? (
                <Loader2
                    className={`${ICON_CLASSES[size]} shrink-0 animate-spin`}
                    aria-hidden="true"
                />
            ) : (
                <Icon
                    className={`${ICON_CLASSES[size]} shrink-0`}
                    aria-hidden="true"
                />
            );

        return (
            <button
                ref={ref}
                type={type}
                disabled={disabled || loading}
                aria-busy={loading || undefined}
                className={classes}
                {...rest}
                onClick={handleClick}
            >
                {(!Icon || iconPosition === "left") && (Icon || loading)
                    ? renderIcon()
                    : null}
                {children}
                {Icon && iconPosition === "right" ? renderIcon() : null}
            </button>
        );
    },
);

Button.displayName = "Button";

export default Button;
