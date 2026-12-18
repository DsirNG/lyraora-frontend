/**
 * Pure scroll choreography & motion interpolation helpers for the Lyraora homepage.
 * Kept 100% free of DOM / React dependencies so every formula is unit-tested via node:test.
 */

import { WORKFLOW_IDS } from "./showcaseData.js";

export const EDITORIAL_EASE = [0.16, 1, 0.3, 1];

/**
 * Clamps an arbitrary numeric progress value into [0, 1].
 */
export function clampProgress(value) {
    if (!Number.isFinite(value)) return 0;
    return Math.max(0, Math.min(1, value));
}

/**
 * Cubic ease-out curve for smooth count-up and scroll-triggered settling.
 */
export function easeOutCubic(progress) {
    const t = clampProgress(progress);
    return 1 - (1 - t) ** 3;
}

/**
 * Maps continuous section scroll progress [0, 1] to a discrete workflow index [0, total - 1].
 */
export function resolveScrollWorkflowIndex(progress, total = WORKFLOW_IDS.length) {
    if (!Number.isFinite(total) || total <= 1) return 0;
    const p = clampProgress(progress);
    return Math.min(total - 1, Math.floor(p * total));
}

/**
 * Resolves which scrollytelling chapter ID is closest to the viewport reading anchor.
 *
 * @param {Array<{ id: string, top: number, bottom: number }>} chapters
 * @param {number} anchorY - Target focal Y coordinate in viewport pixels (e.g. innerHeight * 0.38)
 * @param {string} fallbackId - Fallback workflow ID when no chapters are measured
 */
export function resolveNearestChapterId(
    chapters,
    anchorY,
    fallbackId = WORKFLOW_IDS[0],
) {
    if (!Array.isArray(chapters) || chapters.length === 0 || !Number.isFinite(anchorY)) {
        return WORKFLOW_IDS.includes(fallbackId) ? fallbackId : WORKFLOW_IDS[0];
    }

    let bestId = null;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (const chapter of chapters) {
        if (
            !chapter ||
            !WORKFLOW_IDS.includes(chapter.id) ||
            !Number.isFinite(chapter.top) ||
            !Number.isFinite(chapter.bottom)
        ) {
            continue;
        }

        // If the focal anchor lies directly inside the chapter bounds, distance is 0
        // with a small tie-breaker toward the chapter's center.
        const center = (chapter.top + chapter.bottom) / 2;
        const containsAnchor = anchorY >= chapter.top && anchorY <= chapter.bottom;
        const distance = containsAnchor
            ? Math.abs(center - anchorY) * 0.1
            : Math.min(
                  Math.abs(chapter.top - anchorY),
                  Math.abs(chapter.bottom - anchorY),
              );

        if (distance < bestDistance) {
            bestDistance = distance;
            bestId = chapter.id;
        }
    }

    return bestId || (WORKFLOW_IDS.includes(fallbackId) ? fallbackId : WORKFLOW_IDS[0]);
}

/**
 * Parses a display metric string like "27+" or "8" into numeric target + suffix.
 */
export function parseMetricTarget(rawValue) {
    const str = String(rawValue ?? "").trim();
    const match = str.match(/^(\d+)(.*)$/);
    if (!match) {
        return { target: 0, suffix: str };
    }
    return {
        target: Number.parseInt(match[1], 10),
        suffix: match[2] || "",
    };
}

/**
 * Formats an eased count-up display value for a given progress [0, 1].
 */
export function interpolateMetricCount(rawValue, progress) {
    const { target, suffix } = parseMetricTarget(rawValue);
    if (target <= 0) return `${rawValue ?? ""}`;
    const eased = easeOutCubic(progress);
    const current = Math.round(target * eased);
    return `${current}${suffix}`;
}

/**
 * Tactile spring preset for scroll-linked parallax plates (smooth inertia without rubbery bounce).
 */
export const PARALLAX_SPRING = {
    stiffness: 140,
    damping: 26,
    mass: 0.35,
};

/**
 * Deterministic linear interpolation of a parallax travel range [from, to] over clamped [0, 1] progress.
 */
export function computeParallaxOffset(progress, range = [0, 0]) {
    const p = clampProgress(progress);
    const from = Number.isFinite(range?.[0]) ? range[0] : 0;
    const to = Number.isFinite(range?.[1]) ? range[1] : 0;
    return from + (to - from) * p;
}

/**
 * Computes stepped diagonal scroll travel [startY, endY] for multi-column staggered cards.
 * Columns start diagonally staggered below and converge toward a clean horizon as they enter center,
 * then drift apart subtly on exit.
 */
export function computeCascadingColumnRange(
    columnIndex,
    totalColumns = 3,
    stepPx = 28,
) {
    const safeTotal = Math.max(1, Math.floor(totalColumns || 1));
    const safeIdx = Math.max(0, Math.min(safeTotal - 1, Math.floor(columnIndex || 0)));
    const safeStep = Number.isFinite(stepPx) ? stepPx : 28;
    const startY = (safeIdx + 1) * safeStep;
    const endY = -((safeIdx + 1) * Math.round(safeStep * 0.65));
    return [startY, endY];
}

/**
 * Computes subtle depth scale [0.94..1.0] for a sticky-stacked card deck.
 * Cards earlier in the stack subtly recede as subsequent cards glide over them.
 */
export function computeStickyDeckScale(index, total, sectionProgress) {
    const safeTotal = Math.max(1, Math.floor(total || 1));
    const safeIdx = Math.max(0, Math.min(safeTotal - 1, Math.floor(index || 0)));
    const depthBehindTop = safeTotal - 1 - safeIdx;
    if (depthBehindTop <= 0) return 1;

    const p = clampProgress(sectionProgress);
    const minScale = Math.max(0.92, 1 - depthBehindTop * 0.022);
    const startAt = safeIdx / safeTotal;
    const localProgress = clampProgress((p - startAt) / Math.max(0.15, 1 - startAt));
    return Number((1 - (1 - minScale) * localProgress).toFixed(4));
}

