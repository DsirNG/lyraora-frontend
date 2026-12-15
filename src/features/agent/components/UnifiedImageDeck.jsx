import { useRef } from "react";
import { useTranslation } from "react-i18next";
import {
    ChevronLeft,
    ChevronRight,
    Image as ImageIcon,
    Layers,
    LayoutGrid,
    Loader2,
    Maximize2,
} from "lucide-react";
import { STACK_MAX_HEIGHT, fitBoundedImageBox } from "./imageBox";

const OVERLAY_BTN =
    "absolute z-10 inline-flex shrink-0 items-center justify-center gap-1 rounded-full bg-black/60 p-2 text-white backdrop-blur transition hover:bg-black/80 disabled:opacity-30";

export function ImageLoadingPlaceholder({ label }) {
    return (
        <div
            role="status"
            aria-label={label}
            className="gallery-loading absolute inset-0 flex flex-col items-center justify-center gap-2 bg-surface-muted text-ink-faint animate-pulse"
        >
            <ImageIcon size={26} aria-hidden="true" />
            <Loader2 size={16} className="animate-spin" aria-hidden="true" />
        </div>
    );
}

/**
 * Single unified interactive stacked-card deck used across ImageStack,
 * NativeGallery, and ZipArtifact so every multi-image card in chat shares the
 * exact same aspect-preserving bounded window, straight stacked depth,
 * overlay controls, and stack <-> grid toggle.
 */
export default function UnifiedImageDeck({
    count,
    index,
    grid,
    onToggleGrid,
    onPrev,
    onNext,
    canPrev,
    canNext,
    onExpand,
    expandLabel,
    naturalSize,
    behindCards = [],
    frontCard,
    gridHeaderActions,
    gridContent,
    footer,
    className = "",
}) {
    const { t } = useTranslation();
    const touchStart = useRef(null);
    const box = fitBoundedImageBox(naturalSize?.width, naturalSize?.height);

    if (grid) {
        return (
            <div className={`my-3 w-[min(86vw,520px)] max-w-full ${className}`}>
                <div className="flex max-h-[min(420px,50vh)] flex-col rounded-2xl border border-border bg-surface p-1.5">
                    <div className="flex shrink-0 items-center justify-between gap-2 px-1.5 pb-1.5 text-sm">
                        <button
                            type="button"
                            title={t("gallery.fold")}
                            aria-label={t("gallery.fold")}
                            onClick={() => onToggleGrid(false)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium text-ink transition hover:bg-ink/10"
                        >
                            <Layers size={15} />
                            <span className="tabular-nums">{count}</span>
                        </button>
                        <div className="flex items-center gap-1">
                            {gridHeaderActions}
                            {onExpand ? (
                                <button
                                    type="button"
                                    title={expandLabel || t("gallery.full")}
                                    aria-label={expandLabel || t("gallery.full")}
                                    onClick={onExpand}
                                    className="inline-flex shrink-0 items-center justify-center rounded-full p-2 text-ink transition hover:bg-ink/10"
                                >
                                    <Maximize2 size={16} />
                                </button>
                            ) : null}
                        </div>
                    </div>
                    {gridContent}
                </div>
                {footer ? <div className="mt-2">{footer}</div> : null}
            </div>
        );
    }

    return (
        <div className={`w-fit max-w-full ${className}`}>
            <div
                tabIndex={0}
                className="group relative isolate my-3 w-fit max-w-full touch-pan-y touch-pinch-zoom pb-3 pr-3 outline-none"
                onKeyDown={(e) => {
                    if (e.key === "ArrowLeft" && canPrev) {
                        e.preventDefault();
                        onPrev?.();
                    } else if (e.key === "ArrowRight" && canNext) {
                        e.preventDefault();
                        onNext?.();
                    }
                }}
                onTouchStart={(e) => {
                    touchStart.current =
                        e.touches.length === 1 ? e.touches[0] : null;
                }}
                onTouchEnd={(e) => {
                    const a = touchStart.current;
                    const b = e.changedTouches[0];
                    touchStart.current = null;
                    if (!a || !b) return;
                    const d = b.clientX - a.clientX;
                    if (
                        Math.abs(d) >
                        Math.max(45, Math.abs(b.clientY - a.clientY) * 1.5)
                    ) {
                        if (d < 0 && canNext) onNext?.();
                        else if (d > 0 && canPrev) onPrev?.();
                    }
                }}
            >
                {behindCards.map((card, idx) => {
                    // Render back-to-front: first entry is deeper (offset 3), second is closer (offset 1.5)
                    const isDeep = behindCards.length === 2 && idx === 0;
                    return (
                        <div
                            key={card.key}
                            aria-hidden="true"
                            className={`pointer-events-none absolute inset-0 bottom-3 right-3 -z-10 overflow-hidden rounded-2xl border border-border/80 bg-surface-muted shadow-sm transition-transform motion-reduce:transition-none ${
                                isDeep
                                    ? "translate-x-3 translate-y-3 opacity-75 group-hover:translate-x-4 group-hover:translate-y-4"
                                    : "translate-x-1.5 translate-y-1.5 opacity-90 group-hover:translate-x-2 group-hover:translate-y-2"
                            }`}
                        >
                            {card.content}
                        </div>
                    );
                })}
                <div
                    className="relative flex overflow-hidden rounded-2xl border border-border/70 bg-surface-muted shadow-md transition-[width,height] duration-150"
                    style={{
                        width: `min(82vw, ${box.width}px)`,
                        aspectRatio: box.ratio,
                        maxHeight: `min(58dvh, ${STACK_MAX_HEIGHT}px)`,
                    }}
                >
                    {frontCard}
                    <button
                        type="button"
                        title={t("gallery.grid")}
                        aria-label={t("gallery.grid")}
                        onClick={() => onToggleGrid(true)}
                        className={`${OVERLAY_BTN} left-2.5 top-2.5 whitespace-nowrap px-2.5 py-1.5 text-xs`}
                    >
                        <LayoutGrid size={15} />
                        <span aria-live="polite" className="tabular-nums">
                            {index + 1}/{count}
                        </span>
                    </button>
                    {onExpand ? (
                        <button
                            type="button"
                            title={expandLabel || t("gallery.full")}
                            aria-label={expandLabel || t("gallery.full")}
                            onClick={onExpand}
                            className={`${OVERLAY_BTN} right-2.5 top-2.5`}
                        >
                            <Maximize2 size={16} />
                        </button>
                    ) : null}
                    {count > 1 ? (
                        <>
                            <button
                                type="button"
                                title={t("gallery.prev")}
                                aria-label={t("gallery.prev")}
                                disabled={!canPrev}
                                onClick={onPrev}
                                className={`${OVERLAY_BTN} left-2 top-1/2 -translate-y-1/2`}
                            >
                                <ChevronLeft size={18} />
                            </button>
                            <button
                                type="button"
                                title={t("gallery.next")}
                                aria-label={t("gallery.next")}
                                disabled={!canNext}
                                onClick={onNext}
                                className={`${OVERLAY_BTN} right-2 top-1/2 -translate-y-1/2`}
                            >
                                <ChevronRight size={18} />
                            </button>
                        </>
                    ) : null}
                </div>
            </div>
            {footer ? <div className="mt-1">{footer}</div> : null}
        </div>
    );
}
