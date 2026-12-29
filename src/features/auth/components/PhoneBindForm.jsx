import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Loader2 } from "lucide-react";
import { useToast } from "@shared/hooks/useToast";
import Button from "@shared/ui/primitives/Button";
import OtpCodeInput from "./OtpCodeInput";
import { authService } from "../services/authService";
import styles from "../pages/LoginPage.module.css";

export default function PhoneBindForm({
    config,
    pendingBindToken,
    onSuccess,
    onBack,
}) {
    const { t } = useTranslation();
    const toast = useToast();
    const [phone, setPhone] = useState("");
    const [code, setCode] = useState("");
    const [consent, setConsent] = useState(false);
    const [challenge, setChallenge] = useState("");
    const [countdown, setCountdown] = useState(0);
    const [sending, setSending] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [confirmLinkState, setConfirmLinkState] = useState(null);
    const lock = useRef(false);
    const lifetime = useRef(null);

    useEffect(() => {
        const controller = new AbortController();
        lifetime.current = controller;
        return () => controller.abort();
    }, []);

    useEffect(() => {
        if (countdown <= 0) return undefined;
        const timer = window.setTimeout(
            () => setCountdown((value) => value - 1),
            1000,
        );
        return () => window.clearTimeout(timer);
    }, [countdown]);

    const termsHref = config?.termsUrl || "/legal/terms";
    const privacyHref = config?.privacyUrl || "/legal/privacy";
    const pending = sending || submitting;

    const handleSmsOrBind = async (isSend) => {
        if (lock.current || (isSend && countdown > 0)) return;
        if (!/^1[3-9]\d{9}$/.test(phone)) {
            toast.warning(t("auth.sms.invalidPhone"));
            return;
        }
        if (!consent) {
            toast.warning(t("auth.sms.consentRequired"));
            return;
        }
        if (!isSend && (!challenge || !/^\d{6}$/.test(code))) {
            toast.warning(t("auth.sms.codeRequired"));
            return;
        }

        lock.current = true;
        const signal = lifetime.current.signal;
        if (isSend) setSending(true);
        else setSubmitting(true);

        try {
            if (isSend) {
                const result = await authService.smsSend(
                    { phone, consent },
                    { signal },
                );
                if (signal.aborted || !result) return;
                setChallenge(result.challenge);
                setCode("");
                setCountdown(result.retryAfter || 60);
            } else {
                const result = await authService.phoneBind(
                    {
                        pendingBindToken,
                        phone,
                        code,
                        challenge,
                        consent,
                    },
                    { signal },
                );
                if (signal.aborted || !result) return;
                if (result.needsConfirmLink && result.confirmLinkToken) {
                    setConfirmLinkState({
                        confirmLinkToken: result.confirmLinkToken,
                        nickname: result.linkTarget?.nickname || "Lyraora",
                        phoneMasked: result.linkTarget?.phoneMasked || phone,
                    });
                    return;
                }
                if (result.accessToken) {
                    onSuccess();
                }
            }
        } catch (failure) {
            if (!signal.aborted) {
                toast.error(
                    failure?.response?.data?.message ||
                        failure?.message ||
                        t("auth.phoneBind.failed"),
                );
                if (failure?.response?.status === 429) {
                    const seconds = Number(
                        failure.response.headers?.["retry-after"],
                    );
                    setCountdown(
                        Number.isFinite(seconds) && seconds > 0
                            ? Math.min(3600, seconds)
                            : 60,
                    );
                }
            }
        } finally {
            lock.current = false;
            if (!signal.aborted) {
                setSending(false);
                setSubmitting(false);
            }
        }
    };

    const handleConfirmLink = async () => {
        if (lock.current || !confirmLinkState?.confirmLinkToken) return;
        lock.current = true;
        setSubmitting(true);
        const signal = lifetime.current.signal;
        try {
            const result = await authService.phoneConfirmLink(
                { confirmLinkToken: confirmLinkState.confirmLinkToken },
                { signal },
            );
            if (!signal.aborted && result?.accessToken) {
                onSuccess();
            }
        } catch (failure) {
            if (!signal.aborted) {
                toast.error(
                    failure?.response?.data?.message ||
                        failure?.message ||
                        t("auth.phoneBind.confirmFailed"),
                );
            }
        } finally {
            lock.current = false;
            if (!signal.aborted) setSubmitting(false);
        }
    };

    if (confirmLinkState) {
        return (
            <div className="mt-5 space-y-3.5">
                <div className="rounded-xl border border-border bg-surface/60 p-4 space-y-1.5">
                    <div className="text-title font-semibold text-ink">
                        {t("auth.phoneBind.confirmTitle")}
                    </div>
                    <div className="text-caption leading-relaxed text-ink-secondary">
                        {t("auth.phoneBind.confirmDescription", {
                            phoneMasked: confirmLinkState.phoneMasked,
                            nickname: confirmLinkState.nickname,
                        })}
                    </div>
                </div>
                <Button
                    type="button"
                    variant="ink"
                    size="lg"
                    block
                    loading={submitting}
                    disabled={pending}
                    onClick={handleConfirmLink}
                    className="h-12 rounded-xl font-semibold md:h-11"
                >
                    {t("auth.phoneBind.confirmSubmit")}
                </Button>
                <Button
                    type="button"
                    variant="ghost"
                    block
                    disabled={pending}
                    onClick={onBack}
                    className="rounded-xl"
                >
                    {t("auth.login.backToLogin")}
                </Button>
            </div>
        );
    }

    return (
        <form
            className="mt-5 space-y-3.5"
            onSubmit={(event) => {
                event.preventDefault();
                void handleSmsOrBind(false);
            }}
        >
            {config && !config.enabled ? (
                <div className="rounded-xl border border-border bg-surface-muted px-3.5 py-2.5 text-caption text-warning-fg">
                    {t("auth.phoneBind.smsUnavailable")}
                </div>
            ) : null}

            <div className={styles.inputShell}>
                <span
                    aria-hidden="true"
                    className="select-none pl-3 pr-2 text-body font-medium tabular-nums text-ink-secondary sm:pl-3.5 sm:pr-2.5"
                >
                    +86
                </span>
                <span
                    aria-hidden="true"
                    className="h-4 w-px shrink-0 bg-border-strong"
                />
                <input
                    id="bind-phone"
                    aria-label={t("auth.sms.phone")}
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    maxLength={11}
                    required
                    disabled={pending}
                    placeholder={t("auth.sms.phonePlaceholder")}
                    className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-body text-ink placeholder:text-ink-muted focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:px-3"
                    value={phone}
                    onChange={(event) => {
                        setPhone(
                            event.target.value.replace(/\D/g, "").slice(0, 11),
                        );
                        setChallenge("");
                        setCode("");
                    }}
                />
                <button
                    type="button"
                    disabled={pending || countdown > 0 || !consent}
                    onClick={() => void handleSmsOrBind(true)}
                    className={styles.inlineCodeBtn}
                >
                    {sending ? (
                        <Loader2
                            className="h-3.5 w-3.5 animate-spin"
                            aria-hidden="true"
                        />
                    ) : null}
                    <span>
                        {countdown > 0
                            ? t("auth.sms.resend", { seconds: countdown })
                            : t("auth.login.sendCode")}
                    </span>
                </button>
            </div>

            <OtpCodeInput
                id="bind-sms-code"
                name="bindSmsCode"
                value={code}
                onChange={setCode}
                ariaLabel={t("auth.login.codeLabel")}
                disabled={pending}
            />

            <label className="flex cursor-pointer items-start gap-2.5 py-0.5 text-caption leading-5 text-ink-muted select-none sm:gap-2 sm:py-0">
                <input
                    type="checkbox"
                    checked={consent}
                    disabled={pending}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded accent-ink sm:mt-1 sm:h-3.5 sm:w-3.5"
                    onChange={(event) => setConsent(event.target.checked)}
                />
                <span>
                    {t("auth.sms.consent")}{" "}
                    <a
                        className="whitespace-nowrap text-ink-secondary underline decoration-border-strong underline-offset-2 transition-colors hover:text-ink"
                        href={termsHref}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        {t("auth.sms.terms")}
                    </a>{" "}
                    {t("auth.sms.consentAnd")}{" "}
                    <a
                        className="whitespace-nowrap text-ink-secondary underline decoration-border-strong underline-offset-2 transition-colors hover:text-ink"
                        href={privacyHref}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        {t("auth.sms.privacy")}
                    </a>
                </span>
            </label>

            <Button
                type="submit"
                variant="ink"
                size="lg"
                block
                loading={submitting}
                disabled={pending || !challenge || !consent}
                className="h-12 rounded-xl font-semibold md:h-11"
            >
                {t("auth.phoneBind.submit")}
            </Button>

            <Button
                type="button"
                variant="ghost"
                block
                disabled={pending}
                onClick={onBack}
                className="rounded-xl"
            >
                {t("auth.login.backToLogin")}
            </Button>
        </form>
    );
}
