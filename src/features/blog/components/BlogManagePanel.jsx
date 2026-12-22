import { formInputSmCls } from "@shared/ui/forms/formStyles";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { LayoutGrid, LayoutList, Plus, RefreshCw, Search, SlidersHorizontal, X } from "lucide-react";
import ConfirmModal from "@shared/ui/overlays/ConfirmModal";
import CustomSelect from "@shared/ui/forms/CustomSelect";
import SegmentedTabs from "@shared/ui/navigation/SegmentedTabs";
import { useToast } from "@shared/hooks/useToast";
import { blogService, BLOG_STATUS } from "../services/blogService";
import ArticleSyncModal from "./manage/ArticleSyncModal";
import Button from "@shared/ui/primitives/Button";
import BlogPreviewModal from "./manage/BlogPreviewModal";
import BlogManageTable from "./BlogManageTable";
import PlatformArticleList from "./PlatformArticleList";
import { wechatMpService } from "@features/platformIntegrations";
import {
    CollectionViewControls,
    readStoredPreference,
    writeStoredPreference,
} from "./CollectionViewControls";

const DEFAULT_PAGE_SIZE = 10;
const INFINITE_PAGE_SIZE = 12;
const PLATFORM_PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 300;
const VIEW_MODE_KEY = "dinqor.articles.viewMode";
const LOAD_MODE_KEY = "dinqor.articles.loadMode";

// 本站之外的来源直接读平台账号，包含不是本站同步过去的文章。
const SOURCES = [
    { id: "local", labelKey: "articleSync.sourceLocal" },
    { id: "csdn", label: "CSDN" },
    { id: "juejin", labelKey: "profile.platformConnections.platforms.juejin" },
    {
        id: "wechat_mp",
        labelKey: "profile.platformConnections.platforms.wechat_mp",
    },
];

const PLATFORM_KINDS = [
    { id: "published", labelKey: "articleSync.kindPublished" },
    { id: "draft", labelKey: "articleSync.kindDraft" },
];

const FILTERS = [
    { id: "all", status: undefined, key: "contentLibrary.all" },
    {
        id: "published",
        status: BLOG_STATUS.PUBLISHED,
        key: "profile.blogManage.status.published",
    },
    {
        id: "draft",
        status: BLOG_STATUS.DRAFT,
        key: "profile.blogManage.status.draft",
    },
];

const getList = (result) => {
    if (Array.isArray(result)) return result;
    if (Array.isArray(result?.records)) return result.records;
    return [];
};

