import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
    AnimatePresence,
    motion,
    useReducedMotion,
} from "framer-motion";
import { Menu, X } from "lucide-react";
import { EDITORIAL_EASE } from "../utils/scrollChoreography";

const NAV_ITEMS = [
    { id: "agent", href: "#agent", labelKey: "home.nav.agent" },
    { id: "creator", href: "#creator", labelKey: "home.nav.creator" },
    { id: "ecosystem", href: "#ecosystem", labelKey: "home.nav.ecosystem" },
    {
        id: "architecture",
        href: "#architecture",
        labelKey: "home.nav.architecture",
    },
    { id: "blog", href: "/blog", labelKey: "home.nav.blog", isPath: true },
];

const HomeNavbar = ({ isAuthenticated }) => {
    const { t } = useTranslation();
    const reduceMotion = useReducedMotion();
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [isScrolled, setIsScrolled] = useState(false);

    useEffect(() => {
        if (typeof window === "undefined") return undefined;
        const handleScroll = () => {
            setIsScrolled(window.scrollY > 24);
        };
        handleScroll();
        window.addEventListener("scroll", handleScroll, { passive: true });
        return () => window.removeEventListener("scroll", handleScroll);
    }, []);

    useEffect(() => {
        if (!mobileMenuOpen) return undefined;
        const onKeyDown = (event) => {
            if (event.key === "Escape") setMobileMenuOpen(false);
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [mobileMenuOpen]);

    const handleAnchorClick = (event, targetId) => {
        setMobileMenuOpen(false);
        if (typeof document === "undefined") return;
        const target = document.getElementById(targetId);
        if (!target) return;
        event.preventDefault();
        target.scrollIntoView({
            behavior: reduceMotion ? "auto" : "smooth",
            block: "start",
        });
    };

    const primaryCtaLabel = isAuthenticated
        ? t("home.nav.openWorkspace")
        : t("home.nav.startNow");

    return (
        <header
            className={`sticky top-0 z-40 transition-colors duration-200 ${
                isScrolled || mobileMenuOpen
                    ? "border-b border-border bg-canvas/88 shadow-subtle backdrop-blur-xl"
                    : "border-b border-transparent bg-canvas/72 backdrop-blur-md"
            }`}
        >
            <div className="mx-auto flex h-[4.25rem] max-w-[1320px] items-center justify-between gap-8 px-6 sm:px-10 lg:px-14">
                {/* Zone 1: Single clean brand wordmark */}
                <Link
                    to="/"
                    aria-label="Lyraora"
                    className="inline-flex shrink-0 items-center gap-2.5 text-title font-semibold tracking-tight text-ink whitespace-nowrap"
                >
                    <img
                        src="/lyraora-logo.svg?v=lyraora2"
                        alt=""
                        referrerPolicy="no-referrer"
                        className="h-7 w-7 rounded-lg object-contain ring-1 ring-border"
                    />
                    <span>Lyraora</span>
                </Link>

                {/* Zone 2: 4 concise single-line navigation links */}
                <nav
                    aria-label={t("home.nav.ariaLabel")}
                    className="hidden items-center gap-9 md:flex"
                >
                    {NAV_ITEMS.map((item) => (
                        <a
                            key={item.id}
                            href={item.href}
                            onClick={(e) => {
                                if (item.isPath) {
                                    setMobileMenuOpen(false);
                                    return;
                                }
                                handleAnchorClick(e, item.id);
                            }}
                            className="shrink-0 whitespace-nowrap text-body font-medium text-ink-secondary underline-offset-8 transition-colors duration-150 hover:text-ink hover:underline"
                        >
                            {t(item.labelKey)}
                        </a>
                    ))}
                </nav>

                {/* Zone 3: Single primary action on desktop, menu toggle on mobile */}
                <div className="flex shrink-0 items-center gap-3">
                    <Link
                        to="/app"
                        className="hidden min-h-10 shrink-0 items-center justify-center rounded-full bg-accent px-5 py-2 text-body font-medium text-brand-contrast whitespace-nowrap transition-colors duration-150 hover:bg-accent-700 md:inline-flex"
                    >
                        {primaryCtaLabel}
                    </Link>

                    <button
                        type="button"
                        onClick={() => setMobileMenuOpen((prev) => !prev)}
                        aria-expanded={mobileMenuOpen}
                        aria-controls="home-mobile-navigation"
                        aria-label={
                            mobileMenuOpen
                                ? t("home.nav.closeMenu")
                                : t("home.nav.openMenu")
                        }
                        className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border text-ink transition-colors duration-150 hover:bg-surface md:hidden"
                    >
                        {mobileMenuOpen ? (
                            <X className="h-5 w-5" aria-hidden="true" />
                        ) : (
                            <Menu className="h-5 w-5" aria-hidden="true" />
                        )}
                    </button>
                </div>
            </div>

            {/* Clean continuous bottom hairline (eliminates wide-screen partial black bar artifact) */}

            <AnimatePresence initial={false}>
                {mobileMenuOpen ? (
                    <motion.div
                        id="home-mobile-navigation"
                        initial={reduceMotion ? false : { opacity: 0, y: -8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
                        transition={{ duration: 0.18, ease: EDITORIAL_EASE }}
                        className="border-t border-border bg-surface-elevated px-6 py-6 md:hidden"
                    >
                        <nav
                            aria-label={t("home.nav.mobileAriaLabel")}
                            className="flex flex-col gap-1.5"
                        >
                            {NAV_ITEMS.map((item) => (
                                <a
                                    key={item.id}
                                    href={item.href}
                                    onClick={(e) => {
                                        if (item.isPath) {
                                            setMobileMenuOpen(false);
                                            return;
                                        }
                                        handleAnchorClick(e, item.id);
                                    }}
                                    className="flex min-h-11 items-center rounded-lg px-3 text-body font-medium text-ink-secondary transition-colors hover:bg-surface hover:text-ink"
                                >
                                    {t(item.labelKey)}
                                </a>
                            ))}
                        </nav>
                        <div className="mt-5 border-t border-border pt-5">
                            <Link
                                to="/app"
                                onClick={() => setMobileMenuOpen(false)}
                                className="flex min-h-11 w-full items-center justify-center rounded-xl bg-accent px-4 py-2.5 text-body font-medium text-brand-contrast whitespace-nowrap transition-colors hover:bg-accent-700"
                            >
                                {primaryCtaLabel}
                            </Link>
                        </div>
                    </motion.div>
                ) : null}
            </AnimatePresence>
        </header>
    );
};

export default HomeNavbar;
