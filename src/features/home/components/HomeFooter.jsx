import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, Globe, Moon, Sun } from "lucide-react";
import { loadLocale } from "@locales";
import { ScrollReveal } from "./ScrollMotion";

const HomeFooter = ({ theme, onToggleTheme }) => {
    const { t, i18n } = useTranslation();
    const [switchingLang, setSwitchingLang] = useState(false);
    const isEnglish = (i18n.language || i18n.resolvedLanguage || "zh")
        .toLowerCase()
        .startsWith("en");

    const handleToggleLanguage = async () => {
        if (switchingLang) return;
        const nextLang = isEnglish ? "zh" : "en";
        setSwitchingLang(true);
        try {
            await loadLocale(nextLang);
            await i18n.changeLanguage(nextLang);
        } finally {
            setSwitchingLang(false);
        }
    };

    return (
        <footer className="border-t border-border bg-canvas">
            {/* Spacious closing conversion horizon */}
            <div className="border-b border-border bg-surface-elevated">
                <ScrollReveal className="mx-auto flex max-w-[1320px] flex-col items-start justify-between gap-10 px-6 py-28 sm:px-10 sm:py-36 lg:flex-row lg:items-end lg:px-14 lg:py-40">
                    <div className="max-w-2xl">
                        <p className="text-caption font-medium tracking-wide text-ink-muted">
                            {t("home.cta.kicker")}
                        </p>
                        <h2
                            style={{
                                fontSize: "clamp(2rem, 3.2vw, 3rem)",
                                lineHeight: 1.18,
                                textWrap: "balance",
                            }}
                            className="mt-4 font-bold tracking-tight text-ink"
                        >
                            {t("home.cta.title")}
                        </h2>
                        <p className="mt-6 text-[1.0625rem] leading-[1.76] text-ink-secondary">
                            {t("home.cta.subtitle")}
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3.5">
                        <Link
                            to="/app"
                            className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-accent px-7 py-3 text-body font-medium text-brand-contrast whitespace-nowrap transition-colors duration-150 hover:bg-accent-700"
                        >
                            <span>{t("home.cta.primaryButton")}</span>
                            <ArrowRight
                                className="h-4 w-4 shrink-0"
                                aria-hidden="true"
                            />
                        </Link>
                        <Link
                            to="/login"
                            className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-full bg-surface px-6 py-3 text-body font-medium text-ink whitespace-nowrap transition-colors hover:bg-surface-hover"
                        >
                            {t("home.cta.signInLink")}
                        </Link>
                    </div>
                </ScrollReveal>
            </div>

            {/* Quiet footer links & utilities */}
            <div className="mx-auto max-w-[1320px] px-6 py-16 sm:px-10 lg:px-14 lg:py-20">
                <div className="grid gap-12 sm:grid-cols-2 lg:grid-cols-12">
                    <div className="lg:col-span-5">
                        <Link
                            to="/"
                            className="inline-flex items-center gap-2.5 text-title font-semibold tracking-tight text-ink"
                        >
                            <img
                                src="/lyraora-logo.svg?v=lyraora2"
                                alt=""
                                referrerPolicy="no-referrer"
                                className="h-6 w-6 rounded-md object-contain ring-1 ring-border"
                            />
                            <span>Lyraora</span>
                        </Link>
                        <p className="mt-4 max-w-sm text-caption leading-[1.7] text-ink-muted">
                            {t("home.footer.description")}
                        </p>
                    </div>

                    <div className="lg:col-span-2">
                        <p className="text-caption font-semibold text-ink">
                            {t("home.footer.productHeading")}
                        </p>
                        <ul className="mt-4 space-y-3 text-caption text-ink-muted">
                            <li>
                                <Link
                                    to="/app"
                                    className="transition-colors hover:text-ink"
                                >
                                    {t("home.footer.linkWorkspace")}
                                </Link>
                            </li>
                            <li>
                                <Link
                                    to="/creator"
                                    className="transition-colors hover:text-ink"
                                >
                                    {t("home.footer.linkCreator")}
                                </Link>
                            </li>
                            <li>
                                <a
                                    href="/blog"
                                    className="transition-colors hover:text-ink"
                                >
                                    {t("home.footer.linkBlog")}
                                </a>
                            </li>
                            <li>
                                <Link
                                    to="/login"
                                    className="transition-colors hover:text-ink"
                                >
                                    {t("home.footer.linkLogin")}
                                </Link>
                            </li>
                        </ul>
                    </div>

                    <div className="lg:col-span-2">
                        <p className="text-caption font-semibold text-ink">
                            {t("home.footer.sectionsHeading")}
                        </p>
                        <ul className="mt-4 space-y-3 text-caption text-ink-muted">
                            <li>
                                <a
                                    href="#agent"
                                    className="transition-colors hover:text-ink"
                                >
                                    {t("home.nav.agent")}
                                </a>
                            </li>
                            <li>
                                <a
                                    href="#creator"
                                    className="transition-colors hover:text-ink"
                                >
                                    {t("home.nav.creator")}
                                </a>
                            </li>
                            <li>
                                <a
                                    href="#ecosystem"
                                    className="transition-colors hover:text-ink"
                                >
                                    {t("home.nav.ecosystem")}
                                </a>
                            </li>
                            <li>
                                <a
                                    href="#architecture"
                                    className="transition-colors hover:text-ink"
                                >
                                    {t("home.nav.architecture")}
                                </a>
                            </li>
                        </ul>
                    </div>

                    <div className="lg:col-span-3">
                        <p className="text-caption font-semibold text-ink">
                            {t("home.footer.legalHeading")}
                        </p>
                        <ul className="mt-4 space-y-3 text-caption text-ink-muted">
                            <li>
                                <Link
                                    to="/legal/terms"
                                    className="transition-colors hover:text-ink"
                                >
                                    {t("home.footer.linkTerms")}
                                </Link>
                            </li>
                            <li>
                                <Link
                                    to="/legal/privacy"
                                    className="transition-colors hover:text-ink"
                                >
                                    {t("home.footer.linkPrivacy")}
                                </Link>
                            </li>
                            <li>
                                <a
                                    href="https://github.com/DsirNG/xander-lab-frontend"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="transition-colors hover:text-ink"
                                >
                                    GitHub
                                </a>
                            </li>
                        </ul>
                    </div>
                </div>

                <div className="mt-14 flex flex-col items-start justify-between gap-4 border-t border-border pt-7 sm:flex-row sm:items-center">
                    <p className="text-caption text-ink-muted">
                        © {new Date().getFullYear()} Lyraora
                    </p>

                    <div className="flex items-center gap-4">
                        <button
                            type="button"
                            onClick={handleToggleLanguage}
                            aria-label={t("home.footer.switchLanguageAria")}
                            className="inline-flex min-h-10 items-center gap-1.5 text-caption font-medium text-ink-secondary whitespace-nowrap transition-colors hover:text-ink"
                        >
                            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{isEnglish ? "中文" : "English"}</span>
                        </button>

                        <span aria-hidden="true" className="text-border-strong">
                            ·
                        </span>

                        <button
                            type="button"
                            onClick={onToggleTheme}
                            aria-label={t("home.footer.switchThemeAria")}
                            className="inline-flex min-h-10 items-center gap-1.5 text-caption font-medium text-ink-secondary whitespace-nowrap transition-colors hover:text-ink"
                        >
                            {theme === "dark" ? (
                                <Sun
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                />
                            ) : (
                                <Moon
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                />
                            )}
                            <span>
                                {theme === "dark"
                                    ? t("home.footer.lightTheme")
                                    : t("home.footer.darkTheme")}
                            </span>
                        </button>
                    </div>
                </div>
            </div>
        </footer>
    );
};

export default HomeFooter;