const BlogManagePanel = ({
    islandExpanded = false,
    onToggleIslandExpanded,
    filterSlotEl = null,
    actionSlotEl = null,
}) => {
    const { t } = useTranslation();
    const toast = useToast();
    const hasIslandShell = Boolean(onToggleIslandExpanded && actionSlotEl);
    const islandSearchRef = useRef(null);
    const navigate = useNavigate();

    const [statusFilter, setStatusFilter] = useState("all");
    const [searchInput, setSearchInput] = useState("");
    const [search, setSearch] = useState("");
    const [viewMode, setViewMode] = useState(() =>
        readStoredPreference(VIEW_MODE_KEY, ["list", "grid"], "list"),
    );
    const [loadMode, setLoadMode] = useState(() =>
        readStoredPreference(
            LOAD_MODE_KEY,
            ["infinite", "pagination"],
            "infinite",
        ),
    );
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
    const [posts, setPosts] = useState([]);
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [loadError, setLoadError] = useState(false);
    const [actionKey, setActionKey] = useState("");
    const [confirmAction, setConfirmAction] = useState(null);
    const [syncPost, setSyncPost] = useState(null);
    const [previewPostId, setPreviewPostId] = useState(null);
    const [source, setSource] = useState("local");
    const platformRequest = useRef(0);
    const [wechatType, setWechatType] = useState("all");
    const [platformKind, setPlatformKind] = useState("published");
    // 未认证公众号没有已发布列表（群发接口不开放），那一栏要禁用。
    const [wechatVerified, setWechatVerified] = useState(false);
    const [platform, setPlatform] = useState({
        records: [],
        loading: false,
        loadingMore: false,
        error: false,
        cursor: null,
        hasMore: false,
    });

    const abortRef = useRef(null);
    const requestSeq = useRef(0);

    const effectivePageSize =
        loadMode === "infinite" ? INFINITE_PAGE_SIZE : pageSize;

    const handleViewModeChange = useCallback((nextMode) => {
        setViewMode(nextMode);
        writeStoredPreference(VIEW_MODE_KEY, nextMode);
    }, []);

    const handleLoadModeChange = useCallback((nextMode) => {
        setLoadMode(nextMode);
        writeStoredPreference(LOAD_MODE_KEY, nextMode);
        setPage(1);
    }, []);

    const activeFilter =
        FILTERS.find((item) => item.id === statusFilter) || FILTERS[0];
    const effectiveStatus = activeFilter.status;

    const loadPosts = useCallback(
        async ({ showLoading = true } = {}) => {
            abortRef.current?.abort();
            const controller = new AbortController();
            abortRef.current = controller;
            const seq = ++requestSeq.current;
            const append = loadMode === "infinite" && page > 1;

            if (append) {
                setLoadingMore(true);
            } else if (showLoading) {
                setLoading(true);
            }
            setLoadError(false);

            try {
                const result = await blogService.getMyBlogs(
                    {
                        status: effectiveStatus,
                        search,
                        page,
                        size: effectivePageSize,
                    },
                    { signal: controller.signal },
                );
                if (seq !== requestSeq.current) return;
                const incoming = getList(result);
                setPosts((prev) => {
                    if (!append) return incoming;
                    const seen = new Set(prev.map((item) => item.id));
                    return [
                        ...prev,
                        ...incoming.filter((item) => !seen.has(item.id)),
                    ];
                });
                setTotal(
                    Number(result?.total) ||
                        (Array.isArray(result) ? result.length : 0),
                );
            } catch (err) {
                if (err.name === "CanceledError" || err.code === "ERR_CANCELED")
                    return;
                if (seq !== requestSeq.current) return;
                if (!append) {
                    setPosts([]);
                    setTotal(0);
                }
                setLoadError(true);
            } finally {
                if (seq === requestSeq.current) {
                    setLoading(false);
                    setLoadingMore(false);
                }
            }
        },
        [effectivePageSize, effectiveStatus, loadMode, page, search],
    );

    // Only the WeChat tab uses the verification flag; local posts never need the config request.
    const wechatConfigRequestedRef = useRef(false);
    useEffect(() => {
        if (source !== "wechat_mp" || wechatConfigRequestedRef.current) {
            return undefined;
        }
        wechatConfigRequestedRef.current = true;
        wechatMpService
            .getConfig()
            .then((data) => {
                // Not tied to the effect lifetime: leaving the tab mid-request must not lose the answer.
                setWechatVerified(data?.accountType === "verified");
            })
            .catch(() => {
                // Allow a retry the next time the WeChat tab is opened.
                wechatConfigRequestedRef.current = false;
                // 读不到就按未认证处理，已发布列表本来也不对未认证账号开放。
            });
        return undefined;
    }, [source]);

    const handleSourceChange = useCallback((next) => {
        setSource(next);
        setWechatType("all");
        // 公众号默认看草稿箱，掘金默认看已发布。
        setPlatformKind(next === "wechat_mp" ? "draft" : "published");
    }, []);

    const loadPlatformArticles = useCallback(
        async ({ append = false } = {}) => {
            if (source === "local") return;
            const request = ++platformRequest.current;
            setPlatform((current) => ({
                ...current,
                loading: !append,
                loadingMore: append,
                error: false,
            }));
            try {
                let cursor = append ? platform.cursor : "";
                const incoming = [];
                const filtering = source === "wechat_mp" && wechatType !== "all";
                let hasNext = false;
                // WeChat paginates the unfiltered list. Skip empty pages without an unbounded request loop.
                for (let page = 0; page < 5; page++) {
                    const result = await blogService.getPlatformArticles({
                        platform: source,
                        kind: source === "csdn" ? undefined : platformKind,
                        cursor,
                        size: PLATFORM_PAGE_SIZE,
                    });
                    if (request !== platformRequest.current) return;
                    const rows = Array.isArray(result?.records) ? result.records : [];
                    incoming.push(...rows.filter((row) => !filtering || row.articleType === wechatType || row.articleType === "mixed"));
                    hasNext = Boolean(result?.hasMore && result.cursor && result.cursor !== cursor);
                    cursor = result?.cursor ?? null;
                    if (!filtering || incoming.length || !hasNext) break;
                }
                setPlatform((current) => ({
                    records: append
                        ? [...current.records, ...incoming]
                        : incoming,
                    loading: false,
                    loadingMore: false,
                    error: false,
                    cursor,
                    hasMore: hasNext,
                }));
            } catch {
                if (request !== platformRequest.current) return;
                setPlatform((current) => ({
                    ...current,
                    loading: false,
                    loadingMore: false,
                    error: true,
                }));
            }
        },
        [platform.cursor, platformKind, source, wechatType],
    );

    useEffect(() => {
        platformRequest.current++;
        if (source === "local") return;
        setPlatform({
            records: [],
            loading: true,
            loadingMore: false,
            error: false,
            cursor: null,
            hasMore: false,
        });
        loadPlatformArticles();
        // 只跟着来源与分类切换重新拉取，翻页由按钮触发。
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [source, platformKind, wechatType]);

    const hasMore = loadMode === "infinite" && posts.length < total;
    const handleLoadMore = useCallback(() => {
        if (loading || loadingMore || !hasMore) return;
        setPage((current) => current + 1);
    }, [hasMore, loading, loadingMore]);

    const handleRefresh = useCallback(() => {
        if (source !== "local") {
            loadPlatformArticles();
            return;
        }
        if (loadMode === "infinite" && page !== 1) {
            setPage(1);
            return;
        }
        loadPosts();
    }, [loadMode, loadPlatformArticles, loadPosts, page, source]);

    useEffect(() => {
        loadPosts();
        return () => abortRef.current?.abort();
    }, [loadPosts]);

    useEffect(() => {
        const timer = setTimeout(() => {
            setPage(1);
            setSearch(searchInput.trim());
        }, SEARCH_DEBOUNCE_MS);
        return () => clearTimeout(timer);
    }, [searchInput]);

    const refreshCurrent = useCallback(() => {
        if (source === "local") return loadPosts({ showLoading: false });
        return loadPlatformArticles();
    }, [loadPlatformArticles, loadPosts, source]);

    const runAction = async (key, action, successKey) => {
        setActionKey(key);
        try {
            await action();
            toast.success(t(successKey));
            setConfirmAction(null);
            await refreshCurrent();
        } catch {
            return;
        } finally {
            setActionKey("");
        }
    };

    const handleStatus = (post, status, successKey) => {
        runAction(
            `status-${post.id}-${status}`,
            () => blogService.updateBlogStatus(post.id, status),
            successKey,
        );
    };

    const handleConfirm = async () => {
        if (!confirmAction) return;
        const { type, post, platform } = confirmAction;
        if (type === "trash") {
            await runAction(
                `trash-${post.id}`,
                () => blogService.softDeleteBlog(post.id),
                "profile.blogManage.trashed",
            );
        }
        if (type === "unsync") {
            await runAction(
                `unsync-${post.id}-${platform}`,
                () => blogService.unsyncFrom(post.id, platform),
                "profile.blogManage.trashed",
            );
        }
        if (type === "deletePlatform") {
            const { record } = confirmAction;
            await runAction(
                `delete-platform-${platform}-${record.externalId}`,
                () =>
                    blogService.deletePlatformArticle({
                        platform,
                        externalId: record.externalId,
                        kind: record.kind === "draft" ? "draft" : "published",
                    }),
                "articleSync.deletedOnPlatform",
            );
        }
    };

    // 确认弹窗三种来源（回收站 / 取消同步 / 直接删除平台文章）文案不同。
    const confirmCopy = (() => {
        if (confirmAction?.type === "unsync") {
            return {
                title: t("articleSync.unsync"),
                message: t("articleSync.unsyncConfirm"),
                confirmText: t("articleSync.unsync"),
            };
        }
        if (confirmAction?.type === "deletePlatform") {
            return {
                title: t("articleSync.deleteOnPlatform"),
                message: t("articleSync.deletePlatformConfirm", {
                    title:
                        confirmAction.record?.title ||
                        t("profile.blogManage.untitled"),
                }),
                confirmText: t("articleSync.deleteOnPlatform"),
            };
        }
        return {
            title: t("profile.blogManage.confirmTrashTitle"),
            message: t("profile.blogManage.confirmTrashMessage", {
                title:
                    confirmAction?.post?.title ||
                    t("profile.blogManage.untitled"),
            }),
            confirmText: t("profile.blogManage.actions.trash"),
        };
    })();

    const previewedPost = posts.find((item) => item.id === previewPostId) || null;

    useEffect(() => {
        if (!hasIslandShell) return undefined;
        const onKeyDown = (event) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
                event.preventDefault();
                onToggleIslandExpanded(true);
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [hasIslandShell, onToggleIslandExpanded]);

    useEffect(() => {
        if (islandExpanded && filterSlotEl) {
            const timer = window.setTimeout(() => islandSearchRef.current?.focus(), 60);
            return () => window.clearTimeout(timer);
        }
        return undefined;
    }, [filterSlotEl, islandExpanded]);

    const renderIslandFilterControls = () => (
        <>
            <div className="w-[96px] shrink-0">
                <CustomSelect
                    size="sm"
                    portal
                    value={source}
                    onChange={handleSourceChange}
                    options={SOURCES.map((item) => ({
                        value: item.id,
                        label: item.label ?? t(item.labelKey),
                    }))}
                    triggerClassName="!h-7 !rounded-full !border-border-subtle !bg-surface-elevated !px-2.5 !text-micro !font-medium !shadow-none"
                    className="w-full"
                />
            </div>
            {source === "local" ? (
                <>
                    <div className="w-[88px] shrink-0">
                        <CustomSelect
                            size="sm"
                            portal
                            value={statusFilter}
                            onChange={(nextId) => {
                                setStatusFilter(nextId);
                                setPage(1);
                            }}
                            options={FILTERS.map((filter) => ({
                                value: filter.id,
                                label: t(filter.key),
                            }))}
                            triggerClassName="!h-7 !rounded-full !border-border-subtle !bg-surface-elevated !px-2.5 !text-micro !font-medium !shadow-none"
                            className="w-full"
                        />
                    </div>
                    <div className="relative w-32 shrink-0 lg:w-40">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
                        <input
                            ref={islandSearchRef}
                            value={searchInput}
                            onChange={(e) => setSearchInput(e.target.value)}
                            placeholder={t("nav.search", "搜索")}
                            className="h-7 w-full rounded-full border border-border-subtle bg-surface-elevated pl-7 pr-2.5 text-micro text-ink placeholder:text-ink-faint focus:border-border-strong focus:outline-none"
                        />
                    </div>
                    <button
                        type="button"
                        onClick={() =>
                            handleViewModeChange(
                                viewMode === "grid" ? "list" : "grid",
                            )
                        }
                        title={
                            viewMode === "grid"
                                ? t("contentLibrary.viewList", "列表")
                                : t("contentLibrary.viewGrid", "网格")
                        }
                        aria-label={t("contentLibrary.viewMode", "视图模式")}
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-border-subtle bg-surface-elevated text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
                    >
                        {viewMode === "grid" ? (
                            <LayoutList className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                    </button>
                </>
            ) : null}
            <Button
                variant="outline"
                size="sm"
                icon={RefreshCw}
                loading={source === "local" ? loading : platform.loading}
                onClick={handleRefresh}
                aria-label={t("contentLibrary.refresh")}
                title={t("contentLibrary.refresh")}
                className="h-7 w-7 shrink-0 rounded-full border-border-subtle bg-surface-elevated p-0 text-ink-secondary hover:border-border-strong hover:text-ink"
            />
            <button
                type="button"
                onClick={() => onToggleIslandExpanded(false)}
                aria-label={t("common.close")}
                title={t("common.close")}
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
            >
                <X className="h-3.5 w-3.5" />
            </button>
        </>
    );

    const renderIslandHeaderActions = () => (
        <Button
            variant="ink"
            size="sm"
            icon={Plus}
            onClick={() => navigate("/creator?tab=publish")}
            className="h-8 shrink-0 rounded-full px-3.5 font-medium"
        >
            {t("blogManage.createNew")}
        </Button>
    );

    return (
        <div className="mx-auto flex h-full min-h-0 w-full max-w-7xl flex-col overflow-hidden bg-canvas px-4 pb-5 pt-2 sm:px-8 2xl:max-w-[1440px] 2xl:px-10 3xl:max-w-[1800px] 3xl:px-12">
            {hasIslandShell && actionSlotEl
                ? createPortal(renderIslandHeaderActions(), actionSlotEl)
                : null}
            {hasIslandShell && islandExpanded && filterSlotEl
                ? createPortal(renderIslandFilterControls(), filterSlotEl)
                : null}

            {/* Fallback inline toolbar on mobile or standalone renders */}
            <div
                className={`flex shrink-0 flex-wrap items-center justify-between gap-2 pb-3.5 pt-1 ${
                    hasIslandShell ? "md:hidden" : ""
                }`}
            >
                <div className="flex flex-wrap items-center gap-2">
                    <div className="w-[118px] shrink-0">
                        <CustomSelect
                            size="sm"
                            portal
                            value={source}
                            onChange={handleSourceChange}
                            options={SOURCES.map((item) => ({
                                value: item.id,
                                label: item.label ?? t(item.labelKey),
                            }))}
                            triggerClassName="!h-8 !rounded-full !border-border-subtle !bg-surface-elevated !px-3 !text-micro !font-medium !shadow-none"
                            className="w-full"
                        />
                    </div>
                    {source === "local" ? (
                        <>
                            <div className="w-[108px] shrink-0">
                                <CustomSelect
                                    size="sm"
                                    portal
                                    value={statusFilter}
                                    onChange={(nextId) => {
                                        setStatusFilter(nextId);
                                        setPage(1);
                                    }}
                                    options={FILTERS.map((filter) => ({
                                        value: filter.id,
                                        label: t(filter.key),
                                    }))}
                                    triggerClassName="!h-8 !rounded-full !border-border-subtle !bg-surface-elevated !px-3 !text-micro !font-medium !shadow-none"
                                    className="w-full"
                                />
                            </div>
                            <span className="inline-flex h-8 shrink-0 items-center rounded-full bg-surface-muted/70 px-3 text-micro font-medium tabular-nums text-ink-muted">
                                {t("contentLibrary.total", { count: total })}
                            </span>
                        </>
                    ) : source === "csdn" ? (
                        <span className="text-micro font-medium text-ink-faint">
                            {t("articleSync.sourcePlatformHint")}
                        </span>
                    ) : (
                        <>
                            <SegmentedTabs
                                mode="group"
                                layoutId="blog-manage-platform-kind-tabs"
                                ariaLabel={t("profile.blogManage.statusLabel")}
                                value={platformKind}
                                onChange={setPlatformKind}
                                items={PLATFORM_KINDS.map((item) => ({
                                    value: item.id,
                                    label: t(item.labelKey),
                                    // 未认证公众号没有群发接口，读不到已发布列表。
                                    disabled:
                                        source === "wechat_mp" &&
                                        item.id === "published" &&
                                        !wechatVerified,
                                }))}
                            />
                            {source === "wechat_mp" && (
                                <SegmentedTabs
                                    mode="group"
                                    layoutId="wechat-content-type"
                                    ariaLabel={t("articleSync.contentType")}
                                    value={wechatType}
                                    onChange={setWechatType}
                                    items={[
                                        { value: "all", label: t("articleSync.allTypes") },
                                        { value: "news", label: t("articleSync.articleType") },
                                        { value: "newspic", label: t("articleSync.pictureType") },
                                    ]}
                                />
                            )}
                            {source === "wechat_mp" && !wechatVerified ? (
                                <span className="text-micro font-medium text-ink-faint">
                                    {t("articleSync.wechatPublishUnsupported")}
                                </span>
                            ) : null}
                        </>
                    )}
                </div>

                <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto">
                    {source === "local" ? (
                        <>
                            <div className="relative min-w-0 flex-1 sm:w-52">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
                                <input
                                    value={searchInput}
                                    onChange={(e) =>
                                        setSearchInput(e.target.value)
                                    }
                                    placeholder={t(
                                        "blogManage.searchPlaceholder",
                                        "搜索文章标题、内容或标签",
                                    )}
                                    className={`${formInputSmCls} h-8 rounded-full border-border-subtle pl-8 text-micro`}
                                />
                            </div>
                            <CollectionViewControls
                                viewMode={viewMode}
                                onViewModeChange={handleViewModeChange}
                                loadMode={loadMode}
                                onLoadModeChange={handleLoadModeChange}
                                t={t}
                            />
                        </>
                    ) : null}
                    <Button
                        variant="outline"
                        size="sm"
                        icon={RefreshCw}
                        loading={source === "local" ? loading : platform.loading}
                        onClick={handleRefresh}
                        aria-label={t("contentLibrary.refresh")}
                        title={t("contentLibrary.refresh")}
                        className="h-8 w-8 shrink-0 rounded-full border-border-subtle bg-surface-elevated p-0 text-ink-secondary hover:border-border-strong hover:text-ink"
                    />
                    <Button
                        variant="ink"
                        size="sm"
                        icon={Plus}
                        onClick={() => navigate("/creator?tab=publish")}
                        className="h-8 shrink-0 rounded-full px-3.5 font-medium"
                    >
                        {t("blogManage.createNew")}
                    </Button>
                </div>
            </div>

            {/* Single-layer Elevated Table / Grid Surface */}
            <div className="flex min-h-0 flex-1 flex-col">
                {source === "local" ? (
                    <BlogManageTable
                        t={t}
                        posts={posts}
                        loading={loading}
                        loadingMore={loadingMore}
                        hasMore={hasMore}
                        onLoadMore={handleLoadMore}
                        loadError={loadError}
                        loadPosts={handleRefresh}
                        page={page}
                        pageSize={pageSize}
                        total={total}
                        onPageChange={setPage}
                        onPageSizeChange={(size) => {
                            setPageSize(size);
                            setPage(1);
                        }}
                        viewMode={viewMode}
                        loadMode={loadMode}
                        onPreview={(post) => setPreviewPostId(post.id)}
                        onEdit={(post) =>
                            navigate(`/creator?tab=publish&id=${post.id}`)
                        }
                        onStatusChange={handleStatus}
                        onSync={setSyncPost}
                        busy={Boolean(actionKey)}
                        onDelete={(post) =>
                            setConfirmAction({ type: "trash", post })
                        }
                        onUnsync={(post, platform) =>
                            setConfirmAction({ type: "unsync", post, platform })
                        }
                    />
                ) : (
                    <PlatformArticleList
                        t={t}
                        platform={source}
                        records={platform.records}
                        loading={platform.loading}
                        loadingMore={platform.loadingMore}
                        error={platform.error}
                        hasMore={platform.hasMore}
                        onLoadMore={() =>
                            loadPlatformArticles({ append: true })
                        }
                        onRefresh={() => loadPlatformArticles()}
                        onOpenPost={(postId) =>
                            navigate(`/creator?tab=publish&id=${postId}`)
                        }
                        onUnsync={
                            // 公众号的 external_id 可能是草稿 media_id 也可能是发布 id，
                            // 站内删除无法确定删哪一个，入口只在公众号后台。
                            source === "wechat_mp"
                                ? undefined
                                : (record) =>
                                      setConfirmAction({
                                          type: "unsync",
                                          post: {
                                              id: record.postId,
                                              title: record.title,
                                          },
                                          platform: source,
                                      })
                        }
                        onDeletePlatform={
                            // 公众号的 external_id 可能是草稿 media_id 也可能是发布 id，
                            // 站内删除无法确定删哪一个，入口只在公众号后台。
                            source === "wechat_mp"
                                ? undefined
                                : (record) =>
                                      setConfirmAction({
                                          type: "deletePlatform",
                                          record,
                                          platform: source,
                                      })
                        }
                    />
                )}
            </div>

            <ConfirmModal
                isOpen={Boolean(confirmAction)}
                onClose={() => !actionKey && setConfirmAction(null)}
                onConfirm={handleConfirm}
                confirming={Boolean(actionKey)}
                title={confirmCopy.title}
                message={confirmCopy.message}
                confirmText={confirmCopy.confirmText}
            />

            <BlogPreviewModal
                postId={previewPostId}
                onClose={() => setPreviewPostId(null)}
                onEdit={() => {
                    const id = previewPostId;
                    setPreviewPostId(null);
                    if (id) navigate(`/app?view=publish&id=${id}`);
                }}
                onSync={
                    previewedPost
                        ? () => {
                              setPreviewPostId(null);
                              setSyncPost(previewedPost);
                          }
                        : undefined
                }
            />

            {syncPost && (
                <ArticleSyncModal
                    key={syncPost.id}
                    post={syncPost}
                    onClose={() => setSyncPost(null)}
                    onSynced={(platform) => {
                        const field = `${platform}Synced`;
                        setPosts((current) =>
                            current.map((post) =>
                                post.id === syncPost.id
                                    ? { ...post, [field]: true }
                                    : post,
                            ),
                        );
                        setSyncPost((current) => ({
                            ...current,
                            [field]: true,
                        }));
                    }}
                    onCompleted={() => loadPosts({ showLoading: false })}
                />
            )}
        </div>
    );
};

export default BlogManagePanel;
