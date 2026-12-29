import { isRequestCancelled } from "@api";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
    KeyRound,
    Loader2,
    LockKeyhole,
    Mail,
    RefreshCw,
    Smartphone,
    User,
} from "lucide-react";
import { twMerge } from "@shared/ui/utils/cn";
import { authService } from "../services/authService";
import SmsLoginForm from "../components/SmsLoginForm";
import PhoneBindForm from "../components/PhoneBindForm";
import OtpCodeInput from "../components/OtpCodeInput";
import LoginAmbientBackdrop from "../components/LoginAmbientBackdrop";
import { useToast } from "@shared/hooks/useToast";
import Button from "@shared/ui/primitives/Button";
import PasswordInput from "@shared/ui/forms/PasswordInput";
import { formInputCls } from "@shared/ui/forms/formStyles";
import styles from "./LoginPage.module.css";

const WechatIcon = ({ className }) => (
    <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        className={className}
    >
        <path d="M8.7 4C4.45 4 1 6.91 1 10.5c0 2.04 1.12 3.86 2.88 5.05l-.72 2.18a.35.35 0 0 0 .51.41l2.53-1.42c.79.2 1.63.3 2.5.3.32 0 .64-.02.95-.05-.2-.64-.3-1.32-.3-2.02 0-3.84 3.68-6.95 8.22-6.95.28 0 .56.01.83.04C17.64 5.71 13.59 4 8.7 4Zm-2.6 5.2a1.05 1.05 0 1 1 0-2.1 1.05 1.05 0 0 1 0 2.1Zm5.2 0a1.05 1.05 0 1 1 0-2.1 1.05 1.05 0 0 1 0 2.1Z" />
        <path d="M16.55 9.3c-3.78 0-6.85 2.55-6.85 5.7 0 3.15 3.07 5.7 6.85 5.7.74 0 1.46-.1 2.13-.28l2.06 1.15a.3.3 0 0 0 .43-.35l-.58-1.78C22.07 18.43 23 16.95 23 15c0-3.15-3.07-5.7-6.45-5.7Zm-2.25 4.55a.88.88 0 1 1 0-1.76.88.88 0 0 1 0 1.76Zm4.5 0a.88.88 0 1 1 0-1.76.88.88 0 0 1 0 1.76Z" />
    </svg>
);

const QrSkeletonMatrix = ({ pulse = false }) => (
    <svg
        viewBox="0 0 120 120"
        fill="none"
        aria-hidden="true"
        className={twMerge(
            "h-full w-full text-[#171717]",
            pulse ? "animate-pulse opacity-20" : "opacity-[0.12]",
        )}
    >
        <rect x="8" y="8" width="32" height="32" rx="6" stroke="currentColor" strokeWidth="6" />
        <rect x="18" y="18" width="12" height="12" rx="2.5" fill="currentColor" />
        <rect x="80" y="8" width="32" height="32" rx="6" stroke="currentColor" strokeWidth="6" />
        <rect x="90" y="18" width="12" height="12" rx="2.5" fill="currentColor" />
        <rect x="8" y="80" width="32" height="32" rx="6" stroke="currentColor" strokeWidth="6" />
        <rect x="18" y="90" width="12" height="12" rx="2.5" fill="currentColor" />
        <rect x="50" y="10" width="8" height="8" rx="2" fill="currentColor" />
        <rect x="62" y="10" width="8" height="20" rx="2" fill="currentColor" />
        <rect x="50" y="24" width="8" height="16" rx="2" fill="currentColor" />
        <rect x="10" y="50" width="18" height="8" rx="2" fill="currentColor" />
        <rect x="34" y="50" width="14" height="8" rx="2" fill="currentColor" />
        <rect x="54" y="48" width="22" height="22" rx="5" fill="currentColor" />
        <rect x="84" y="50" width="12" height="8" rx="2" fill="currentColor" />
        <rect x="102" y="50" width="8" height="18" rx="2" fill="currentColor" />
        <rect x="10" y="64" width="10" height="8" rx="2" fill="currentColor" />
        <rect x="26" y="64" width="20" height="8" rx="2" fill="currentColor" />
        <rect x="84" y="64" width="12" height="14" rx="2" fill="currentColor" />
        <rect x="50" y="80" width="16" height="8" rx="2" fill="currentColor" />
        <rect x="72" y="84" width="10" height="16" rx="2" fill="currentColor" />
        <rect x="88" y="84" width="22" height="8" rx="2" fill="currentColor" />
        <rect x="50" y="96" width="16" height="14" rx="2" fill="currentColor" />
        <rect x="72" y="104" width="18" height="8" rx="2" fill="currentColor" />
        <rect x="96" y="98" width="14" height="14" rx="3" fill="currentColor" />
    </svg>
);

