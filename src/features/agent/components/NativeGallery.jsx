import { GallerySources } from "./gallerySources";
import { safeImage } from "./conversationImages";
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
import { Download, Loader2, Maximize2, Minimize2, X } from "lucide-react";
import { getOriginalMedia } from "@api";
import { galleryOriginal } from "../services/galleryOriginal";
import ArchiveButton from "./ArchiveButton";
import { Action, Stage } from "./GalleryControls";
import UnifiedImageDeck, { ImageLoadingPlaceholder } from "./UnifiedImageDeck";

function findDirectPageSource(sources, page) {
    if (!page) return null;
    const matched = sources.find(
        (item) =>
            (page.assetId != null &&
                item.assetId != null &&
                String(item.assetId) === String(page.assetId)) ||
            (page.attachmentId != null &&
                item.attachmentId != null &&
                String(item.attachmentId) === String(page.attachmentId)),
    );
    if (matched) return matched;
    if (safeImage(page.url)) {
        return {
            url: page.url,
            publicUrl: safeImage(page.publicUrl) ? page.publicUrl : undefined,
        };
    }
    return null;
}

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
    const source = findDirectPageSource(useContext(GallerySources), page);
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
    }, [visible, direct, readPage, page, attempt, failed]);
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
                        <ImageLoadingPlaceholder
                            label={t("gallery.page", { n })}
                        />
                    ) : null}
                    <img
                        src={activeSrc}
                        draggable={false}
                        alt={
                            behind
                                ? ""
                                : page.caption || t("gallery.page", { n })
                        }
                        className={
                            behind
                                ? "size-full object-cover"
                                : `block h-auto max-h-full w-auto max-w-full object-contain transition-opacity duration-200 ${imgLoaded ? "opacity-100" : "opacity-0"}`
                        }
                        style={{ maxHeight: "inherit" }}
                        onLoad={(event) => {
                            setImgLoaded(true);
                            const { naturalWidth, naturalHeight } =
                                event.currentTarget;
                            if (naturalWidth > 0 && naturalHeight > 0) {
                                onNaturalSize?.(page.position, {
                                    width: naturalWidth,
                                    height: naturalHeight,
                                });
                            }
                            const { width, height } =
                                event.currentTarget.getBoundingClientRect();
                            if (width && height)
                                setDimensions({ width, height });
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
            ) : !behind ? (
                <ImageLoadingPlaceholder label={t("gallery.page", { n })} />
            ) : (
                <div className="gallery-loading size-full bg-surface-muted" />
            )}
        </div>
    );
}

export default function NativeGallery({ gallery, originalButton }) {
    const { t } = useTranslation();
    const key = `gallery:${gallery.conversationId}:${gallery.id}`;
    const pages = gallery.items;
    const [grid, setGrid] = useState(gallery.layout === "grid");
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
        if (document.activeElement === document.body)
            dialog.current?.focus({ preventScroll: true });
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
    }, [expanded, grid]);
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
    useEffect(() => {
        if (grid) return;
        for (const neighbor of [pages[index + 1], pages[index - 1]]) {
            const directSource = findDirectPageSource(sources, neighbor);
            const preloadUrl = directSource?.url || directSource?.publicUrl;
            if (preloadUrl) {
                const img = new Image();
                img.src = preloadUrl;
            }
        }
    }, [grid, index, pages, sources]);
    const files = pages.map((page) => ({
        title: page.caption || gallery.title,
        readOriginal: async (signal) => {
            const source = findDirectPageSource(sources, page);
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
    const currentPage = pages[index];
    const currentSize = currentPage
        ? naturalSizes[currentPage.position] ||
          (currentPage.width && currentPage.height
              ? { width: currentPage.width, height: currentPage.height }
              : null)
        : null;
    const behindCards = [2, 1]
        .filter((n) => n < pages.length)
        .map((n) => {
            const behindPage = pages[(index + n) % pages.length];
            const directSource = findDirectPageSource(sources, behindPage);
            const directUrl = directSource?.url || directSource?.publicUrl;
            return {
                key: behindPage.position,
                content: directUrl ? (
                    <img
                        alt=""
                        src={directUrl}
                        className="size-full object-cover opacity-80"
                    />
                ) : (
                    <div className="size-full bg-surface-muted" />
                ),
            };
        });
    const footerActions = (
        <div className="flex flex-wrap items-center gap-1 text-sm">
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
    );
    return (
        <section className="my-3 w-fit max-w-full" aria-label={gallery.title}>
            {typeof gallery.wechatCaption === "string" ? (
                <p className="mb-2 text-xs font-medium text-ink-secondary">
                    {t("gallery.wechatPreview", { count: pages.length })}
                </p>
            ) : (
                <h3 className="font-semibold">{gallery.title}</h3>
            )}
            {gallery.subtitle && (
                <p className="text-sm text-ink-secondary">{gallery.subtitle}</p>
            )}
            {missing.length > 0 && (
                <p role="status" className="text-sm text-danger">
                    {t("gallery.missing", { pages: missing.join(", ") })}
                </p>
            )}
            <UnifiedImageDeck
                count={pages.length}
                index={index}
                grid={grid}
                onToggleGrid={setGrid}
                canPrev={index > 0}
                canNext={index < pages.length - 1}
                onPrev={() => select(index - 1)}
                onNext={() => select(index + 1)}
                onExpand={preview ? () => open(index) : undefined}
                expandLabel={t("gallery.full")}
                naturalSize={currentSize}
                behindCards={behindCards}
                frontCard={
                    currentPage ? (
                        <Photo
                            key={currentPage.position}
                            eager
                            readPage={readPage}
                            page={currentPage}
                            onNaturalSize={handleNaturalSize}
                            onOpen={() => open(currentPage.position - 1)}
                            className="gallery-frame relative flex size-full cursor-zoom-in items-center justify-center overflow-hidden bg-surface-muted motion-safe:animate-[galleryEnter_220ms_ease-out]"
                        />
                    ) : null
                }
                gridHeaderActions={
                    originalButton ??
                    (!missing.length ? <ArchiveButton images={files} /> : null)
                }
                gridContent={
                    <div
                        ref={list}
                        className="relative grid min-h-0 flex-1 auto-rows-max grid-cols-3 items-start content-start gap-1.5 overflow-y-auto overscroll-contain p-1"
                    >
                        {pages.map((page) => (
                            <Photo
                                key={page.position}
                                readPage={readPage}
                                page={page}
                                className="relative aspect-square cursor-zoom-in overflow-hidden rounded-xl bg-surface-muted"
                                onOpen={() => open(page.position - 1)}
                            />
                        ))}
                    </div>
                }
                footer={footerActions}
            />
            {typeof gallery.wechatCaption === "string" && (
                <div className="my-3 max-w-md break-words">
                    <h3 className="font-semibold">{gallery.title}</h3>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">
                        {gallery.wechatCaption}
                    </p>
                </div>
            )}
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
