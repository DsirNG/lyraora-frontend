import React, { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useScroll } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import creatorMonolithImage from "@/assets/images/creator_publishing_monolith_1796980153826.jpg";
import {
    PLATFORM_LOGOS,
    splitBalancedHeadlineClauses,
} from "../utils/showcaseData";
import { computeCascadingColumnRange } from "../utils/scrollChoreography";
import {
    ParallaxColumn,
    ParallaxMediaFrame,
    ScrollReveal,
} from "./ScrollMotion";

const PUBLISHING_PILLARS = [
    {
        id: "draft",
        titleKey: "home.creator.step1Title",
        bodyKey: "home.creator.step1Body",
    },
    {
        id: "sync",
        titleKey: "home.creator.step2Title",
        bodyKey: "home.creator.step2Body",
    },
    {
        id: "manage",
        titleKey: "home.creator.step3Title",
        bodyKey: "home.creator.step3Body",
    },
];

const BalancedClauses = ({ text }) => {
    const clauses = splitBalancedHeadlineClauses(text);
    if (clauses.length <= 1) return text;
    return clauses.map((clause) => (
        <span key={clause} className="inline-block">
            {clause}
        </span>
    ));
};

const HomeCreatorBento = () => {
    const { t } = useTranslation();
    const [imageError, setImageError] = useState(false);

    const row1Ref = useRef(null);
    const pillarsRef = useRef(null);
    const row2Ref = useRef(null);

    const { scrollYProgress: row1Progress } = useScroll({
        target: row1Ref,
        offset: ["start end", "end start"],
    });

    const { scrollYProgress: pillarsProgress } = useScroll({
        target: pillarsRef,
        offset: ["start end", "end start"],
    });

    const { scrollYProgress: row2Progress } = useScroll({
        target: row2Ref,
        offset: ["start end", "end start"],
    });

    const topPlatforms = PLATFORM_LOGOS.slice(0, 4);
    const bottomPlatforms = PLATFORM_LOGOS.slice(4, 8);

    const renderPlatformTile = (platform) => (
        <div
            key={platform.id}
            className="flex items-center gap-3 rounded-xl bg-canvas px-3.5 py-3"
        >
            <img
                src={platform.logo}
                alt=""
                referrerPolicy="no-referrer"
                className="h-5 w-5 shrink-0 object-contain"
            />
            <div className="min-w-0">
                <p className="truncate text-caption font-medium text-ink">
                    {t(`home.creator.platforms.${platform.id}`)}
                </p>
                <p className="mt-0.5 truncate text-micro text-ink-muted">
                    {platform.mode === "cloud"
                        ? t("home.creator.modeCloud")
                        : t("home.creator.modeLocal")}
                </p>
            </div>
        </div>
    );

    return (
        <section
            id="creator"
            className="relative scroll-mt-[4.25rem] overflow-x-clip border-t border-border bg-canvas py-28 sm:py-36 lg:py-44"
        >
            <div className="mx-auto max-w-[1360px] px-6 sm:px-10 lg:px-14">
                {/* Clean Editorial Header (Zero 02 / Numbering) */}
                <ScrollReveal className="grid gap-6 lg:grid-cols-12 lg:items-end lg:gap-12">
                    <div className="lg:col-span-7">
                        <h2
                            style={{
                                fontSize: "clamp(2rem, 3.2vw, 2.9rem)",
                                lineHeight: 1.18,
                            }}
                            className="font-bold tracking-[-0.025em] text-ink"
                        >
                            <BalancedClauses text={t("home.creator.title")} />
                        </h2>
                    </div>
                    <div className="lg:col-span-5">
                        <p className="text-[1rem] leading-[1.74] text-ink-secondary">
                            {t("home.creator.subtitle")}
                        </p>
                    </div>
                </ScrollReveal>

                {/* Row 1: Opposing-Velocity Staggered Cards — Left Anchored Drift vs Right Fast Upward Glide */}
                <div
                    ref={row1Ref}
                    className="relative mt-16 grid gap-8 lg:mt-24 lg:grid-cols-12 lg:items-start lg:gap-10"
                >
                    <ParallaxColumn
                        as="article"
                        scrollYProgress={row1Progress}
                        yRange={[-34, 46]}
                        className="flex flex-col justify-between rounded-2xl border border-border bg-surface-elevated p-8 shadow-subtle sm:p-10 lg:col-span-7 lg:p-11"
                    >
                        <div>
                            <p className="text-caption font-medium text-ink-muted">
                                {t("home.creator.publishKicker")}
                            </p>
                            <h3 className="mt-3 text-display font-bold tracking-tight text-ink">
                                {t("home.creator.publishTitle")}
                            </h3>
                            <p className="mt-4 max-w-xl text-[0.96875rem] leading-[1.74] text-ink-secondary">
                                {t("home.creator.publishBody")}
                            </p>

                            {/* Dual-Track Opposing Horizontal Micro-Glide Across 8 Platforms */}
                            <div className="mt-9 space-y-3 overflow-hidden py-1 sm:space-y-3.5">
                                <ParallaxColumn
                                    scrollYProgress={row1Progress}
                                    xRange={[-14, 14]}
                                    className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-3.5"
                                >
                                    {topPlatforms.map(renderPlatformTile)}
                                </ParallaxColumn>
                                <ParallaxColumn
                                    scrollYProgress={row1Progress}
                                    xRange={[14, -14]}
                                    className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-3.5"
                                >
                                    {bottomPlatforms.map(renderPlatformTile)}
                                </ParallaxColumn>
                            </div>
                        </div>

                        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6">
                            <p className="text-caption leading-relaxed text-ink-muted">
                                {t("home.creator.publishProof")}
                            </p>
                            <Link
                                to="/creator"
                                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 text-body font-medium text-ink underline-offset-4 whitespace-nowrap hover:underline"
                            >
                                <span>{t("home.creator.openCreator")}</span>
                                <ArrowUpRight
                                    className="h-4 w-4 shrink-0"
                                    aria-hidden="true"
                                />
                            </Link>
                        </div>
                    </ParallaxColumn>

                    <ParallaxColumn
                        as="article"
                        scrollYProgress={row1Progress}
                        yRange={[92, -88]}
                        className="flex flex-col overflow-hidden rounded-2xl border border-border bg-surface-elevated shadow-subtle lg:col-span-5 lg:mt-10"
                    >
                        <ParallaxMediaFrame
                            className="aspect-4/3 w-full bg-[#111215]"
                            offsetRange={["-9%", "9%"]}
                            scaleRange={[1.1, 1.0]}
                        >
                            {!imageError ? (
                                <img
                                    src={creatorMonolithImage}
                                    alt={t("home.creator.imageAlt")}
                                    referrerPolicy="no-referrer"
                                    onError={() => setImageError(true)}
                                    className="h-full w-full object-cover"
                                />
                            ) : (
                                <div className="flex h-full w-full items-center justify-center bg-surface p-8">
                                    <span className="text-body font-medium text-ink-muted">
                                        {t("home.creator.seriesTitle")}
                                    </span>
                                </div>
                            )}
                        </ParallaxMediaFrame>

                        <div className="flex flex-1 flex-col justify-between p-8 sm:p-9">
                            <div>
                                <p className="text-caption font-medium text-ink-muted">
                                    {t("home.creator.seriesKicker")}
                                </p>
                                <h3 className="mt-3 text-display font-bold tracking-tight text-ink">
                                    {t("home.creator.seriesTitle")}
                                </h3>
                                <p className="mt-4 text-[0.96875rem] leading-[1.74] text-ink-secondary">
                                    {t("home.creator.seriesBody")}
                                </p>
                            </div>
                            <p className="mt-8 border-t border-border pt-5 text-caption text-ink-muted">
                                {t("home.creator.seriesProof")}
                            </p>
                        </div>
                    </ParallaxColumn>
                </div>

                {/* Cascading Diagonal 3-Column Publishing Pillars (Converge Cleanly Through Center) */}
                <div
                    ref={pillarsRef}
                    className="relative my-24 grid gap-8 border-y border-border py-14 sm:grid-cols-3 lg:my-32 lg:gap-14 lg:py-16"
                >
                    {PUBLISHING_PILLARS.map((pillar, idx) => (
                        <ParallaxColumn
                            key={pillar.id}
                            scrollYProgress={pillarsProgress}
                            yRange={computeCascadingColumnRange(idx, 3, 24)}
                        >
                            <h3 className="text-heading font-semibold tracking-tight text-ink">
                                {t(pillar.titleKey)}
                            </h3>
                            <p className="mt-2.5 text-[0.9375rem] leading-[1.72] text-ink-secondary">
                                {t(pillar.bodyKey)}
                            </p>
                        </ParallaxColumn>
                    ))}
                </div>

                {/* Row 2: Reversed X-Crossing Opposing-Velocity Scroll — Left Fast Glide vs Right Anchored Drift */}
                <div
                    ref={row2Ref}
                    className="relative grid gap-8 lg:grid-cols-12 lg:items-start lg:gap-10"
                >
                    <ParallaxColumn
                        as="article"
                        scrollYProgress={row2Progress}
                        yRange={[88, -76]}
                        className="flex flex-col justify-between rounded-2xl border border-border bg-surface-elevated p-8 shadow-subtle sm:p-10 lg:col-span-5 lg:mt-8"
                    >
                        <div>
                            <p className="text-caption font-medium text-ink-muted">
                                {t("home.creator.approvalKicker")}
                            </p>
                            <h3 className="mt-3 text-display font-bold tracking-tight text-ink">
                                {t("home.creator.approvalTitle")}
                            </h3>
                            <p className="mt-4 text-[0.96875rem] leading-[1.74] text-ink-secondary">
                                {t("home.creator.approvalBody")}
                            </p>

                            {/* Calm Natural-Language Approval Chain */}
                            <div className="mt-8 flex items-center justify-between gap-2 border-y border-border py-4 text-caption text-ink-secondary">
                                <span>{t("home.creator.approvalFlow1")}</span>
                                <span
                                    aria-hidden="true"
                                    className="text-ink-faint"
                                >
                                    →
                                </span>
                                <span className="font-semibold text-ink">
                                    {t("home.creator.approvalFlow2")}
                                </span>
                                <span
                                    aria-hidden="true"
                                    className="text-ink-faint"
                                >
                                    →
                                </span>
                                <span>{t("home.creator.approvalFlow3")}</span>
                            </div>
                        </div>

                        <p className="mt-7 text-caption leading-relaxed text-ink-muted">
                            {t("home.creator.approvalProof")}
                        </p>
                    </ParallaxColumn>

                    <ParallaxColumn
                        as="article"
                        scrollYProgress={row2Progress}
                        yRange={[-30, 44]}
                        className="flex flex-col justify-between rounded-2xl border border-border bg-surface-elevated p-8 shadow-subtle sm:p-10 lg:col-span-7 lg:p-11"
                    >
                        <div>
                            <p className="text-caption font-medium text-ink-muted">
                                {t("home.creator.clientsKicker")}
                            </p>
                            <h3 className="mt-3 text-display font-bold tracking-tight text-ink">
                                {t("home.creator.clientsTitle")}
                            </h3>
                            <p className="mt-4 max-w-xl text-[0.96875rem] leading-[1.74] text-ink-secondary">
                                {t("home.creator.clientsBody")}
                            </p>
                        </div>

                        {/* Anthropic-style Clean Hairline Specification Rows */}
                        <dl className="mt-9 divide-y divide-border border-y border-border">
                            <div className="flex items-center justify-between gap-6 py-4">
                                <dt className="text-caption text-ink-muted">
                                    {t("home.creator.clientsSpec1Label")}
                                </dt>
                                <dd className="text-body font-medium text-ink">
                                    {t("home.creator.clientsSpec1Value")}
                                </dd>
                            </div>
                            <div className="flex items-center justify-between gap-6 py-4">
                                <dt className="text-caption text-ink-muted">
                                    {t("home.creator.clientsSpec2Label")}
                                </dt>
                                <dd className="text-body font-medium text-ink">
                                    {t("home.creator.clientsSpec2Value")}
                                </dd>
                            </div>
                            <div className="flex items-center justify-between gap-6 py-4">
                                <dt className="text-caption text-ink-muted">
                                    {t("home.creator.clientsSpec3Label")}
                                </dt>
                                <dd className="text-body font-medium text-ink">
                                    {t("home.creator.clientsSpec3Value")}
                                </dd>
                            </div>
                        </dl>
                    </ParallaxColumn>
                </div>
            </div>
        </section>
    );
};

export default HomeCreatorBento;
