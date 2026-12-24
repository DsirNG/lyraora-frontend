import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { useToast } from "@shared/hooks/useToast";
import { loadLocale } from "@/locales";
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
    const toast = useToast();
    const locale = (i18n.resolvedLanguage || i18n.language || "zh").split(
        "-",
    )[0];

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

                <div className="flex items-start justify-between gap-4 border-t border-border-subtle pt-5 opacity-60">
                    <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-body font-semibold text-ink-muted">
                                {t("profile.language.miniappChatTitle")}
                            </span>
                            <span className="rounded-full bg-surface-muted px-2 py-0.5 text-micro font-medium text-ink-faint">
                                {t("profile.language.miniappChatDiscontinuedBadge")}
                            </span>
                        </div>
                        <div className="text-caption leading-5 text-ink-faint">
                            {t("profile.language.miniappChatDiscontinuedDesc")}
                        </div>
                    </div>
                    <button
                        type="button"
                        role="switch"
                        aria-checked={false}
                        aria-label={t("profile.language.miniappChatTitle")}
                        disabled
                        className="relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-not-allowed items-center rounded-full border border-border-subtle bg-surface-muted opacity-70"
                    >
                        <span
                            aria-hidden="true"
                            className="inline-block h-4 w-4 translate-x-1 rounded-full bg-white/80 shadow-sm"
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