/**
 * Dual-column authentication card with zero traditional top tabs:
 * - Left pane: crisp white WeChat QR tile + explicit scan-implies-consent legal notice
 * - Right pane: focused single-mode flow (default Phone SMS) with explicit agreement checkbox
 *   shared across Phone / Email Code / Password and sleek bottom quick-switch triggers
 */
const LoginPage = ({ adminTarget }) => {
    const management = Boolean(adminTarget);
    const submitting = useRef(false);
    const navigate = useNavigate();
    const location = useLocation();
    const toast = useToast();
    const { t } = useTranslation();
    const reduceMotion = useReducedMotion();
    const destination = adminTarget || `${location.state?.from?.pathname || "/"}${location.state?.from?.search || ""}`;

    const [smsConfig, setSmsConfig] = useState(null);
    const [authMethod, setAuthMethod] = useState(management ? "password" : "phone");
    const [consent, setConsent] = useState(false);
    const [pendingPhoneBind, setPendingPhoneBind] = useState(null);
    const [loading, setLoading] = useState(false);

    const [qrState, setQrState] = useState({
        ticket: "",
        image: "",
        status: "loading",
    });
    const qrTimerRef = useRef(null);

    const [formData, setFormData] = useState({
        account: "",
        password: "",
        code: "",
    });
    const [countdown, setCountdown] = useState(0);
    const [sendingCode, setSendingCode] = useState(false);
    const sendCodeLockRef = useRef(false);

    const [showResetPassword, setShowResetPassword] = useState(false);
    const [resetEmail, setResetEmail] = useState("");
    const [resetCode, setResetCode] = useState("");
    const [resetNewPassword, setResetNewPassword] = useState("");
    const [resetConfirmPassword, setResetConfirmPassword] = useState("");

    useEffect(() => {
        const controller = new AbortController();
        authService
            .smsConfig({ signal: controller.signal })
            .then((config) => {
                if (!controller.signal.aborted && config) setSmsConfig(config);
            })
            .catch(() => {});
        return () => controller.abort();
    }, []);

    const stopQrPolling = useCallback(() => {
        if (qrTimerRef.current) window.clearInterval(qrTimerRef.current);
        qrTimerRef.current = null;
    }, []);

    const startQrLogin = useCallback(async () => {
        stopQrPolling();
        setQrState({ ticket: "", image: "", status: "loading" });
        try {
            const result = await authService.qrCreate();
            setQrState({
                ticket: result.ticket,
                image: result.qrCode,
                status: "waiting",
            });
            qrTimerRef.current = window.setInterval(async () => {
                // Scanning needs the phone, not this tab; resume polling as soon as it is visible again.
                if (document.visibilityState === "hidden") return;
                try {
                    const current = await authService.qrStatus(result.ticket);
                    if (!qrTimerRef.current) return;
                    setQrState((previous) => ({
                        ...previous,
                        status: current.status,
                        exchangeCode: current.exchangeCode,
                    }));
                    if (current.status === "EXPIRED") stopQrPolling();
                    if (
                        current.status === "CONFIRMED" &&
                        current.exchangeCode
                    ) {
                        stopQrPolling();
                        const token = await authService.qrExchange(
                            result.ticket,
                            current.exchangeCode,
                        );
                        if (token?.accessToken) {
                            toast.success(t("auth.login.authSuccess"));
                            navigate(destination, {
                                replace: true,
                            });
                        }
                    }
                } catch {
                    // Transient poll failure is retried on the next tick.
                }
            }, 1500);
        } catch {
            setQrState({ ticket: "", image: "", status: "error" });
        }
    }, [destination, navigate, stopQrPolling, t, toast]);

    useEffect(() => {
        const media =
            typeof window.matchMedia === "function"
                ? window.matchMedia("(min-width: 768px)")
                : null;
        const syncQrForViewport = () => {
            if (!media || media.matches) {
                void startQrLogin();
            } else {
                stopQrPolling();
            }
        };
        syncQrForViewport();
        if (!media) return () => stopQrPolling();
        const handleChange = () => syncQrForViewport();
        if (media.addEventListener) {
            media.addEventListener("change", handleChange);
        } else {
            media.addListener?.(handleChange);
        }
        return () => {
            if (media.removeEventListener) {
                media.removeEventListener("change", handleChange);
            } else {
                media.removeListener?.(handleChange);
            }
            stopQrPolling();
        };
        // Manage QR session lifecycle by viewport breakpoint; only start on tablet/desktop where QR is shown.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (countdown <= 0) return undefined;
        const timer = window.setTimeout(
            () => setCountdown((value) => value - 1),
            1000,
        );
        return () => window.clearTimeout(timer);
    }, [countdown]);

    const closePasswordReset = useCallback(() => {
        if (resetEmail.trim()) {
            setFormData((current) => ({
                ...current,
                account: resetEmail.trim(),
            }));
        }
        setShowResetPassword(false);
        setResetCode("");
        setResetNewPassword("");
        setResetConfirmPassword("");
        setCountdown(0);
    }, [resetEmail]);

    useEffect(() => {
        if (!showResetPassword && !pendingPhoneBind) return undefined;
        const handleKeyDown = (event) => {
            if (event.key !== "Escape") return;
            if (pendingPhoneBind) {
                setPendingPhoneBind(null);
            } else if (showResetPassword) {
                closePasswordReset();
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [showResetPassword, pendingPhoneBind, closePasswordReset]);

    const handleChange = (event) => {
        const { name, value } = event.target;
        setFormData((current) => ({ ...current, [name]: value }));
    };

    const handleOtpChange = (code) => {
        setFormData((current) => ({ ...current, code }));
    };

    const switchMethod = (nextMethod) => {
        setAuthMethod(nextMethod);
    };

    const sendVerificationCode = async (email, purpose) => {
        if (sendingCode || sendCodeLockRef.current || countdown > 0) return;
        if (purpose === "login" && !consent) {
            toast.warning(t("auth.sms.consentRequired"));
            return;
        }
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
            toast.warning(t("auth.login.invalidEmail"));
            return;
        }

        sendCodeLockRef.current = true;
        setSendingCode(true);
        try {
            await authService.sendCode(email.trim(), purpose);
            setCountdown(60);
            toast.success(t("auth.login.codeSent"));
        } catch (err) {
            toast.error(err.message || t("auth.login.codeSendFailed"));
        } finally {
            sendCodeLockRef.current = false;
            setSendingCode(false);
        }
    };

    const handleSendCode = () => sendVerificationCode(formData.account, "login");
    const handleSendResetCode = () => sendVerificationCode(resetEmail, "reset");

    const openPasswordReset = () => {
        setResetEmail(formData.account.includes("@") ? formData.account : "");
        setResetCode("");
        setResetNewPassword("");
        setResetConfirmPassword("");
        setCountdown(0);
        setShowResetPassword(true);
    };

    const handleResetPassword = async (event) => {
        event.preventDefault();
        if (resetNewPassword.length < 6 || resetNewPassword.length > 72) {
            toast.warning(t("auth.login.passwordLength"));
            return;
        }
        if (resetNewPassword !== resetConfirmPassword) {
            toast.warning(t("auth.login.passwordMismatch"));
            return;
        }

        setLoading(true);
        try {
            await authService.resetPassword({
                email: resetEmail.trim(),
                code: resetCode,
                newPassword: resetNewPassword,
            });
            setFormData((current) => ({
                ...current,
                account: resetEmail.trim(),
                password: "",
                code: "",
            }));
            setAuthMethod("password");
            closePasswordReset();
            toast.success(t("auth.login.passwordResetSuccess"));
        } catch (err) {
            toast.error(err.message || t("auth.login.passwordResetFailed"));
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (!consent) {
            toast.warning(t("auth.sms.consentRequired"));
            return;
        }
        if (submitting.current) return;
        submitting.current = true;
        const loginType = authMethod === "email" ? "code" : "password";
        setLoading(true);
        try {
            const res = await authService.login({
                ...formData,
                type: loginType,
            });
            if (res?.pendingPhoneBind && res?.pendingBindToken) {
                setPendingPhoneBind({
                    token: res.pendingBindToken,
                    source: res.bindSource || "email",
                });
                return;
            }
            toast.success(t("auth.login.authSuccess"));
            navigate(destination, { replace: true });
        } catch (err) {
            if (!isRequestCancelled(err)) toast.error(err.message || t("auth.login.authFailed"));
        } finally {
            submitting.current = false;
            setLoading(false);
        }
    };

    const allMethods = useMemo(
        () => [
            {
                value: "phone",
                label: t("auth.login.tabPhone"),
                hint: t("auth.login.methodHintPhone"),
                icon: Smartphone,
            },
            {
                value: "email",
                label: t("auth.login.tabEmail"),
                hint: t("auth.login.methodHintEmail"),
                icon: Mail,
            },
            {
                value: "password",
                label: t("auth.login.tabPassword"),
                hint: t("auth.login.methodHintPassword"),
                icon: KeyRound,
            },
        ],
        [t],
    );

    const activeMeta =
        allMethods.find((item) => item.value === authMethod) || allMethods[0];
    const alternativeMethods = allMethods.filter(
        (item) => item.value !== authMethod,
    );

    const standalonePasswordCls = twMerge(
        formInputCls,
        styles.standaloneInput,
        "pl-10 text-body text-ink shadow-none placeholder:text-ink-muted",
    );

    const headingText = pendingPhoneBind
        ? t("auth.phoneBind.title")
        : showResetPassword
          ? t("auth.login.resetPasswordTitle")
          : t(management ? "auth.login.adminTitle" : "auth.login.welcomeBack");

    const subtitleText = pendingPhoneBind
        ? t("auth.phoneBind.description")
        : showResetPassword
          ? t("auth.login.resetPasswordDescription")
          : activeMeta.hint;

    const isEmailCodeFlow = authMethod === "email";
    const qrNeedsRefresh =
        qrState.status === "EXPIRED" || qrState.status === "error";
    const termsHref = smsConfig?.termsUrl || "/legal/terms";
    const privacyHref = smsConfig?.privacyUrl || "/legal/privacy";

    const consentCheckbox = (
        <label className="flex cursor-pointer items-start gap-2.5 py-0.5 text-caption leading-5 text-ink-muted select-none sm:gap-2 sm:py-0">
            <input
                type="checkbox"
                checked={consent}
                disabled={loading}
                className="mt-0.5 h-4 w-4 shrink-0 rounded accent-ink sm:mt-1 sm:h-3.5 sm:w-3.5"
                onChange={(event) => {
                    setConsent(event.target.checked);
                }}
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
    );

    return (
        <main className={styles.page}>
            <LoginAmbientBackdrop />
            <div className={styles.ambientGlow} aria-hidden="true" />

            <header className={styles.topBar}>
                <Link to="/" aria-label="Lyraora" className={styles.brand}>
                    <img
                        src={management ? "/logo-512.png?v=lyraora3" : "/lyraora-logo.svg?v=lyraora2"}
                        alt=""
                        className="h-8 w-8 rounded-lg object-contain"
                    />
                    <span className="text-title font-semibold tracking-tight text-ink">
                        Lyraora
                    </span>
                </Link>
            </header>

            <div className={styles.centerStage}>
                <div className={styles.cardWrapper}>
                    <motion.div
                        animate={
                            reduceMotion
                                ? undefined
                                : { opacity: 1, y: 0, scale: 1 }
                        }
                        initial={
                            reduceMotion
                                ? false
                                : { opacity: 0, y: 10, scale: 0.99 }
                        }
                        transition={{
                            duration: 0.24,
                            ease: [0.22, 1, 0.36, 1],
                        }}
                        className={styles.formCard}
                    >
                        <div
                            className={twMerge(
                                styles.splitGrid,
                                !pendingPhoneBind &&
                                    !showResetPassword &&
                                    styles.splitGridLocked,
                            )}
                        >
                            {/* Primary Auth Pane: renders first on mobile and in the right track on desktop */}
                            <div className={styles.formPane}>
                                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                                    <div
                                        role="heading"
                                        aria-level={1}
                                        className="min-w-0 text-display font-semibold tracking-tight text-ink"
                                    >
                                        {headingText}
                                    </div>
                                    {!pendingPhoneBind && !showResetPassword ? (
                                        <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface/65 px-2.5 py-1 text-micro font-medium text-ink-secondary md:inline-flex">
                                            <activeMeta.icon
                                                aria-hidden="true"
                                                className="h-3 w-3 text-ink-muted"
                                            />
                                            <span>{activeMeta.label}</span>
                                        </span>
                                    ) : null}
                                </div>
                                <div className="mt-1.5 text-caption leading-relaxed text-ink-muted">
                                    {subtitleText}
                                </div>

                                {pendingPhoneBind ? (
                                    <PhoneBindForm
                                        config={smsConfig}
                                        pendingBindToken={
                                            pendingPhoneBind.token
                                        }
                                        onBack={() =>
                                            setPendingPhoneBind(null)
                                        }
                                        onSuccess={() => {
                                            setPendingPhoneBind(null);
                                            toast.success(
                                                t("auth.login.authSuccess"),
                                            );
                                            navigate(
                                                destination,
                                                { replace: true },
                                            );
                                        }}
                                    />
                                ) : showResetPassword ? (
                                    <form
                                        onSubmit={handleResetPassword}
                                        className="mt-5 space-y-3.5"
                                    >
                                        <div className={styles.inputShell}>
                                            <Mail
                                                aria-hidden="true"
                                                className="ml-3 h-[17px] w-[17px] shrink-0 text-ink-faint sm:ml-3.5"
                                            />
                                            <input
                                                id="reset-email"
                                                aria-label={t(
                                                    "auth.login.emailLabel",
                                                )}
                                                type="email"
                                                inputMode="email"
                                                autoComplete="email"
                                                autoCapitalize="none"
                                                autoCorrect="off"
                                                spellCheck={false}
                                                required
                                                value={resetEmail}
                                                onChange={(event) =>
                                                    setResetEmail(
                                                        event.target.value,
                                                    )
                                                }
                                                className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-body text-ink placeholder:text-ink-muted focus:outline-none sm:px-3"
                                                placeholder={t(
                                                    "auth.login.emailPlaceholder",
                                                )}
                                            />
                                            <button
                                                type="button"
                                                disabled={
                                                    countdown > 0 || sendingCode
                                                }
                                                onClick={handleSendResetCode}
                                                className={styles.inlineCodeBtn}
                                            >
                                                {sendingCode ? (
                                                    <Loader2
                                                        className="h-3.5 w-3.5 animate-spin"
                                                        aria-hidden="true"
                                                    />
                                                ) : null}
                                                <span>
                                                    {countdown > 0
                                                        ? `${countdown}s`
                                                        : t(
                                                              "auth.login.sendCode",
                                                          )}
                                                </span>
                                            </button>
                                        </div>

                                        <OtpCodeInput
                                            id="reset-code"
                                            name="resetCode"
                                            value={resetCode}
                                            onChange={setResetCode}
                                            ariaLabel={t(
                                                "auth.login.codeLabel",
                                            )}
                                            disabled={loading}
                                        />

                                        <PasswordInput
                                            id="reset-new-password"
                                            aria-label={t(
                                                "auth.login.newPasswordLabel",
                                            )}
                                            autoComplete="new-password"
                                            required
                                            minLength={6}
                                            maxLength={72}
                                            value={resetNewPassword}
                                            onChange={(event) =>
                                                setResetNewPassword(
                                                    event.target.value,
                                                )
                                            }
                                            leading={
                                                <LockKeyhole
                                                    aria-hidden="true"
                                                    className="pointer-events-none absolute left-3.5 top-1/2 h-[17px] w-[17px] -translate-y-1/2 text-ink-faint"
                                                />
                                            }
                                            className={standalonePasswordCls}
                                            placeholder={t(
                                                "auth.login.newPasswordPlaceholder",
                                            )}
                                        />

                                        <PasswordInput
                                            id="reset-confirm-password"
                                            aria-label={t(
                                                "auth.login.confirmPasswordLabel",
                                            )}
                                            autoComplete="new-password"
                                            required
                                            minLength={6}
                                            maxLength={72}
                                            value={resetConfirmPassword}
                                            onChange={(event) =>
                                                setResetConfirmPassword(
                                                    event.target.value,
                                                )
                                            }
                                            leading={
                                                <LockKeyhole
                                                    aria-hidden="true"
                                                    className="pointer-events-none absolute left-3.5 top-1/2 h-[17px] w-[17px] -translate-y-1/2 text-ink-faint"
                                                />
                                            }
                                            className={standalonePasswordCls}
                                            placeholder={t(
                                                "auth.login.confirmPasswordPlaceholder",
                                            )}
                                        />

                                        <Button
                                            type="submit"
                                            loading={loading}
                                            variant="ink"
                                            size="lg"
                                            block
                                            className="h-12 rounded-xl font-semibold md:h-11"
                                        >
                                            {t(
                                                "auth.login.resetPasswordSubmit",
                                            )}
                                        </Button>

                                        <button
                                            type="button"
                                            onClick={closePasswordReset}
                                            className="min-h-10 w-full rounded-xl text-center text-caption font-medium text-ink-muted transition-colors hover:text-ink focus-visible:outline-none md:min-h-0 md:pt-0.5"
                                        >
                                            {t("auth.login.backToLogin")}
                                        </button>
                                    </form>
                                ) : (
                                    <div className="mt-6 flex flex-1 flex-col">
                                        <AnimatePresence mode="wait" initial={false}>
                                            <motion.div
                                                key={authMethod}
                                                initial={
                                                    reduceMotion
                                                        ? false
                                                        : { opacity: 0 }
                                                }
                                                animate={{ opacity: 1 }}
                                                exit={
                                                    reduceMotion
                                                        ? undefined
                                                        : { opacity: 0 }
                                                }
                                                transition={{
                                                    duration: 0.14,
                                                    ease: "easeOut",
                                                }}
                                            >
                                                {authMethod === "phone" ? (
                                                    <SmsLoginForm
                                                        config={smsConfig}
                                                        consent={consent}
                                                        onConsentChange={
                                                            setConsent
                                                        }
                                                        onSuccess={() => {
                                                            toast.success(
                                                                t(
                                                                    "auth.login.authSuccess",
                                                                ),
                                                            );
                                                            navigate(
                                                                destination,
                                                                {
                                                                    replace: true,
                                                                },
                                                            );
                                                        }}
                                                    />
                                                ) : (
                                                    <form
                                                        onSubmit={handleSubmit}
                                                        className="space-y-3.5"
                                                    >
                                                        <div
                                                            className={
                                                                styles.inputShell
                                                            }
                                                        >
                                                            {isEmailCodeFlow ? (
                                                                <Mail
                                                                    aria-hidden="true"
                                                                    className="ml-3 h-[17px] w-[17px] shrink-0 text-ink-faint sm:ml-3.5"
                                                                />
                                                            ) : (
                                                                <User
                                                                    aria-hidden="true"
                                                                    className="ml-3 h-[17px] w-[17px] shrink-0 text-ink-faint sm:ml-3.5"
                                                                />
                                                            )}
                                                            <input
                                                                type={
                                                                    isEmailCodeFlow
                                                                        ? "email"
                                                                        : "text"
                                                                }
                                                                inputMode={
                                                                    isEmailCodeFlow
                                                                        ? "email"
                                                                        : undefined
                                                                }
                                                                id="account"
                                                                name="account"
                                                                aria-label={
                                                                    isEmailCodeFlow
                                                                        ? t(
                                                                              "auth.login.emailLabel",
                                                                          )
                                                                        : t(
                                                                              "auth.login.accountLabel",
                                                                          )
                                                                }
                                                                autoComplete={
                                                                    isEmailCodeFlow
                                                                        ? "email"
                                                                        : "username"
                                                                }
                                                                autoCapitalize="none"
                                                                autoCorrect="off"
                                                                spellCheck={false}
                                                                required
                                                                value={
                                                                    formData.account
                                                                }
                                                                onChange={
                                                                    handleChange
                                                                }
                                                                className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-body text-ink placeholder:text-ink-muted focus:outline-none sm:px-3"
                                                                placeholder={
                                                                    isEmailCodeFlow
                                                                        ? t(
                                                                              "auth.login.emailPlaceholder",
                                                                          )
                                                                        : t(
                                                                              "auth.login.accountPlaceholder",
                                                                          )
                                                                }
                                                            />
                                                            {isEmailCodeFlow ? (
                                                                <button
                                                                    type="button"
                                                                    disabled={
                                                                        countdown >
                                                                            0 ||
                                                                        sendingCode
                                                                    }
                                                                    onClick={
                                                                        handleSendCode
                                                                    }
                                                                    className={
                                                                        styles.inlineCodeBtn
                                                                    }
                                                                >
                                                                    {sendingCode ? (
                                                                        <Loader2
                                                                            className="h-3.5 w-3.5 animate-spin"
                                                                            aria-hidden="true"
                                                                        />
                                                                    ) : null}
                                                                    <span>
                                                                        {countdown >
                                                                        0
                                                                            ? `${countdown}s`
                                                                            : t(
                                                                                  "auth.login.sendCode",
                                                                              )}
                                                                    </span>
                                                                </button>
                                                            ) : null}
                                                        </div>

                                                        {isEmailCodeFlow ? (
                                                            <OtpCodeInput
                                                                id="code"
                                                                name="code"
                                                                value={
                                                                    formData.code
                                                                }
                                                                onChange={
                                                                    handleOtpChange
                                                                }
                                                                ariaLabel={t(
                                                                    "auth.login.codeLabel",
                                                                )}
                                                                disabled={
                                                                    loading
                                                                }
                                                            />
                                                        ) : (
                                                            <PasswordInput
                                                                id="password"
                                                                name="password"
                                                                aria-label={t(
                                                                    "auth.login.passwordLabel",
                                                                )}
                                                                autoComplete="current-password"
                                                                required
                                                                value={
                                                                    formData.password
                                                                }
                                                                onChange={
                                                                    handleChange
                                                                }
                                                                leading={
                                                                    <LockKeyhole
                                                                        aria-hidden="true"
                                                                        className="pointer-events-none absolute left-3.5 top-1/2 h-[17px] w-[17px] -translate-y-1/2 text-ink-faint"
                                                                    />
                                                                }
                                                                className={
                                                                    standalonePasswordCls
                                                                }
                                                                placeholder={t(
                                                                    "auth.login.passwordPlaceholder",
                                                                )}
                                                            />
                                                        )}

                                                        <div
                                                            className={twMerge(
                                                                "items-center justify-end",
                                                                !management &&
                                                                    !isEmailCodeFlow
                                                                    ? "flex min-h-8 md:h-5 md:min-h-0"
                                                                    : "hidden md:flex md:h-5",
                                                            )}
                                                        >
                                                            {!management && !isEmailCodeFlow ? (
                                                                <button
                                                                    type="button"
                                                                    onClick={
                                                                        openPasswordReset
                                                                    }
                                                                    className="py-1.5 text-caption font-medium text-ink-muted transition-colors hover:text-ink focus-visible:outline-none md:py-0"
                                                                >
                                                                    {t(
                                                                        "auth.login.forgotPassword",
                                                                    )}
                                                                </button>
                                                            ) : null}
                                                        </div>

                                                        {consentCheckbox}

                                                        <Button
                                                            type="submit"
                                                            loading={loading}
                                                            variant="ink"
                                                            size="lg"
                                                            block
                                                            className="h-12 rounded-xl font-semibold md:h-11"
                                                        >
                                                            {isEmailCodeFlow
                                                                ? t(
                                                                      "auth.login.submit",
                                                                  )
                                                                : t(
                                                                      "auth.login.login",
                                                                  )}
                                                        </Button>
                                                    </form>
                                                )}
                                            </motion.div>
                                        </AnimatePresence>

                                        {/* Minimal Pinned Footer Method Switcher (0px Layout Shift on Desktop, 2-Column Buttons on Mobile) */}
                                        <div className={styles.methodSwitchBar}>
                                            <span
                                                className={
                                                    styles.methodSwitchLabel
                                                }
                                            >
                                                {t("auth.login.socialDivider")}
                                            </span>
                                            <div
                                                className={
                                                    styles.methodSwitchList
                                                }
                                            >
                                                {alternativeMethods.map(
                                                    (item) => {
                                                        const Icon = item.icon;
                                                        return (
                                                            <button
                                                                key={item.value}
                                                                type="button"
                                                                onClick={() =>
                                                                    switchMethod(
                                                                        item.value,
                                                                    )
                                                                }
                                                                className={
                                                                    styles.methodLink
                                                                }
                                                            >
                                                                <Icon
                                                                    aria-hidden="true"
                                                                    className="h-3.5 w-3.5 shrink-0 text-ink-muted"
                                                                />
                                                                <span>
                                                                    {item.label}
                                                                </span>
                                                            </button>
                                                        );
                                                    },
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* WeChat QR Pane: compact horizontal footer on mobile, left split column on desktop */}
                            <div className={styles.qrPane}>
                                <div className={styles.qrHead}>
                                    <div className="text-body font-semibold text-ink md:text-title">
                                        {t("auth.login.wechatQrTitle")}
                                    </div>
                                    <div className="mt-0.5 text-caption text-ink-muted md:mt-1">
                                        {t("auth.login.qrHint")}
                                    </div>
                                </div>

                                <div className={styles.qrTileWrap}>
                                    <div className={styles.qrTile}>
                                        {qrState.image ? (
                                            <img
                                                src={qrState.image}
                                                alt={t("auth.login.qrAlt")}
                                                className={twMerge(
                                                    "h-full w-full rounded-md object-contain transition-all duration-200 md:rounded-lg",
                                                    qrNeedsRefresh &&
                                                        "scale-[0.98] opacity-15 blur-[1.5px]",
                                                )}
                                            />
                                        ) : (
                                            <div
                                                role="status"
                                                className="h-full w-full p-0.5 md:p-1"
                                            >
                                                <QrSkeletonMatrix
                                                    pulse={!qrNeedsRefresh}
                                                />
                                            </div>
                                        )}

                                        {qrNeedsRefresh ? (
                                            <button
                                                type="button"
                                                onClick={startQrLogin}
                                                className={
                                                    styles.qrRefreshOverlay
                                                }
                                            >
                                                <span
                                                    className={
                                                        styles.qrRefreshBadge
                                                    }
                                                >
                                                    <RefreshCw
                                                        aria-hidden="true"
                                                        className="h-3.5 w-3.5 md:h-4 md:w-4"
                                                    />
                                                </span>
                                                <span
                                                    className={
                                                        styles.qrRefreshText
                                                    }
                                                >
                                                    {qrState.status ===
                                                    "EXPIRED"
                                                        ? t(
                                                              "auth.login.qrExpired",
                                                          )
                                                        : t(
                                                              "auth.login.qrUnavailable",
                                                          )}
                                                </span>
                                                <span
                                                    className={
                                                        styles.qrRefreshSubtext
                                                    }
                                                >
                                                    {t("auth.login.qrRefresh")}
                                                </span>
                                            </button>
                                        ) : null}
                                    </div>
                                </div>

                                <div className={styles.qrMeta}>
                                    <div
                                        role="status"
                                        className="inline-flex items-center gap-1.5 text-caption text-ink-secondary"
                                    >
                                        <WechatIcon className="h-4 w-4 shrink-0 text-success" />
                                        <span>
                                            {qrState.status === "CONFIRMED"
                                                ? t("auth.login.qrConfirmed")
                                                : t(management ? "auth.login.adminHint" : "auth.login.qrAutoBindHint")}
                                        </span>
                                    </div>

                                    <div className="mt-1.5 text-micro leading-relaxed text-ink-faint md:mt-3 md:max-w-[232px]">
                                        {t("auth.login.qrConsentPrefix")}{" "}
                                        <a
                                            href={termsHref}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="whitespace-nowrap text-ink-muted underline decoration-border-strong underline-offset-2 transition-colors hover:text-ink"
                                        >
                                            {t("auth.sms.terms")}
                                        </a>{" "}
                                        {t("auth.sms.consentAnd")}{" "}
                                        <a
                                            href={privacyHref}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="whitespace-nowrap text-ink-muted underline decoration-border-strong underline-offset-2 transition-colors hover:text-ink"
                                        >
                                            {t("auth.sms.privacy")}
                                        </a>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </motion.div>
                </div>
            </div>

            <footer className={styles.footerBar}>
                <span className="py-1 text-micro text-ink-faint">© Lyraora</span>
                <span aria-hidden="true" className="text-micro text-ink-faint">
                    ·
                </span>
                <a
                    href={termsHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-1 text-micro text-ink-faint transition-colors hover:text-ink-secondary"
                >
                    {t("auth.sms.terms")}
                </a>
                <span aria-hidden="true" className="text-micro text-ink-faint">
                    ·
                </span>
                <a
                    href={privacyHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-1 text-micro text-ink-faint transition-colors hover:text-ink-secondary"
                >
                    {t("auth.sms.privacy")}
                </a>
            </footer>
        </main>
    );
};

export default LoginPage;
