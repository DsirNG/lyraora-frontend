import ArchiveButton from "./ArchiveButton";
import { useCallback, useState, useRef, useEffect } from "react";
import { useTranslation } from "react-i18next";
import {
    ChevronLeft,
    ChevronRight,
    Image as ImageIcon,
    LayoutGrid,
    Loader2,
    Maximize2,
    Layers,
    Minus,
    Plus,
} from "lucide-react";
import "./gallery.css";
import PresentationPreview from "./PresentationPreview";
import { sameImage } from "./conversationImages";
import { STACK_MAX_HEIGHT, fitBoundedImageBox } from "./imageBox";

export function Action({ label, children, onClick, disabled, className = "" }) {
    return (
        <button
            type="button"
            title={label}
            aria-label={label}
            disabled={disabled}
            onClick={onClick}
            className={`inline-flex shrink-0 items-center justify-center gap-1 rounded-full p-2 transition hover:bg-ink/10 disabled:opacity-30 ${className}`}
        >
            {children}
        </button>
    );
}
export function Thumbs({ images, current, select, checked, strip = false }) {
    const active = useRef(null);
    useEffect(() => {
        // Keep the selection visible without moving the surrounding chat.
        const button = active.current;
        if (!button) return;
        const box = button.parentElement;
        const rect = button.getBoundingClientRect();
        const bounds = box.getBoundingClientRect();
        if (strip)
            box.scrollLeft +=
                rect.left + rect.width / 2 - bounds.left - bounds.width / 2;
        else if (rect.top < bounds.top || rect.bottom > bounds.bottom)
            box.scrollTop += rect.top - bounds.top - 8;
    }, [current?.url, strip]);
    const { t } = useTranslation();
    return (
        <div
            className={
                strip
                    ? "flex shrink-0 gap-2 overflow-x-auto p-3"
                    : "grid min-h-0 auto-rows-max grid-cols-3 items-start content-start gap-2 overflow-y-auto overscroll-contain p-2"
            }
        >
            {images.map((item, i) => {
                const selected = checked
                    ? checked.has(item.url)
                    : sameImage(item, current);
                return (
                    <button
                        type="button"
                        key={item.url}
                        ref={selected ? active : null}
                        aria-current={checked ? undefined : selected}
                        aria-pressed={checked ? selected : undefined}
                        aria-label={t("gallery.page", { n: i + 1 })}
                        onClick={() => select(item)}
                        className={`relative aspect-square overflow-hidden rounded-xl bg-surface-muted ${strip ? "w-14 shrink-0" : "w-full"} ${selected ? "ring-2 ring-ink ring-offset-2 ring-offset-canvas" : ""}`}
                    >
                        <img
                            loading="lazy"
                            src={item.url}
                            alt=""
                            className="absolute inset-0 size-full object-cover"
                        />
                        {checked && (
                            <span
                                className={`absolute right-2 top-2 size-5 rounded-full border-2 border-white shadow ${selected ? "bg-blue-600 text-white" : "bg-black/30"}`}
                            >
                                {selected ? "✓" : ""}
                            </span>
                        )}
                        <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-xs text-white">
                            {i + 1}
                        </span>
                    </button>
                );
            })}
        </div>
    );
}
const overlay =
    "absolute top-1/2 -translate-y-1/2 bg-black/50 text-white backdrop-blur hover:bg-black/70";
