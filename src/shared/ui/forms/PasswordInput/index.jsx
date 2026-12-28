import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { Eye, EyeOff } from "lucide-react";
import { twMerge } from "@shared/ui/utils/cn";
import { formInputCls, formInputSmCls } from "../formStyles";

const nativeRevealHideCls =
    "[&::-ms-reveal]:hidden [&::-ms-clear]:hidden";

/**
 * PasswordInput - 通用密码与敏感密钥输入框
 * 支持右侧小眼睛显隐切换（仅切换本地输入态可见性），以及未输入时展示已保存凭据的首尾脱敏摘要。
 */
const PasswordInput = ({
    size = "md",
    className,
    wrapperClassName,
    leading,
    maskedHint,
    disabled = false,
    value = "",
    ref,
    ...rest
}) => {
    const { t } = useTranslation();
    const [visible, setVisible] = useState(false);
    const effectiveVisible = visible && !disabled;
    const toggleLabel = t(
        effectiveVisible
            ? "common.passwordInput.hide"
            : "common.passwordInput.show",
    );
    const baseCls = size === "sm" ? formInputSmCls : formInputCls;

    return (
        <div className={wrapperClassName}>
            <div className="relative">
                {leading}
                <input
                    {...rest}
                    ref={ref}
                    type={effectiveVisible ? "text" : "password"}
                    value={value}
                    disabled={disabled}
                    className={twMerge(
                        baseCls,
                        nativeRevealHideCls,
                        "pr-10",
                        className,
                    )}
                />
                <button
                    type="button"
                    disabled={disabled}
                    aria-label={toggleLabel}
                    aria-pressed={effectiveVisible}
                    title={toggleLabel}
                    onClick={() => setVisible((current) => !current)}
                    className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-ink-faint transition-colors hover:bg-surface-muted hover:text-ink disabled:pointer-events-none disabled:opacity-40"
                >
                    {effectiveVisible ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                </button>
            </div>
            {maskedHint && !value ? (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-micro text-ink-muted">
                    <span>{t("common.passwordInput.currentHint")}</span>
                    <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-ink-secondary">
                        {maskedHint}
                    </span>
                </div>
            ) : null}
        </div>
    );
};

export default PasswordInput;
