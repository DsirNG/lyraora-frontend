import { GallerySources } from "./gallerySources";
import { useContext } from "react";
import { mediaDownloadUrl } from "@shared/utils/mediaDownloadUrl";
import { createPortal } from "react-dom";
import { useAgentImagePreview } from "./AgentImagePreview";
import {
    useEffect,
    useRef,
    useState,
    useLayoutEffect,
    useCallback,
} from "react";
import { useTranslation } from "react-i18next";
import {
    ChevronLeft,
    ChevronRight,
    Download,
    Image as ImageIcon,
    Loader2,
    LayoutGrid,
    Maximize2,
    Minimize2,
    X,
} from "lucide-react";
import { getOriginalMedia } from "@api";
import { galleryOriginal } from "../services/galleryOriginal";
import ArchiveButton from "./ArchiveButton";
import { Action, Stage } from "./GalleryControls";
import { STACK_MAX_HEIGHT, fitBoundedImageBox } from "./imageBox";

const modes = ["stack", "carousel", "grid", "scroll", "compare"];
const overlay =
    "absolute z-10 bg-black/55 text-white backdrop-blur hover:bg-black/75";

function Photo({
    readPage,
    page,
    className,
    onOpen,
    behind = false,
    eager = false,
    onNaturalSize,
}) {
    const { t } = useTranslation();
    const ref = useRef(null);
    const [visible, setVisible] = useState(
        eager || typeof IntersectionObserver === "undefined",
    );
    const [src, setSrc] = useState("");
    const [attempt, setAttempt] = useState(0);
    const [failed, setFailed] = useState(false);
    const n = page.position;
    const source = useContext(GallerySources).find(
        (item) => page.assetId && String(item.assetId) === String(page.assetId),
    );
    const direct = !attempt && (source?.url || source?.publicUrl);

    const [dimensions, setDimensions] = useState(null);
    const [imgLoaded, setImgLoaded] = useState(false);
    const activeSrc = direct || src;
    useEffect(() => {
        setImgLoaded(false);
    }, [activeSrc]);
    useEffect(() => {
        if (eager || typeof IntersectionObserver === "undefined") return;
        const observer = new IntersectionObserver(
            ([entry]) => {
                setVisible(entry.isIntersecting);
                if (!entry.isIntersecting) setSrc("");
            },
            { rootMargin: behind ? "40px" : "480px" },
        );
        observer.observe(ref.current);
        return () => observer.disconnect();
    }, [behind, eager]);
    useEffect(() => {
        if (!visible || failed || direct) return;
        const controller = new AbortController();
        let url;
        readPage(page, controller.signal, attempt > 0)
            .then((blob) => {
                if (!controller.signal.aborted) {
                    url = URL.createObjectURL(blob);
                    setSrc(url);
                }
            })
            .catch(() => {
                if (controller.signal.aborted) return;
                if (attempt === 0) setAttempt(1);
                else setFailed(true);
            });
        return () => {
            controller.abort();
            if (url) URL.revokeObjectURL(url);
        };
    }, [
        visible,
        direct,
        readPage,
        page,
        attempt,
        failed,
    ]);
    return (
        <div
            ref={ref}
            className={className}
            aria-hidden={behind || undefined}
            data-page={n}
            style={
                dimensions &&
                !behind &&
                !visible &&
                !className.includes("gallery-frame")
                    ? { height: dimensions.height, width: dimensions.width }
                    : undefined
            }
        >
            {failed ? (
                !behind && (
                    <div
                        role="status"
                        className="flex min-h-40 flex-col items-center justify-center p-3 text-sm"
                    >
                        {t("gallery.unavailable", { n })}
                        <button
                            type="button"
                            className="underline"
                            onClick={() => {
                                setSrc("");
                                setAttempt(0);
                                setFailed(false);
                            }}
                        >
                            {t("gallery.retry")}
                        </button>
                    </div>
                )
            ) : !visible && dimensions ? null : activeSrc && visible ? (
                <>
                    {!behind && !imgLoaded ? (
                        <div className="gallery-loading absolute inset-0 grid place-items-center bg-surface-muted text-ink-faint animate-pulse">
                            <div className="flex flex-col items-center gap-1.5">
                                <ImageIcon size={24} aria-hidden="true" />
                                <Loader2
                                    size={16}
                                    aria-label={t("gallery.page", { n })}
                                    className="animate-spin"
                                />
                            </div>
                        </div>
                    ) : null}
                    <img
                        src={activeSrc}
                        draggable={false}
                        alt={behind ? "" : page.caption || t("gallery.page", { n })}
                        className={
                            behind
                                ? "size-full object-cover"
                                : `block h-auto max-h-full w-auto max-w-full object-contain transition-opacity duration-200 ${imgLoaded ? "opacity-100" : "opacity-0"}`
                        }
                        style={{ maxHeight: "inherit" }}
                        onLoad={(event) => {
                            setImgLoaded(true);
                            const {
                                naturalWidth,
                                naturalHeight,
                            } = event.currentTarget;
                            if (naturalWidth > 0 && naturalHeight > 0) {
                                onNaturalSize?.(page.position, {
                                    width: naturalWidth,
                                    height: naturalHeight,
                                });
                            }
                            const { width, height } =
                                event.currentTarget.getBoundingClientRect();
                            if (width && height) setDimensions({ width, height });
                        }}
                        onError={() => {
                            setImgLoaded(false);
                            setSrc("");
                            if (!attempt) setAttempt(1);
                            else setFailed(true);
                        }}
                        onClick={onOpen}
                    />
                </>
            ) : (
                <div className="gallery-loading grid place-items-center bg-surface-muted text-ink-muted">
                    {!behind && (
                        <Loader2
                            aria-label={t("gallery.page", { n })}
                            className="animate-spin"
                        />
                    )}
                </div>
            )}
        </div>
    );
}