export function Stage({
    images,
    index,
    select,
    large = false,
    zoomable = true,
    children,
    allowWheel,
    dismiss,
    onNaturalSize,
}) {
    const { t } = useTranslation();
    const [scale, setScale] = useState(1);
    const [loadedUrl, setLoadedUrl] = useState("");
    const [failedUrl, setFailedUrl] = useState("");
    const imgRef = useRef(null);
    const pinch = useRef(null);
    const drag = useRef(null);
    const wheel = useRef(0);
    const item = images[index];
    const previous = images[index - 1]?.url;
    const next = images[index + 1]?.url;
    const isLoaded = Boolean(item?.url && loadedUrl === item.url);
    const isFailed = Boolean(item?.url && failedUrl === item.url);
    useEffect(() => {
        const el = imgRef.current;
        if (el && item?.url && el.complete && el.naturalWidth > 0) {
            setLoadedUrl(item.url);
            onNaturalSize?.(item.url, {
                width: el.naturalWidth,
                height: el.naturalHeight,
            });
        }
    }, [item?.url, onNaturalSize]);
    useEffect(() => {
        if (!large) return;
        for (const src of [previous, next])
            if (src) {
                const preload = new Image();
                preload.src = src;
            }
    }, [large, previous, next]);
    function distance(touches) {
        return Math.hypot(
            touches[0].clientX - touches[1].clientX,
            touches[0].clientY - touches[1].clientY,
        );
    }
    function move(delta) {
        if (images[index + delta]) {
            setScale(1);
            select(images[index + delta]);
        }
    }
    function zoom(amount) {
        setScale((s) => Math.max(1, Math.min(5, s + amount)));
    }
    return (
        <>
            <div
                className={`relative min-h-0 overflow-hidden rounded-2xl ${large ? "flex-1 bg-surface-muted" : "size-full bg-surface-muted"}`}
                onWheel={(e) => {
                    if (
                        large &&
                        zoomable &&
                        Math.abs(e.deltaY) > Math.max(5, Math.abs(e.deltaX))
                    ) {
                        zoom(-Math.sign(e.deltaY) * 0.25);
                        return;
                    }
                    if (
                        scale === 1 &&
                        Math.abs(e.deltaX) > Math.max(15, Math.abs(e.deltaY))
                    ) {
                        const now = Date.now();
                        if (
                            allowWheel
                                ? allowWheel(now)
                                : now - wheel.current > 300
                        )
                            move(Math.sign(e.deltaX));
                        wheel.current = now;
                    }
                }}
            >
                <div
                    className={`${large ? "absolute inset-0" : "relative size-full"} select-none ${scale === 1 ? (large ? "touch-none overflow-hidden" : "touch-pan-y overflow-hidden") : "touch-none overflow-auto"}`}
                    onTouchStart={(e) => {
                        if (large && zoomable && e.touches.length === 2) {
                            drag.current = null;
                            pinch.current =
                                scale / Math.max(1, distance(e.touches));
                        }
                    }}
                    onTouchMove={(e) => {
                        if (pinch.current && e.touches.length === 2)
                            setScale(
                                Math.max(
                                    1,
                                    Math.min(
                                        5,
                                        distance(e.touches) * pinch.current,
                                    ),
                                ),
                            );
                    }}
                    onTouchEnd={() => (pinch.current = null)}
                    onDoubleClick={() =>
                        large && zoomable && setScale(scale === 1 ? 2 : 1)
                    }
                    onPointerDown={(e) => {
                        if (e.button !== 0 || e.isPrimary === false) return;
                        drag.current = {
                            x: e.clientX,
                            y: e.clientY,
                            left: e.currentTarget.scrollLeft,
                            top: e.currentTarget.scrollTop,
                        };
                        e.currentTarget.setPointerCapture?.(e.pointerId);
                    }}
                    onPointerMove={(e) => {
                        if (!drag.current) return;
                        const { x, y, left, top } = drag.current;
                        if (scale > 1) {
                            e.currentTarget.scrollLeft = left + x - e.clientX;
                            e.currentTarget.scrollTop = top + y - e.clientY;
                        } else
                            e.currentTarget.firstElementChild.style.translate = `${(e.clientX - x) * 0.35}px 0`;
                    }}
                    onPointerCancel={(e) => {
                        drag.current = null;
                        e.currentTarget.firstElementChild.style.translate = "";
                    }}
                    onPointerUp={(e) => {
                        if (drag.current === null) return;
                        e.currentTarget.firstElementChild.style.translate = "";
                        const dx = e.clientX - drag.current.x;
                        const dy = e.clientY - drag.current.y;
                        drag.current = null;
                        if (scale > 1) return;
                        if (Math.abs(dy) > Math.max(40, Math.abs(dx))) {
                            if (
                                dy > 90 &&
                                e.pointerType === "touch" &&
                                window.innerWidth < 1024
                            )
                                dismiss?.();
                            return;
                        }
                        if (Math.abs(dx) > 40) move(dx < 0 ? 1 : -1);
                        else if (!large) select(item, true);
                    }}
                >
                    <div
                        key={item.url ?? item.position}
                        style={
                            large
                                ? {
                                      width: `${100 * scale}%`,
                                      height: `${100 * scale}%`,
                                  }
                                : undefined
                        }
                        className={`pointer-events-none motion-safe:animate-[galleryEnter_220ms_ease-out] ${large ? "" : "relative flex size-full items-center justify-center"}`}
                    >
                        {children ??
                            (large ? (
                                <PresentationPreview
                                    src={item.url}
                                    alt={item.title || t("blog.preview")}
                                    className="size-full"
                                />
                            ) : (
                                <>
                                    {!isLoaded && !isFailed ? (
                                        <div
                                            role="status"
                                            aria-label={t("gallery.reading")}
                                            className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-surface-muted text-ink-faint animate-pulse"
                                        >
                                            <ImageIcon size={28} aria-hidden="true" />
                                            <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                                        </div>
                                    ) : null}
                                    <img
                                        ref={imgRef}
                                        src={item.url}
                                        alt={item.title || t("blog.preview")}
                                        onLoad={(e) => {
                                            setLoadedUrl(item.url);
                                            if (
                                                e.currentTarget.naturalWidth > 0 &&
                                                e.currentTarget.naturalHeight > 0
                                            ) {
                                                onNaturalSize?.(item.url, {
                                                    width: e.currentTarget.naturalWidth,
                                                    height: e.currentTarget.naturalHeight,
                                                });
                                            }
                                        }}
                                        onError={() => setFailedUrl(item.url)}
                                        className={`block size-full object-contain transition-opacity duration-200 ${isLoaded ? "opacity-100" : "opacity-0"}`}
                                    />
                                </>
                            ))}
                    </div>
                </div>
                {images.length > 1 && (
                    <>
                        <Action
                            className={`${overlay} left-2`}
                            label={t("gallery.prev")}
                            disabled={!index}
                            onClick={() => move(-1)}
                        >
                            <ChevronLeft size={18} />
                        </Action>
                        <Action
                            className={`${overlay} right-2`}
                            label={t("gallery.next")}
                            disabled={index === images.length - 1}
                            onClick={() => move(1)}
                        >
                            <ChevronRight size={18} />
                        </Action>
                    </>
                )}
                {large && zoomable && (
                    <div className="absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center rounded-full bg-canvas/90 text-xs shadow-sm">
                        <Action
                            label={t("gallery.out")}
                            disabled={scale === 1}
                            onClick={() => zoom(-0.5)}
                        >
                            <Minus size={16} />
                        </Action>
                        <button type="button" onClick={() => setScale(1)}>
                            {Math.round(scale * 100)}%
                        </button>
                        <Action
                            label={t("gallery.in")}
                            disabled={scale === 5}
                            onClick={() => zoom(0.5)}
                        >
                            <Plus size={16} />
                        </Action>
                    </div>
                )}
            </div>
        </>
    );
}
export function ImageStack({ group, preview }) {
    const { t } = useTranslation();
    const [grid, setGrid] = useState(false);
    const [local, setLocal] = useState(null);
    const [naturalSizes, setNaturalSizes] = useState({});
    const { images, failed, source } = group;
    const index = Math.max(
        0,
        images.findIndex((x) => sameImage(x, local)),
    );
    const current = images[index];
    const currentSize =
        (current?.url ? naturalSizes[current.url] : null) ||
        (current?.width && current?.height
            ? { width: current.width, height: current.height }
            : null);
    const stackBox = fitBoundedImageBox(
        currentSize?.width,
        currentSize?.height,
    );
    const handleNaturalSize = useCallback((url, size) => {
        if (!url || !size?.width || !size?.height) return;
        setNaturalSizes((prev) =>
            prev[url]?.width === size.width && prev[url]?.height === size.height
                ? prev
                : { ...prev, [url]: size },
        );
    }, []);
    const focused = preview.image?.overview
        ? null
        : images.find((x) => sameImage(x, preview.image));
    useEffect(() => {
        if (focused) setLocal(focused);
    }, [focused]);
    function select(item, open) {
        setLocal(item);
        if (open || preview.image) preview.openImage(item);
    }
    return (
        <div id={source} className="w-fit max-w-full rounded-2xl">
            {grid ? (
                <div className="flex max-h-[min(420px,50vh)] w-[min(86vw,520px)] flex-col rounded-2xl border border-border p-1">
                    <div className="flex shrink-0 items-center justify-between px-2 text-sm">
                        <Action
                            label={t("gallery.fold")}
                            onClick={() => setGrid(false)}
                        >
                            <Layers size={16} />
                            {images.length}
                        </Action>
                        <ArchiveButton images={images} />
                        <Action
                            label={t("blog.preview")}
                            onClick={() => select(current, true)}
                        >
                            <Maximize2 size={16} />
                        </Action>
                    </div>
                    <Thumbs
                        images={images}
                        current={current}
                        select={(item) => select(item, true)}
                    />
                </div>
            ) : (
                <div className="group relative my-3 w-fit max-w-full pb-3 pr-3">
                    {[2, 1].map(
                        (n) =>
                            images.length > n && (
                                <div
                                    key={n}
                                    aria-hidden="true"
                                    className={`pointer-events-none absolute inset-0 bottom-3 right-3 overflow-hidden rounded-2xl border border-border/80 bg-surface-muted shadow-sm transition-transform motion-reduce:transition-none ${
                                        n === 1
                                            ? "translate-x-1.5 translate-y-1.5 opacity-90 group-hover:translate-x-2 group-hover:translate-y-2"
                                            : "translate-x-3 translate-y-3 opacity-75 group-hover:translate-x-4 group-hover:translate-y-4"
                                    }`}
                                >
                                    <img
                                        alt=""
                                        src={
                                            images[(index + n) % images.length]
                                                .url
                                        }
                                        className="size-full object-cover opacity-80"
                                    />
                                </div>
                            ),
                    )}
                    <div
                        className="relative flex cursor-zoom-in overflow-hidden rounded-2xl border border-border/70 bg-surface-muted shadow-md transition-[width,height] duration-150"
                        style={{
                            width: `min(82vw, ${stackBox.width}px)`,
                            aspectRatio: stackBox.ratio,
                            maxHeight: `min(58dvh, ${STACK_MAX_HEIGHT}px)`,
                        }}
                    >
                        <Stage
                            images={images}
                            index={index}
                            select={select}
                            onNaturalSize={handleNaturalSize}
                        />
                        <Action
                            className="absolute left-3 top-3 whitespace-nowrap bg-black/60 px-3 text-xs text-white backdrop-blur hover:bg-black/80"
                            label={t("gallery.grid")}
                            onClick={() => setGrid(true)}
                        >
                            <LayoutGrid size={15} />
                            <span className="tabular-nums">
                                {index + 1} / {images.length}
                            </span>
                        </Action>
                        <Action
                            className="absolute right-3 top-3 bg-black/60 text-white backdrop-blur hover:bg-black/80"
                            label={t("blog.preview")}
                            onClick={() => select(current, true)}
                        >
                            <Maximize2 size={16} />
                        </Action>
                    </div>
                </div>
            )}
            {failed.map((n, i) => (
                <div key={i}>
                    {t("blog.agentChat.batchImageFailed", { index: n + 1 })}
                </div>
            ))}
        </div>
    );
}
