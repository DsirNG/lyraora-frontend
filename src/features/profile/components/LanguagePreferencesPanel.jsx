import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { useToast } from "@shared/hooks/useToast";
import { loadLocale } from "@/locales";
import {
    agentConversationService,
    prefetchAgentConfig,
    resetAgentConfigCache,
} from "@features/agent";
import {
    REPLY_LANGUAGES,
    setReplyLanguage,
    useReplyLanguage,
} from "@shared/preferences/agentLanguage";

const LANGUAGE_NAMES = { zh: "简体中文", en: "English" };

const PILL_SPRING = {
    type: "spring",
    stiffness: 520,
    damping: 38,
    mass: 0.72,
};

export default function LanguagePreferencesPanel() {
    const { t, i18n } = useTranslation();
    const reduceMotion = useReducedMotion();
    const replyLanguage = useReplyLanguage();
    const [changing, setChanging] = useState(false);
    const [miniappLoading, setMiniappLoading] = useState(true);
    const [miniappSaving, setMiniappSaving] = useState(false);
    const [miniappAdminEnabled, setMiniappAdminEnabled] = useState(true);
    const [userMiniappChatEnabled, setUserMiniappChatEnabled] = useState(false);
    const toast = useToast();
    const locale = (i18n.resolvedLanguage || i18n.language || "zh").split(
        "-",
    )[0];

    useEffect(() => {
        let active = true;
        // Shares the workspace's cached /api/agent/config instead of requesting it again.
        prefetchAgentConfig()
            .then((config) => {
                if (!active) return;
                if (!config) throw new Error("agent config unavailable");
                setMiniappAdminEnabled(
                    config?.miniappChatAdminEnabled !== false,
                );
                setUserMiniappChatEnabled(
                    Boolean(config?.userMiniappChatEnabled),
                );
            })
            .catch(() => {
                if (!active) return;
                setMiniappAdminEnabled(false);
                setUserMiniappChatEnabled(false);
            })
            .finally(() => {
                if (active) setMiniappLoading(false);
            });
        return () => {
            active = false;
        };
    }, []);

    const changeLocale = async (value) => {
        if (changing || locale === value) return;
        setChanging(true);
        try {
            await loadLocale(value);
            await i18n.changeLanguage(value);
        } catch {
            toast.error(t("profile.language.loadError"));
        } finally {
            setChanging(false);
        }
    };

    const toggleMiniappChat = async () => {
        if (miniappLoading || miniappSaving || !miniappAdminEnabled) return;
        const nextEnabled = !userMiniappChatEnabled;
        setMiniappSaving(true);
        try {
            const config =
                await agentConversationService.updateConfigPreferences({
                    miniappChatEnabled: nextEnabled,
                });
            // The cached workspace config now holds the old preference.
            resetAgentConfigCache();
            const savedAdmin = config?.miniappChatAdminEnabled !== false;
            const savedUser = Boolean(
                config?.userMiniappChatEnabled ?? nextEnabled,
            );
            setMiniappAdminEnabled(savedAdmin);
            setUserMiniappChatEnabled(savedUser);
            toast.success(
                savedUser
                    ? t("profile.language.miniappChatEnabledToast")
                    : t("profile.language.miniappChatDisabledToast"),
            );
        } catch (err) {
            if (err?.response?.status === 403) {
                setMiniappAdminEnabled(false);
            }
            toast.error(
                err?.response?.data?.message ||
                    t("profile.language.miniappChatSaveError"),
            );
        } finally {
            setMiniappSaving(false);
        }
    };

    const effectiveMiniappEnabled =
        miniappAdminEnabled && userMiniappChatEnabled;

    return (
        <section className="space-y-6">
            <div>
                <div className="text-title font-semibold tracking-tight text-ink">
                    {t("profile.language.title")}
                </div>
                <div className="mt-1 text-caption leading-5 text-ink-muted">
                    {t("profile.language.description")}
                </div>
            </div>

            <div className="space-y-5 rounded-card border border-border-subtle bg-surface/40 p-5">
                <fieldset className="space-y-2.5">
                    <legend className="text-body font-semibold text-ink">
                        {t("profile.language.interface")}
                    </legend>
                    <div className="inline-flex flex-wrap gap-1 rounded-full border border-border-subtle bg-surface p-1">
                        {Object.entries(LANGUAGE_NAMES).map(
                            ([value, label]) => {
                                const active = locale === value;
                                return (
                                    <button
                                        key={value}
                                        type="button"
                                        aria-pressed={active}
                                        disabled={changing}
                                        onClick={() => void changeLocale(value)}
                                        className={`relative h-8 rounded-full px-4 text-caption transition-colors duration-150 active:scale-[0.97] disabled:opacity-50 ${
                                            active
                                                ? "font-semibold text-ink"
                                                : "font-medium text-ink-muted hover:text-ink"
                                        }`}
                                    >
                                        {active ? (
                                            <motion.span
                                                layoutId="language-ui-active-pill"
                                                aria-hidden="true"
                                                transition={
                                                    reduceMotion
                                                        ? { duration: 0 }
                                                        : PILL_SPRING
                                                }
                                                className="pointer-events-none absolute inset-0 rounded-full bg-surface-elevated shadow-subtle ring-1 ring-border-subtle"
                                            />
                                        ) : null}
                                        <span className="relative z-10">
                                            {label}
                                        </span>
                                    </button>
                                );
                            },
                        )}
                    </div>
                </fieldset>

                <fieldset className="space-y-2.5 border-t border-border-subtle pt-5">
                    <legend className="text-body font-semibold text-ink">
                        {t("profile.language.reply")}
                    </legend>
                    <div className="inline-flex flex-wrap gap-1 rounded-full border border-border-subtle bg-surface p-1">
                        {REPLY_LANGUAGES.map((value) => {
                            const active = replyLanguage === value;
                            return (
                                <button
                                    key={value}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => setReplyLanguage(value)}
                                    className={`relative h-8 rounded-full px-4 text-caption transition-colors duration-150 active:scale-[0.97] ${
                                        active
                                            ? "font-semibold text-ink"
                                            : "font-medium text-ink-muted hover:text-ink"
                                    }`}
                                >
                                    {active ? (
                                        <motion.span
                                            layoutId="language-reply-active-pill"
                                            aria-hidden="true"
                                            transition={
                                                reduceMotion
                                                    ? { duration: 0 }
                                                    : PILL_SPRING
                                            }
                                            className="pointer-events-none absolute inset-0 rounded-full bg-surface-elevated shadow-subtle ring-1 ring-border-subtle"
                                        />
                                    ) : null}
                                    <span className="relative z-10">
                                        {value === "auto"
                                            ? t("profile.language.auto")
                                            : LANGUAGE_NAMES[value]}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                    <div className="text-caption leading-5 text-ink-muted">
                        {t("profile.language.autoHint")}
                    </div>
                </fieldset>

                <div className="flex items-start justify-between gap-4 border-t border-border-subtle pt-5">
                    <div className="min-w-0 space-y-1">
                        <div className="text-body font-semibold text-ink">
                            {t("profile.language.miniappChatTitle")}
                        </div>
                        <div className="text-caption leading-5 text-ink-muted">
                            {t("profile.language.miniappChatDesc")}
                        </div>
                        {!miniappLoading && !miniappAdminEnabled ? (
                            <div className="text-caption leading-5 text-amber-600 dark:text-amber-400">
                                {t("profile.language.miniappChatAdminDisabled")}
                            </div>
                        ) : null}
                    </div>
                    <button
                        type="button"
                        role="switch"
                        aria-checked={effectiveMiniappEnabled}
                        aria-label={t("profile.language.miniappChatTitle")}
                        disabled={
                            miniappLoading ||
                            miniappSaving ||
                            !miniappAdminEnabled
                        }
                        onClick={() => void toggleMiniappChat()}
                        className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50 ${
                            effectiveMiniappEnabled
                                ? "border-accent bg-accent"
                                : "border-border-subtle bg-surface"
                        }`}
                    >
                        <span
                            aria-hidden="true"
                            className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-150 ${
                                effectiveMiniappEnabled
                                    ? "translate-x-5"
                                    : "translate-x-1"
                            }`}
                        />
                    </button>
                </div>
            </div>

            <div className="rounded-xl border border-border-subtle bg-surface/50 px-4 py-3 text-caption leading-5 text-ink-muted">
                {t("profile.language.historyHint")}
            </div>
        </section>
    );
}
