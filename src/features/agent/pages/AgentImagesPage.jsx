import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ExternalLink, Image as ImageIcon, Loader2, Maximize2, RefreshCw } from "lucide-react";
import { get } from "@api";
import Button from "@shared/ui/primitives/Button";
import Modal from "@shared/ui/overlays/Modal";

const PAGE_SIZE = 24;
let agentImagesCache = null;

const getInitialImagesCache = () =>
    import.meta.env.MODE === "test" ? null : agentImagesCache;

const AgentImagesPage = () => {
    const { t } = useTranslation();
    const initialCache = getInitialImagesCache();
    const [images, setImages] = useState(() => initialCache?.records || []);
    const [loading, setLoading] = useState(() => !initialCache);
    const [refreshing, setRefreshing] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [hasMore, setHasMore] = useState(() => Boolean(initialCache?.hasMore));
    const [loadError, setLoadError] = useState(null);
    const [reloadToken, setReloadToken] = useState(0);
    const [previewImage, setPreviewImage] = useState(null);
    const scrollRootRef = useRef(null);
    const sentinelRef = useRef(null);
    const requestRef = useRef(0);
    const nextPageRef = useRef(1);
    const loadingMoreRef = useRef(false);

    useEffect(() => {
        const requestId = ++requestRef.current;
        const controller = new AbortController();
        nextPageRef.current = 1;
        if (!getInitialImagesCache()) setLoading(true);
        setRefreshing(true);
        setLoadError(null);

        get(
            "/api/blog/media/images/agent",
            { page: 1, size: PAGE_SIZE },
            { _silent: true, signal: controller.signal },
        )
            .then((data) => {
                if (requestId !== requestRef.current) return;
                const records = Array.isArray(data?.records) ? data.records : [];
                const nextHasMore = Boolean(data?.hasMore);
                setImages(records);
                setHasMore(nextHasMore);
                if (import.meta.env.MODE !== "test") {
                    agentImagesCache = { records, hasMore: nextHasMore };
                }
            })
            .catch((error) => {
                if (
                    requestId !== requestRef.current ||
                    error?.code === "ERR_CANCELED"
                ) {
                    return;
                }
                setLoadError(error.message || t("blog.agentImages.loadFailed"));
            })
            .finally(() => {
                if (requestId === requestRef.current) {
                    setLoading(false);
                    setRefreshing(false);
                }
            });

        return () => controller.abort();
    }, [t, reloadToken]);

    const handleLoadMore = useCallback(async () => {
        if (loadingMoreRef.current || !hasMore) return;
        loadingMoreRef.current = true;
        setLoadingMore(true);
        setLoadError(null);
        const requestId = ++requestRef.current;
        const page = nextPageRef.current + 1;

        try {
            const data = await get(
                "/api/blog/media/images/agent",
                { page, size: PAGE_SIZE },
                { _silent: true },
            );
            if (requestId !== requestRef.current) return;
            const records = Array.isArray(data?.records) ? data.records : [];
            setImages((current) => [...current, ...records]);
            nextPageRef.current = page;
            setHasMore(Boolean(data?.hasMore));
        } catch (error) {
            if (
                requestId === requestRef.current &&
                error?.code !== "ERR_CANCELED"
            ) {
                setLoadError(error.message || t("blog.agentImages.loadFailed"));
            }
        } finally {
            loadingMoreRef.current = false;
            if (requestId === requestRef.current) setLoadingMore(false);
        }
    }, [hasMore, t]);

    useEffect(() => {
        const root = scrollRootRef.current;
        const sentinel = sentinelRef.current;
        if (
            !root ||
            !sentinel ||
            !hasMore ||
            loading ||
            loadingMore ||
            loadError ||
            typeof IntersectionObserver === "undefined"
        ) {
            return undefined;
        }

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((entry) => entry.isIntersecting)) {
                    handleLoadMore();
                }
            },
            { root, rootMargin: "240px 0px" },
        );
        observer.observe(sentinel);
        return () => observer.disconnect();
    }, [handleLoadMore, hasMore, loadError, loading, loadingMore]);

    const handleReload = () => setReloadToken((value) => value + 1);

    return (
        <div
            ref={scrollRootRef}
            className="h-full w-full overflow-y-auto bg-canvas"
            aria-label={t("blog.agentImages.mine", "我的图片")}
        >
            <div className="mx-auto w-full max-w-7xl px-4 pb-8 pt-2 sm:px-8 2xl:max-w-[1440px] 2xl:px-10 3xl:max-w-[1800px] 3xl:px-12">
                {/* Spatial Gallery Header */}
                <div className="flex flex-wrap items-end justify-between gap-4 pb-5">
                    <div className="min-w-0">
                        <div className="flex items-center gap-2.5">
                            <div className="text-display font-semibold tracking-tight text-ink">
                                {t("workspace.menu.images")}
                            </div>
                            {!loading && images.length > 0 ? (
                                <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-micro font-medium tabular-nums text-ink-muted">
                                    {images.length}
                                    {hasMore ? "+" : ""}
                                </span>
                            ) : null}
                        </div>
                        <div className="mt-1 text-caption text-ink-muted">
                            {t("blog.agentImages.emptyHint")}
                        </div>
                    </div>
                    <Button
                        variant="ghost"
                        size="sm"
                        icon={RefreshCw}
                        loading={loading || refreshing}
                        onClick={handleReload}
                        aria-label={t("common.refresh", "刷新")}
                        className="rounded-full"
                    />
                </div>

                {loading ? (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 2xl:grid-cols-6 3xl:grid-cols-7">
                        {Array.from({ length: 10 }).map((_, index) => (
                            <div
                                key={index}
                                className="aspect-square w-full animate-pulse rounded-card bg-surface-muted"
                            />
                        ))}
                    </div>
                ) : images.length === 0 && loadError ? (
                    <div className="flex flex-col items-center justify-center gap-3 rounded-panel border border-dashed border-border bg-surface/40 py-16 text-center">
                        <div className="text-body text-danger-fg">
                            {loadError}
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={handleReload}
                            className="rounded-full"
                        >
                            {t("blog.agentImages.retry", "重新加载")}
                        </Button>
                    </div>
                ) : images.length === 0 ? (
                    <div className="flex min-h-64 flex-col items-center justify-center rounded-panel border border-dashed border-border-strong bg-surface/40 px-6 py-16 text-center">
                        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-surface-muted text-ink-secondary">
                            <ImageIcon className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <div className="mt-4 text-body font-semibold text-ink">
                            {t("blog.agentImages.emptyTitle")}
                        </div>
                        <div className="mt-1.5 max-w-sm text-caption text-ink-muted">
                            {t("blog.agentImages.emptyHint")}
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 2xl:grid-cols-6 3xl:grid-cols-7">
                        {images.map((item) => (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => setPreviewImage(item)}
                                className="group relative aspect-square w-full overflow-hidden rounded-card border border-border bg-surface-elevated text-left shadow-subtle transition-colors duration-150 hover:border-border-strong focus-visible:outline-none"
                            >
                                <img
                                    src={item.url}
                                    alt={item.title || ""}
                                    loading="lazy"
                                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                                />
                                <span className="pointer-events-none absolute right-2.5 top-2.5 grid h-7 w-7 place-items-center rounded-full bg-black/50 text-white opacity-0 backdrop-blur-sm transition-opacity duration-150 group-hover:opacity-100">
                                    <Maximize2 className="h-3.5 w-3.5" />
                                </span>
                                {item.title ? (
                                    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent p-2.5 pt-8 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                                        <div className="line-clamp-1 text-caption font-medium text-white">
                                            {item.title}
                                        </div>
                                    </div>
                                ) : null}
                            </button>
                        ))}
                    </div>
                )}

                <div
                    ref={sentinelRef}
                    className="flex min-h-12 items-center justify-center"
                    aria-live="polite"
                >
                    {loadError && images.length > 0 ? (
                        <div className="flex items-center gap-3 text-caption text-danger-fg">
                            <span role="status">{loadError}</span>
                            <button
                                type="button"
                                onClick={handleLoadMore}
                                className="font-semibold text-ink underline underline-offset-2"
                            >
                                {t("blog.agentImages.retry", "重试加载")}
                            </button>
                        </div>
                    ) : loadingMore ? (
                        <Loader2
                            className="h-5 w-5 animate-spin text-ink-muted"
                            aria-label={t("blog.agentImages.loadingMore")}
                        />
                    ) : null}
                </div>
            </div>

            <Modal
                isOpen={Boolean(previewImage)}
                onClose={() => setPreviewImage(null)}
                title={
                    previewImage?.title ||
                    t("workspace.menu.images")
                }
                width="max-w-4xl"
                height={640}
                bodyScrollable={false}
                footer={
                    <>
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setPreviewImage(null)}
                        >
                            {t("common.close")}
                        </Button>
                        {previewImage?.url ? (
                            <a
                                href={previewImage.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex h-8 items-center gap-1.5 rounded-control bg-ink px-3.5 text-caption font-medium text-canvas transition-colors hover:bg-ink-secondary"
                            >
                                <ExternalLink className="h-3.5 w-3.5" />
                                {t("workspace.agent.openFile")}
                            </a>
                        ) : null}
                    </>
                }
            >
                {previewImage ? (
                    <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-card bg-surface/60 p-3">
                        <img
                            src={previewImage.url}
                            alt={previewImage.title || ""}
                            className="max-h-full max-w-full rounded-control object-contain"
                        />
                    </div>
                ) : null}
            </Modal>
        </div>
    );
};

export default AgentImagesPage;
