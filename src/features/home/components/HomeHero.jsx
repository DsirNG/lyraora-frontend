import React, { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
    motion,
    useReducedMotion,
    useScroll,
    useSpring,
    useTransform,
} from "framer-motion";
import { ArrowRight, Check, FileText, Presentation, ShieldCheck } from "lucide-react";
import heroOpticsImage from "@/assets/images/deliverable_research_optics_1796980149911.jpg";
import pptKeynoteVisual from "@/assets/images/deliverable_ppt_keynote_visual_1796980150613.jpg";
import {
    getAccountEntryPath,
    splitBalancedHeadlineClauses,
} from "../utils/showcaseData";
import {
    EDITORIAL_EASE,
    PARALLAX_SPRING,
} from "../utils/scrollChoreography";
import { useDesktopParallaxEnabled } from "../hooks/useDesktopParallaxEnabled";

const BalancedHeadline = ({ text }) => {
    const clauses = splitBalancedHeadlineClauses(text);
    if (clauses.length <= 1) return text;
    return clauses.map((clause) => (
        <span key={clause} className="inline-block">
            {clause}
        </span>
    ));
};

const HomeHero = ({ isAuthenticated }) => {
    const { t } = useTranslation();
    const reduceMotion = useReducedMotion();
    const desktopParallax = useDesktopParallaxEnabled();
    const heroRef = useRef(null);
    const [backdropError, setBackdropError] = useState(false);
    const [slideImgError, setSlideImgError] = useState(false);
    const [selectedArtifact, setSelectedArtifact] = useState("ppt");
    const [approvalState, setApprovalState] = useState("pending");

    const { scrollYProgress } = useScroll({
        target: heroRef,
        offset: ["start start", "end start"],
    });

    const smoothProgress = useSpring(scrollYProgress, PARALLAX_SPRING);

    // 3-plane spring-damped parallax: optical backdrop drifts down, workspace window lifts, approval sheet accelerates faster + glides inward
    const backdropY = useTransform(smoothProgress, [0, 1], ["-6%", "14%"]);
    const backdropScale = useTransform(smoothProgress, [0, 1], [1.1, 1.0]);
    const workspaceY = useTransform(smoothProgress, [0, 1], [0, -44]);
    const workspaceScale = useTransform(smoothProgress, [0, 1], [1, 0.985]);
    const floatingSheetY = useTransform(smoothProgress, [0, 1], [0, -108]);
    const floatingSheetX = useTransform(smoothProgress, [0, 1], [0, -18]);

    const secondaryRoute = getAccountEntryPath(isAuthenticated);
    const secondaryLabel = isAuthenticated
        ? t("home.hero.secondaryAuthenticated")
        : t("home.hero.secondaryGuest");

    const enterProps = (delay = 0) =>
        reduceMotion
            ? {}
            : {
                  initial: { opacity: 0, y: 20 },
                  animate: { opacity: 1, y: 0 },
                  transition: {
                      duration: 0.68,
                      delay,
                      ease: EDITORIAL_EASE,
                  },
              };

    return (
        <section
            ref={heroRef}
            className="relative overflow-hidden bg-canvas pt-14 pb-20 sm:pt-20 sm:pb-28 lg:pt-24 lg:pb-32"
        >
            <div className="mx-auto max-w-[1360px] px-6 sm:px-10 lg:px-14">
                {/* Editorial Statement Block (Cursor / Anthropic Restraint: Zero slash kickers, Zero numbering) */}
                <div className="max-w-4xl">
                    <motion.h1
                        {...enterProps(0.04)}
                        style={{
                            fontSize: "clamp(2.35rem, 4.1vw, 3.75rem)",
                            lineHeight: 1.14,
                            textWrap: "balance",
                        }}
                        className="font-bold tracking-[-0.03em] text-ink"
                    >
                        <BalancedHeadline text={t("home.hero.title")} />
                    </motion.h1>

                    <motion.p
                        {...enterProps(0.12)}
                        className="mt-6 max-w-2xl text-[1.0625rem] leading-[1.74] text-ink-secondary sm:text-[1.125rem]"
                    >
                        {t("home.hero.subtitle")}
                    </motion.p>

                    <motion.div
                        {...enterProps(0.2)}
                        className="mt-9 flex flex-wrap items-center gap-3.5"
                    >
                        <Link
                            to="/app"
                            className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-accent px-7 py-3 text-body font-medium text-brand-contrast whitespace-nowrap transition-colors duration-150 hover:bg-accent-700"
                        >
                            <span>{t("home.hero.primaryCta")}</span>
                            <ArrowRight
                                className="h-4 w-4 shrink-0"
                                aria-hidden="true"
                            />
                        </Link>

                        <Link
                            to={secondaryRoute}
                            className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-full bg-surface px-6 py-3 text-body font-medium text-ink whitespace-nowrap transition-colors duration-150 hover:bg-surface-hover"
                        >
                            <span>{secondaryLabel}</span>
                        </Link>
                    </motion.div>
                </div>

                {/* Full-Bleed Framed Product Stage on Atmospheric Optical Backdrop (Inspired by Cursor Desktop + Overlapping Secondary Window) */}
                <motion.div
                    {...enterProps(0.26)}
                    className="relative mt-14 sm:mt-16 lg:mt-20"
                >
                    <div className="relative overflow-hidden rounded-[1.75rem] border border-border bg-[#111215] px-4 pt-6 pb-8 shadow-dialog sm:px-8 sm:pt-10 sm:pb-12 lg:px-14 lg:pt-14 lg:pb-16">
                        {/* Parallax Optical Prism Architectural Backdrop */}
                        {!backdropError ? (
                            <motion.img
                                src={heroOpticsImage}
                                alt={t("home.hero.imageAlt")}
                                referrerPolicy="no-referrer"
                                onError={() => setBackdropError(true)}
                                style={
                                    reduceMotion
                                        ? undefined
                                        : { y: backdropY, scale: backdropScale }
                                }
                                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55 will-change-transform"
                            />
                        ) : null}
                        <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/25 via-black/35 to-black/65"
                        />

                        {/* Primary Realistic Multi-Pane Lyraora Workspace Window */}
                        <motion.div
                            style={
                                desktopParallax
                                    ? { y: workspaceY, scale: workspaceScale }
                                    : undefined
                            }
                            className="relative z-10 mx-auto max-w-[1120px] overflow-hidden rounded-2xl border border-black/15 bg-surface-elevated text-ink shadow-[0_28px_70px_-16px_rgba(0,0,0,0.45)] will-change-transform"
                        >
                            {/* Subtle Window Chrome */}
                            <div className="flex items-center justify-between border-b border-border bg-canvas/90 px-4 py-2.5 sm:px-5">
                                <div
                                    aria-hidden="true"
                                    className="flex items-center gap-1.5"
                                >
                                    <span className="h-2.5 w-2.5 rounded-full bg-border-strong" />
                                    <span className="h-2.5 w-2.5 rounded-full bg-border-strong" />
                                    <span className="h-2.5 w-2.5 rounded-full bg-border-strong" />
                                </div>
                                <span className="text-caption font-medium text-ink-muted">
                                    {t("home.hero.windowTitle")}
                                </span>
                                <span className="w-12" aria-hidden="true" />
                            </div>

                            {/* Split Workspace Interior: Left Conversation + Artifacts, Right Live Deliverable Stage */}
                            <div className="grid divide-y divide-border lg:grid-cols-12 lg:divide-x lg:divide-y-0">
                                {/* Conversation & Structured Artifact Cards */}
                                <div className="flex flex-col justify-between bg-canvas/55 p-5 sm:p-7 lg:col-span-5">
                                    <div>
                                        <p className="text-caption font-semibold text-ink">
                                            {t("home.hero.windowThreadTitle")}
                                        </p>

                                        <div className="mt-4 rounded-xl border border-border bg-surface-elevated px-4 py-3 text-caption leading-relaxed text-ink">
                                            {t("home.hero.windowUserPrompt")}
                                        </div>

                                        <p className="mt-4 text-caption leading-[1.7] text-ink-secondary">
                                            {t("home.hero.windowAgentReply")}
                                        </p>

                                        {/* Interactive Deliverable Cards Inside Conversation */}
                                        <div className="mt-4 space-y-2.5">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setSelectedArtifact("ppt")
                                                }
                                                aria-pressed={
                                                    selectedArtifact === "ppt"
                                                }
                                                className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors duration-150 ${
                                                    selectedArtifact === "ppt"
                                                        ? "border-border-strong bg-surface-elevated shadow-subtle"
                                                        : "border-border bg-surface-elevated/60 hover:bg-surface-elevated"
                                                }`}
                                            >
                                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface text-ink">
                                                    <Presentation
                                                        className="h-4 w-4"
                                                        aria-hidden="true"
                                                    />
                                                </span>
                                                <span className="min-w-0 flex-1">
                                                    <span className="block truncate text-caption font-semibold text-ink">
                                                        {t(
                                                            "home.hero.windowArtifactPpt",
                                                        )}
                                                    </span>
                                                    <span className="block truncate text-micro text-ink-muted">
                                                        {t(
                                                            "home.hero.windowArtifactPptMeta",
                                                        )}
                                                    </span>
                                                </span>
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setSelectedArtifact("doc")
                                                }
                                                aria-pressed={
                                                    selectedArtifact === "doc"
                                                }
                                                className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors duration-150 ${
                                                    selectedArtifact === "doc"
                                                        ? "border-border-strong bg-surface-elevated shadow-subtle"
                                                        : "border-border bg-surface-elevated/60 hover:bg-surface-elevated"
                                                }`}
                                            >
                                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface text-ink">
                                                    <FileText
                                                        className="h-4 w-4"
                                                        aria-hidden="true"
                                                    />
                                                </span>
                                                <span className="min-w-0 flex-1">
                                                    <span className="block truncate text-caption font-semibold text-ink">
                                                        {t(
                                                            "home.hero.windowArtifactDoc",
                                                        )}
                                                    </span>
                                                    <span className="block truncate text-micro text-ink-muted">
                                                        {t(
                                                            "home.hero.windowArtifactDocMeta",
                                                        )}
                                                    </span>
                                                </span>
                                            </button>
                                        </div>
                                    </div>

                                    <p className="mt-6 border-t border-border pt-3.5 text-micro text-ink-muted">
                                        {t("home.hero.proofOne")} ·{" "}
                                        {t("home.hero.proofThree")}
                                    </p>
                                </div>

                                {/* Right Live Non-Modal Side Preview Stage */}
                                <div className="flex flex-col justify-between bg-surface-elevated p-5 sm:p-7 lg:col-span-7">
                                    <div className="flex items-center justify-between gap-4 border-b border-border pb-3">
                                        <span className="text-micro font-medium text-ink-muted">
                                            {t("home.hero.windowPreviewLabel")}
                                        </span>
                                        <span className="text-micro text-ink-muted">
                                            {selectedArtifact === "ppt"
                                                ? t(
                                                      "home.hero.windowArtifactPpt",
                                                  )
                                                : t(
                                                      "home.hero.windowArtifactDoc",
                                                  )}
                                        </span>
                                    </div>

                                    {selectedArtifact === "ppt" ? (
                                        <div className="mt-5 grid gap-5 rounded-xl bg-[#111215] p-5 text-white sm:grid-cols-12 sm:items-center sm:p-6">
                                            <div className="sm:col-span-7">
                                                <h2
                                                    style={{
                                                        textWrap: "balance",
                                                    }}
                                                    className="text-[1.125rem] font-bold leading-snug tracking-tight text-white sm:text-[1.25rem]"
                                                >
                                                    <BalancedHeadline
                                                        text={t(
                                                            "home.hero.windowPreviewHeadline",
                                                        )}
                                                    />
                                                </h2>
                                                <p className="mt-3 text-caption leading-[1.7] text-white/70">
                                                    {t(
                                                        "home.hero.windowPreviewBody",
                                                    )}
                                                </p>
                                            </div>
                                            <div className="overflow-hidden rounded-lg bg-black ring-1 ring-white/12 sm:col-span-5">
                                                {!slideImgError ? (
                                                    <img
                                                        src={pptKeynoteVisual}
                                                        alt={t(
                                                            "home.hero.windowPreviewHeadline",
                                                        )}
                                                        referrerPolicy="no-referrer"
                                                        onError={() =>
                                                            setSlideImgError(
                                                                true,
                                                            )
                                                        }
                                                        className="aspect-4/3 w-full object-cover"
                                                    />
                                                ) : (
                                                    <div className="aspect-4/3 w-full bg-white/5" />
                                                )}
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="mt-5 rounded-xl border border-border bg-canvas/60 p-5 sm:p-6">
                                            <p className="text-body font-semibold text-ink">
                                                {t(
                                                    "home.agent.documents.docxHeading",
                                                )}
                                            </p>
                                            <p className="mt-2.5 text-caption leading-[1.75] text-ink-secondary">
                                                {t(
                                                    "home.agent.documents.docxBody",
                                                )}
                                            </p>
                                            <div className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
                                                <div>
                                                    <p className="text-micro font-medium text-ink">
                                                        {t(
                                                            "home.agent.documents.docClause1Title",
                                                        )}
                                                    </p>
                                                    <p className="mt-1 text-micro leading-relaxed text-ink-muted">
                                                        {t(
                                                            "home.agent.documents.docClause1Body",
                                                        )}
                                                    </p>
                                                </div>
                                                <div>
                                                    <p className="text-micro font-medium text-ink">
                                                        {t(
                                                            "home.agent.documents.docClause2Title",
                                                        )}
                                                    </p>
                                                    <p className="mt-1 text-micro leading-relaxed text-ink-muted">
                                                        {t(
                                                            "home.agent.documents.docClause2Body",
                                                        )}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-micro text-ink-muted lg:max-w-[14.5rem]">
                                        <span>{t("home.hero.proofTwo")}</span>
                                    </div>
                                </div>
                            </div>
                        </motion.div>

                        {/* Overlapping Secondary Window ("高级差位", echoing Cursor CLI over Cursor Desktop): Live Human Approval Card */}
                        <motion.div
                            style={
                                desktopParallax
                                    ? { y: floatingSheetY, x: floatingSheetX }
                                    : undefined
                            }
                            className="relative z-20 mx-auto mt-4 max-w-[392px] rounded-2xl border border-black/15 bg-surface-elevated p-4 text-ink shadow-[0_24px_60px_-14px_rgba(0,0,0,0.5)] will-change-transform sm:p-5 lg:mt-[-2.75rem] lg:mr-3 lg:ml-auto"
                        >
                            <div className="flex items-start justify-between gap-3">
                                <div className="flex items-center gap-2 text-micro font-medium text-ink-muted">
                                    <ShieldCheck
                                        className="h-3.5 w-3.5 text-ink"
                                        aria-hidden="true"
                                    />
                                    <span>
                                        {t("home.hero.windowApprovalTitle")}
                                    </span>
                                </div>
                                <span className="text-micro text-ink-muted">
                                    {t("home.creator.platforms.wechat")}
                                </span>
                            </div>

                            <p className="mt-2 text-body font-semibold text-ink">
                                {t("home.hero.windowApprovalAction")}
                            </p>
                            <p className="mt-1 text-micro leading-relaxed text-ink-secondary">
                                {t("home.hero.windowApprovalMeta")}
                            </p>

                            <div className="mt-3.5 flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setApprovalState("approved")}
                                    className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-accent px-3.5 py-1.5 text-micro font-medium text-brand-contrast transition-colors hover:bg-accent-700"
                                >
                                    {approvalState === "approved" ? (
                                        <Check
                                            className="h-3.5 w-3.5"
                                            aria-hidden="true"
                                        />
                                    ) : null}
                                    <span>
                                        {t("home.hero.windowApprovalConfirm")}
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setApprovalState("pending")}
                                    className="inline-flex min-h-8 items-center rounded-lg bg-surface px-3 py-1.5 text-micro font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
                                >
                                    {t("home.hero.windowApprovalCancel")}
                                </button>
                            </div>
                        </motion.div>
                    </div>
                </motion.div>
            </div>
        </section>
    );
};

export default HomeHero;