export default function NativeGallery({ gallery, originalButton }) {
    const { t } = useTranslation();
    const key = `gallery:${gallery.conversationId}:${gallery.id}`;
    const pages = gallery.items;
    const [mode, setMode] = useState(
        modes.includes(gallery.layout) ? gallery.layout : "stack",
    );
    const [index, setIndex] = useState(() => {
        try {
            const saved = Number(localStorage.getItem(key));
            return pages[saved] ? saved : 0;
        } catch {
            return 0;
        }
    });
    const preview = useAgentImagePreview();
    const [target, setTarget] = useState(null);
    const expanded = preview?.image?.galleryKey === key && !!target;
    const close = () => preview?.openImage(null);
    const [downloadFailed, setDownloadFailed] = useState(false);
    const [naturalSizes, setNaturalSizes] = useState({});
    const handleNaturalSize = useCallback((position, size) => {
        if (!size?.width || !size?.height) return;
        setNaturalSizes((prev) =>
            prev[position]?.width === size.width &&
            prev[position]?.height === size.height
                ? prev
                : { ...prev, [position]: size },
        );
    }, []);
    const dialog = useRef(null);
    const list = useRef(null);
    const strip = useRef(null);
    const [immersive, setImmersive] = useState(false);
    const [nativeFull, setNativeFull] = useState(false);
    const fullScreen = immersive || nativeFull;
    useEffect(() => {
        const sync = () =>
            setNativeFull(!!target && document.fullscreenElement === target);
        document.addEventListener("fullscreenchange", sync);
        if (!expanded) {
            setImmersive(false);
            setNativeFull(false);
        }
        return () => document.removeEventListener("fullscreenchange", sync);
    }, [expanded, target]);
    async function toggleFull() {
        if (document.fullscreenElement === target && target)
            return document.exitFullscreen();
        if (immersive) return setImmersive(false);
        try {
            if (target?.requestFullscreen) {
                await target.requestFullscreen();
                return;
            }
        } catch {
            /* embedded browsers */
        }
        setImmersive(true);
    }
    useLayoutEffect(() => {
        if (!expanded) return;
        if (document.activeElement===document.body) dialog.current?.focus({preventScroll:true});
        const bar = strip.current,
            selected = bar?.children[index];
        if (selected)
            bar.scrollLeft =
                selected.offsetLeft -
                (bar.clientWidth - selected.offsetWidth) / 2;
    }, [index, expanded, fullScreen]);
    const readingPosition = useRef(index);
    useLayoutEffect(() => {
        if (expanded) dialog.current?.focus({ preventScroll: true });
        else if (list.current) {
            const cell = list.current.children[readingPosition.current];
            if (cell) list.current.scrollTop = cell.offsetTop;
        }
    }, [expanded, mode]);
    const start = useRef(null);
    const missing = pages
        .filter((page) => page.missing)
        .map((page) => page.position);
    const select = (i) => {
        if (!pages[i]) return;
        readingPosition.current = i;
        setIndex(i);
        try {
            localStorage.setItem(key, String(i));
        } catch {
            /* private browsing */
        }
    };
    const releaseGallery = preview?.releaseGallery;
    useEffect(() => () => releaseGallery?.(key), [key, releaseGallery]);
    const open = (i) => {
        select(i);
        preview?.openImage({
            galleryKey: key,
            title: gallery.title,
            mount: setTarget,
        });
    };
    // Scope the small original cache to this mounted gallery, never across logins.
    const pending = useRef(new Map());
    const [saving, setSaving] = useState(false);
    const originals = useRef(new Map());
    const { id, conversationId } = gallery;
    const readPage = useCallback(
        async (page, signal, refresh = false) => {
            const slot = `${conversationId}:${id}:${page.position}:${page.assetId}:${page.attachmentId}`;
            const cache = originals.current;
            signal?.throwIfAborted();
            if (!refresh && cache.has(slot)) {
                const hit = cache.get(slot);
                cache.delete(slot);
                cache.set(slot, hit);
                return hit;
            }
            cache.delete(slot);
            let job = pending.current.get(slot);
            if (!job) {
                const controller = new AbortController();
                job = {
                    controller,
                    readers: 0,
                    promise: page.readBlob
                        ? page.readBlob(controller.signal)
                        : galleryOriginal(
                              { id, conversationId },
                              page.position,
                              controller.signal,
                          ),
                };
                pending.current.set(slot, job);
            }
            job.readers++;
            const release = () => {
                if (--job.readers === 0 && pending.current.get(slot) === job) {
                    pending.current.delete(slot);
                    job.controller.abort();
                }
            };
            signal?.addEventListener("abort", release, { once: true });
            let blob;
            try {
                blob = await job.promise;
            } finally {
                signal?.removeEventListener("abort", release);
                if (!signal?.aborted) release();
            }
            signal?.throwIfAborted();
            cache.set(slot, blob);
            while (
                cache.size > 24 ||
                [...cache.values()].reduce((n, b) => n + b.size, 0) >
                    64 * 1024 * 1024
            )
                cache.delete(cache.keys().next().value);
            return blob;
        },
        [id, conversationId],
    );
    const sources = useContext(GallerySources);
    const files = pages.map((page) => ({
        title: page.caption || gallery.title,
        readOriginal: async (signal) => {
            const source = sources.find(
                (item) =>
                    page.assetId &&
                    String(item.assetId) === String(page.assetId),
            );
            const url = mediaDownloadUrl(source?.publicUrl || source?.url);
            if (url?.startsWith(window.location.origin + "/media-original/")) {
                try {
                    const blob = await getOriginalMedia(url, signal);
                    if (blob?.size) return blob;
                } catch {
                    signal?.throwIfAborted();
                }
            }
            return readPage(page, signal);
        },
    }));
    async function download() {
        if (saving) return;
        setSaving(true);
        setDownloadFailed(false);
        try {
            const blob = await files[index].readOriginal(
                AbortSignal.timeout(45000),
            );
            const link = document.createElement("a");
            link.href = URL.createObjectURL(blob);
            link.download = pages[index].readBlob
                ? pages[index].caption.split("/").pop()
                : `${String(index + 1).padStart(2, "0")}.${blob.type.split("/")[1]}`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(link.href), 60000);
        } catch {
            setDownloadFailed(true);
        } finally {
            setSaving(false);
        }
    }
    function reader(full) {
        const pair = !full && mode === "compare";
        const step = pair ? 2 : 1;
        const i = pair ? index - (index % 2) : index;
        const currentPage = pages[i];
        const currentSize = currentPage
            ? naturalSizes[currentPage.position] ||
              (currentPage.width && currentPage.height
                  ? { width: currentPage.width, height: currentPage.height }
                  : null)
            : null;
        const stackBox = fitBoundedImageBox(
            currentSize?.width,
            currentSize?.height,
        );
        return (
            <div
                tabIndex={0}
                className={`relative isolate touch-pan-y touch-pinch-zoom ${
                    full
                        ? "size-full"
                        : mode === "stack"
                          ? "group my-3 w-fit max-w-full pb-3 pr-3"
                          : "my-3 w-fit max-w-[min(92%,420px)]"
                }`}
                onKeyDown={(e) => {
                    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                        e.preventDefault();
                        select(i + (e.key === "ArrowLeft" ? -step : step));
                    }
                }}
                onTouchStart={(e) => {
                    start.current =
                        e.touches.length === 1 ? e.touches[0] : null;
                }}
                onTouchEnd={(e) => {
                    const a = start.current,
                        b = e.changedTouches[0];
                    start.current = null;
                    if (!a || !b) return;
                    const d = b.clientX - a.clientX;
                    if (
                        Math.abs(d) >
                        Math.max(45, Math.abs(b.clientY - a.clientY) * 1.5)
                    )
                        select(i + (d < 0 ? step : -step));
                }}
            >
                {!full &&
                    mode === "stack" &&
                    [2, 1].map(
                        (n) =>
                            n < pages.length && (
                                <Photo
                                    behind
                                    key={pages[(i + n) % pages.length].position}
                                    readPage={readPage}
                                    page={pages[(i + n) % pages.length]}
                                    className={`pointer-events-none absolute inset-0 bottom-3 right-3 -z-10 overflow-hidden rounded-2xl border border-border/80 bg-surface-muted shadow-sm transition-transform motion-reduce:transition-none ${
                                        n === 1
                                            ? "translate-x-1.5 translate-y-1.5 opacity-90 group-hover:translate-x-2 group-hover:translate-y-2"
                                            : "translate-x-3 translate-y-3 opacity-75 group-hover:translate-x-4 group-hover:translate-y-4"
                                    }`}
                                />
                            ),
                    )}
                <div
                    className={
                        pair
                            ? "grid grid-cols-2 items-center gap-1"
                            : full
                              ? "size-full"
                              : mode === "stack"
                                ? "relative transition-[width,height] duration-150"
                                : "w-fit max-w-full"
                    }
                    style={
                        !full && mode === "stack"
                            ? {
                                  width: `min(82vw, ${stackBox.width}px)`,
                                  aspectRatio: stackBox.ratio,
                                  maxHeight: `min(58dvh, ${STACK_MAX_HEIGHT}px)`,
                              }
                            : undefined
                    }
                >
                    {pages.slice(i, i + step).map((page) => (
                        <Photo
                            key={page.position}
                            readPage={readPage}
                            page={page}
                            onNaturalSize={
                                !full && mode === "stack"
                                    ? handleNaturalSize
                                    : undefined
                            }
                            onOpen={
                                full ? undefined : () => open(page.position - 1)
                            }
                            className={`gallery-frame relative flex max-w-full items-center justify-center overflow-hidden bg-surface-muted motion-safe:animate-[galleryEnter_220ms_ease-out] ${
                                full
                                    ? "gallery-expanded size-full"
                                    : mode === "stack"
                                      ? "size-full cursor-zoom-in rounded-2xl border border-border/70 shadow-md"
                                      : "max-h-[min(56dvh,420px)] max-w-[min(86vw,420px)] cursor-zoom-in rounded-2xl border border-border/70 shadow"
                            }`}
                        />
                    ))}
                </div>
                <Action
                    label={t("gallery.grid")}
                    className={`${overlay} left-2 top-2 whitespace-nowrap text-xs`}
                    onClick={() => {
                        if (full) close();
                        setMode("grid");
                    }}
                >
                    <LayoutGrid size={16} />
                    <span aria-live="polite" className="tabular-nums">
                        {i + 1}
                        {pair && pages[i + 1] ? `–${i + 2}` : ""}/{pages.length}
                    </span>
                </Action>
                {!full && preview && (
                    <Action
                        label={t("gallery.full")}
                        className={`${overlay} right-2 top-2`}
                        onClick={() => open(i)}
                    >
                        <Maximize2 size={17} />
                    </Action>
                )}
                {[
                    [-1, ChevronLeft, "prev"],
                    [1, ChevronRight, "next"],
                ].map(([d, Icon, label]) => (
                    <Action
                        key={label}
                        label={t(`gallery.${label}`)}
                        disabled={!pages[i + d * step]}
                        className={`${overlay} top-1/2 -translate-y-1/2 ${d < 0 ? "left-1" : "right-1"}`}
                        onClick={() => select(i + d * step)}
                    >
                        <Icon size={18} />
                    </Action>
                ))}
            </div>
        );
    }
    return (
        <section className="my-3 w-fit max-w-full" aria-label={gallery.title}>
            {typeof gallery.wechatCaption === "string" ? (
                <p className="mb-2 text-xs font-medium text-ink-secondary">
                    {t("gallery.wechatPreview", { count: pages.length })}
                </p>
            ) : <h3 className="font-semibold">{gallery.title}</h3>}
            {gallery.subtitle && (
                <p className="text-sm text-ink-secondary">{gallery.subtitle}</p>
            )}
            {missing.length > 0 && (
                <p role="status" className="text-sm text-danger">
                    {t("gallery.missing", { pages: missing.join(", ") })}
                </p>
            )}
            {mode === "grid" || mode === "scroll" ? (
                <div
                    ref={list}
                    onScroll={(e) => {
                        if (mode !== "scroll") return;
                        const box = e.currentTarget;
                        const active = Array.from(box.children).find(
                            (cell) =>
                                cell.offsetTop + cell.offsetHeight >
                                box.scrollTop + box.clientHeight * 0.35,
                        );
                        if (active && Number(active.dataset.page) !== index + 1)
                            select(Number(active.dataset.page) - 1);
                    }}
                    className={
                        mode === "grid"
                            ? "relative grid max-h-[65dvh] grid-cols-3 items-start gap-1 overflow-y-auto"
                            : "relative max-h-[75dvh] max-w-xl overflow-y-auto"
                    }
                >
                    {pages.map((page) => (
                        <Photo
                            key={page.position}
                            readPage={readPage}
                            page={page}
                            className="relative cursor-zoom-in overflow-hidden"
                            onOpen={() => open(page.position - 1)}
                        />
                    ))}
                </div>
            ) : (
                reader(false)
            )}
            {typeof gallery.wechatCaption === "string" && (
                <div className="my-3 max-w-md break-words">
                    <h3 className="font-semibold">{gallery.title}</h3>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">{gallery.wechatCaption}</p>
                </div>
            )}
            <div className="flex flex-wrap items-center gap-1 text-sm">
                <select
                    className="rounded-lg bg-surface-muted p-1.5"
                    aria-label={t("gallery.layout")}
                    value={mode}
                    onChange={(e) => setMode(e.target.value)}
                >
                    {modes.map((m) => (
                        <option key={m} value={m}>
                            {t(`gallery.${m === "grid" ? "tiles" : m}`)}
                        </option>
                    ))}
                </select>
                <Action
                    label={t("gallery.download")}
                    disabled={saving}
                    onClick={download}
                >
                    {saving ? (
                        <>
                            <Loader2 size={17} className="animate-spin" />
                            {t("gallery.reading")}
                        </>
                    ) : (
                        <Download size={17} />
                    )}
                </Action>
                {originalButton ??
                    (!missing.length && <ArchiveButton images={files} />)}
            </div>
            {downloadFailed && <p role="alert">{t("gallery.failed")}</p>}
            {expanded &&
                createPortal(
                    <div
                        ref={dialog}
                        tabIndex={-1}
                        className={`flex min-h-0 flex-1 flex-col bg-canvas outline-none ${immersive ? "fixed inset-0 z-[100]" : ""}`}
                        onKeyDown={(e) => {
                            if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
                                e.preventDefault();
                                select(
                                    index + (e.key === "ArrowLeft" ? -1 : 1),
                                );
                            }
                            if (e.key === "Escape") {
                                e.stopPropagation();
                                if (fullScreen) void toggleFull();
                                else close();
                            }
                        }}
                    >
                        <header className="flex shrink-0 items-center gap-2 border-b border-border px-3 py-2">
                            <span className="min-w-0 flex-1 truncate">
                                {gallery.title}
                            </span>
                            <Action
                                label={t("gallery.download")}
                                disabled={saving}
                                onClick={download}
                            >
                                {saving ? (
                                    <>
                                        <Loader2
                                            size={17}
                                            className="animate-spin"
                                        />
                                        {t("gallery.reading")}
                                    </>
                                ) : (
                                    <Download size={17} />
                                )}
                            </Action>
                            {originalButton ??
                                (!missing.length && (
                                    <ArchiveButton images={files} />
                                ))}
                            <Action
                                label={t(
                                    fullScreen
                                        ? "gallery.exitFull"
                                        : "gallery.full",
                                )}
                                onClick={toggleFull}
                            >
                                {fullScreen ? (
                                    <Minimize2 size={17} />
                                ) : (
                                    <Maximize2 size={17} />
                                )}
                            </Action>
                            <Action
                                label={t("presentation.close")}
                                onClick={close}
                            >
                                <X size={17} />
                            </Action>
                        </header>
                        {downloadFailed && (
                            <p role="alert">{t("gallery.failed")}</p>
                        )}
                        <Stage
                            key={index}
                            large
                            images={pages}
                            index={index}
                            select={(page) => select(page.position - 1)}
                            dismiss={close}
                        >
                            <Photo
                                eager
                                readPage={readPage}
                                page={pages[index]}
                                className="gallery-frame gallery-expanded size-full [&_button]:pointer-events-auto"
                            />
                        </Stage>
                        <div className="flex shrink-0 items-center gap-2 px-2">
                            <span className="shrink-0 text-xs tabular-nums">
                                {index + 1} / {pages.length}
                            </span>
                            <div
                                ref={strip}
                                className="relative flex min-w-0 flex-1 gap-1.5 overflow-x-auto p-1.5"
                            >
                                {pages.map((page, i) => (
                                    <button
                                        key={page.position}
                                        type="button"
                                        aria-current={
                                            i === index ? "page" : undefined
                                        }
                                        aria-label={`${i + 1} / ${pages.length}`}
                                        onClick={() => select(i)}
                                        className={`relative h-14 w-11 shrink-0 overflow-hidden rounded-md ${i === index ? "ring-2 ring-ink ring-offset-1 ring-offset-canvas" : "opacity-75 hover:opacity-100"}`}
                                    >
                                        {Math.abs(index - i) <= 5 ||
                                        typeof IntersectionObserver !==
                                            "undefined" ? (
                                            <Photo
                                                behind
                                                page={page}
                                                readPage={readPage}
                                                className="size-full"
                                            />
                                        ) : null}
                                        <span className="absolute bottom-0 right-0 rounded-tl bg-black/60 px-1 text-[10px] text-white">
                                            {i + 1}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>,
                    target,
                )}
        </section>
    );
}
