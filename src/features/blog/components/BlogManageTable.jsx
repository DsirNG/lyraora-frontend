import { useRef } from "react";
import PropTypes from "prop-types";
import {
    AlertCircle,
    CloudUpload,
    Eye,
    FilePenLine,
    FileText,
    Images,
    Send,
    Trash2,
    Undo,
    X,
} from "lucide-react";
import DataTable from "@shared/ui/data-display/DataTable";
import PageSkeleton from "@shared/ui/feedback/PageSkeleton";
import Pagination from "@shared/ui/navigation/Pagination";
import RowActionsMenu from "@shared/ui/overlays/RowActionsMenu";
import Button from "@shared/ui/primitives/Button";
import useIsMobile from "@shared/hooks/useIsMobile";
import { getLocalSyncedPlatforms } from "@features/platformIntegrations";
import { BLOG_STATUS } from "../services/blogService";
import EditorialCover from "./EditorialCover";
import { InfiniteLoadFooter } from "./CollectionViewControls";

const buildPostActions = ({
    post,
    t,
    onPreview,
    onEdit,
    onStatusChange,
    onSync,
    onDelete,
    busy,
}) => {
    const status = Number(post.status);
    const menuItems = [
        {
            key: "view",
            label: t("profile.blogManage.actions.view", "查看"),
            icon: Eye,
            onClick: () => onPreview(post),
        },
        {
            key: "edit",
            label: t("profile.blogManage.actions.edit", "编辑"),
            icon: FilePenLine,
            onClick: () => onEdit(post),
        },
    ];
    if (status === BLOG_STATUS.DRAFT) {
        menuItems.push({
            key: "publish",
            label: t("profile.blogManage.actions.publish", "发布"),
            icon: Send,
            onClick: () =>
                onStatusChange(
                    post,
                    BLOG_STATUS.PUBLISHED,
                    "profile.blogManage.published",
                ),
        });
    } else if (status === BLOG_STATUS.PUBLISHED) {
        menuItems.push({
            key: "unpublish",
            label: t("profile.blogManage.actions.unpublish", "撤回草稿"),
            icon: Undo,
            onClick: () =>
                onStatusChange(
                    post,
                    BLOG_STATUS.DRAFT,
                    "profile.blogManage.unpublished",
                ),
        });
    }
    menuItems.push(
        {
            key: "sync",
            label: t("articleSync.title"),
            icon: CloudUpload,
            onClick: () => onSync(post),
        },
        {
            key: "trash",
            label: t("profile.blogManage.actions.trash", "删除"),
            icon: Trash2,
            danger: true,
            onClick: () => onDelete(post),
        },
    );
    return menuItems.map((item) => ({ ...item, disabled: busy }));
};

const platformLabel = (platform, t) =>
    platform === "csdn"
        ? "CSDN"
        : t(`profile.platformConnections.platforms.${platform}`, platform);

const kindLabel = (kind, t) =>
    kind === "draft"
        ? t("articleSync.kindDraft", "草稿")
        : kind === "published"
          ? t("articleSync.kindPublished", "已发布")
          : null;

const renderFormatBadge = (post, t) => {
    const isPicture = post.postType === "picture";
    const imageCount = Array.isArray(post.images) ? post.images.length : 0;
    if (isPicture) {
        return (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-micro font-medium text-brand-fg">
                <Images className="h-3 w-3" aria-hidden="true" />
                <span>
                    {imageCount > 0
                        ? t("articleSync.managedPictureCount", { count: imageCount })
                        : t("blog.postTypePicture", "贴图")}
                </span>
            </span>
        );
    }
    return (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-micro font-medium text-ink-secondary">
            <FileText className="h-3 w-3 opacity-70" aria-hidden="true" />
            <span>{t("blog.postTypeArticle", "文章")}</span>
        </span>
    );
};

const renderPlatformBadges = (post, t, onUnsync) => {
    const localSynced = getLocalSyncedPlatforms(post.id);
    const wechatSynced = Boolean(post.wechatMpSynced || post.wechat_mpSynced);
    // 后端给出每个平台的同步产物与跳转地址；旧载荷只有布尔标记，按平台去重后作为兜底。
    const synced = Array.isArray(post.platformSync) ? post.platformSync : [];
    const known = new Set(synced.map((item) => item.platform));
    const legacyOnly = [
        post.csdnSynced ? "csdn" : null,
        post.juejinSynced ? "juejin" : null,
        wechatSynced ? "wechat_mp" : null,
    ].filter((platform) => platform && !known.has(platform));
    const waiting = post.wechatMpStatus === "PENDING";
    const failed = post.wechatMpStatus === "FAILED";
    const hasAny = waiting || failed || synced.length > 0 || legacyOnly.length > 0 || localSynced.length > 0;
    return (
        <div className="flex flex-wrap gap-1.5">
            {(waiting || failed) && (
                <span className={failed ? "text-micro text-danger-fg" : "text-micro text-ink-muted"}>
                    {t(waiting ? "articleSync.wechatPending" : "articleSync.wechatFailed")}
                </span>
            )}
            {synced.map((item) => {
                const kind = kindLabel(item.kind, t);
                const label = platformLabel(item.platform, t);
                // 公众号删除要区分草稿与已群发两套接口，站内暂不提供，所以不给删除入口。
                const removable = item.platform !== "wechat_mp" && Boolean(onUnsync);
                return (
                    <span
                        key={item.platform}
                        className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-surface px-1.5 py-0.5 text-micro font-medium text-ink-secondary"
                    >
                        {item.url ? (
                            <a
                                href={item.url}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(event) => event.stopPropagation()}
                                title={t("articleSync.viewOnPlatform", "查看")}
                                className="hover:text-ink-primary hover:underline"
                            >
                                {label}
                                {kind ? ` · ${kind}` : ""}
                            </a>
                        ) : (
                            <span>
                                {label}
                                {kind ? ` · ${kind}` : ""}
                            </span>
                        )}
                        {removable ? (
                            <button
                                type="button"
                                title={t("articleSync.unsync", "取消同步")}
                                aria-label={t("articleSync.unsync", "取消同步")}
                                onClick={(event) => {
                                    event.stopPropagation();
                                    onUnsync(post, item.platform);
                                }}
                                className="rounded-sm p-0.5 text-ink-faint transition-colors hover:bg-danger-soft hover:text-danger-fg"
                            >
                                <X className="h-3 w-3" />
                            </button>
                        ) : null}
                    </span>
                );
            })}
            {legacyOnly.map((platform) => (
                <span
                    key={platform}
                    className="rounded-md border border-border-subtle bg-surface px-1.5 py-0.5 text-micro font-medium text-ink-secondary"
                >
                    {platformLabel(platform, t)}
                </span>
            ))}
            {localSynced.slice(0, 2).map((platformId) => (
                <span
                    key={platformId}
                    className="rounded-md border border-border-subtle bg-surface-muted px-1.5 py-0.5 text-micro font-medium text-ink-secondary"
                >
                    {t(`profile.platformConnections.platforms.${platformId}`)}
                </span>
            ))}
            {localSynced.length > 2 ? (
                <span className="rounded-md bg-surface-muted px-1.5 py-0.5 text-micro font-medium text-ink-muted">
                    +{localSynced.length - 2}
                </span>
            ) : null}
            {!hasAny ? (
                <span className="text-micro text-ink-faint">
                    {t("contentLibrary.notSynced")}
                </span>
            ) : null}
        </div>
    );
};

const formatPostTime = (post) =>
    post.updatedAt || post.createdAt
        ? new Date(post.updatedAt || post.createdAt).toLocaleString(undefined, {
              hour12: false,
              year: "numeric",
              month: "numeric",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
          })
        : "—";

const BlogManageTable = ({
    t,
    posts,
    loading,
    loadingMore = false,
    hasMore = false,
    onLoadMore,
    loadError,
    loadPosts,
    page,
    pageSize,
    total,
    onPageChange,
    onPageSizeChange,
    viewMode = "list",
    loadMode = "infinite",
    onPreview,
    onEdit,
    onStatusChange,
    onSync,
    busy = false,
    onDelete,
    onUnsync,
}) => {
    const scrollContainerRef = useRef(null);
    const isMobile = useIsMobile(768);
    const effectiveViewMode = isMobile ? "grid" : viewMode;
    const isInfinite = loadMode === "infinite";

    const infiniteFooter = isInfinite ? (
        <InfiniteLoadFooter
            hasMore={hasMore}
            loadingMore={loadingMore}
            loadedCount={posts.length}
            total={total}
            onLoadMore={onLoadMore}
            scrollRootRef={scrollContainerRef}
            t={t}
        />
    ) : null;

    if (effectiveViewMode === "grid") {
        return (
            <section className="isolate flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-card border border-border-subtle bg-surface-elevated shadow-subtle">
                <div
                    ref={scrollContainerRef}
                    className="min-h-[220px] min-w-0 flex-1 overflow-y-auto p-4 sm:p-5"
                >
                    {loading ? (
                        <PageSkeleton
                            variant="cards"
                            compact
                            text={t("profile.blogManage.loading")}
                        />
                    ) : loadError ? (
                        <div className="flex min-h-[220px] flex-col items-center justify-center px-6 text-center">
                            <AlertCircle className="mb-2 h-7 w-7 text-danger" />
                            <div className="text-xs font-bold text-danger-fg">
                                {t("profile.blogManage.loadError")}
                            </div>
                            <Button
                                onClick={loadPosts}
                                variant="danger"
                                size="sm"
                                className="mt-3"
                            >
                                {t("profile.blogManage.retry")}
                            </Button>
                        </div>
                    ) : posts.length === 0 ? (
                        <div className="flex min-h-[220px] flex-col items-center justify-center px-6 text-center">
                            <span className="mb-3 grid h-11 w-11 place-items-center rounded-xl bg-surface text-ink-faint">
                                <FileText className="h-5 w-5" />
                            </span>
                            <div className="text-sm font-semibold text-ink-secondary">
                                {t("contentLibrary.emptyArticles")}
                            </div>
                            <div className="mt-1 max-w-xs text-caption font-medium leading-5 text-ink-faint">
                                {t("contentLibrary.emptyArticleHint")}
                            </div>
                        </div>
                    ) : (
                        <>
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                                {posts.map((post) => {
                                    const title =
                                        post.title ||
                                        t(
                                            "profile.blogManage.untitled",
                                            "未命名",
                                        );
                                    const published =
                                        Number(post.status) ===
                                        BLOG_STATUS.PUBLISHED;
                                    const actions = buildPostActions({
                                        post,
                                        t,
                                        onPreview,
                                        onEdit,
                                        onStatusChange,
                                        onSync,
                                        onDelete,
                                        busy,
                                    });
                                    return (
                                        <article
                                            key={post.id}
                                            onClick={() => onPreview(post)}
                                            className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-border-subtle bg-canvas transition-all duration-150 hover:border-border-strong hover:shadow-md"
                                        >
                                            <EditorialCover
                                                coverImage={post.coverImage}
                                                title={title}
                                                seed={post.id}
                                                variant="card"
                                                badge={
                                                    post.categoryName ||
                                                    t(
                                                        "contentLibrary.uncategorized",
                                                    )
                                                }
                                            />
                                            <div className="flex flex-1 flex-col p-3.5">
                                                <div className="flex items-start justify-between gap-2">
                                                    <h3 className="line-clamp-2 min-w-0 flex-1 text-body font-semibold leading-snug text-ink">
                                                        {title}
                                                    </h3>
                                                    <div
                                                        onClick={(e) =>
                                                            e.stopPropagation()
                                                        }
                                                    >
                                                        <RowActionsMenu
                                                            align="right"
                                                            actions={actions}
                                                            ariaLabel={t(
                                                                "profile.blogManage.actionsColumn",
                                                            )}
                                                            size="sm"
                                                        />
                                                    </div>
                                                </div>
                                                <p className="mt-1.5 line-clamp-2 text-caption leading-relaxed text-ink-muted">
                                                    {post.summary || "—"}
                                                </p>
                                                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        {renderFormatBadge(post, t)}
                                                        {published ? (
                                                            <span className="inline-flex rounded-full bg-success-soft px-2 py-0.5 text-micro font-medium text-success-fg">
                                                                {t(
                                                                    "profile.blogManage.status.published",
                                                                    "已发布",
                                                                )}
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex rounded-full bg-warning-soft px-2 py-0.5 text-micro font-medium text-warning-fg">
                                                                {t(
                                                                    "profile.blogManage.status.draft",
                                                                    "待发布",
                                                                )}
                                                            </span>
                                                        )}
                                                        {renderPlatformBadges(
                                                            post,
                                                            t,
                                                            onUnsync,
                                                        )}
                                                    </div>
                                                    <span className="text-micro tabular-nums text-ink-faint">
                                                        {formatPostTime(post)}
                                                    </span>
                                                </div>
                                            </div>
                                        </article>
                                    );
                                })}
                            </div>
                            {infiniteFooter}
                        </>
                    )}
                </div>

                {!isInfinite &&
                Number.isInteger(page) &&
                page > 0 &&
                Number.isInteger(pageSize) &&
                pageSize > 0 &&
                Number.isFinite(total) &&
                total >= 0 ? (
                    <Pagination
                        page={page}
                        pageSize={pageSize}
                        total={total}
                        disabled={loading}
                        onPageChange={onPageChange}
                        onPageSizeChange={onPageSizeChange}
                    />
                ) : null}
            </section>
        );
    }

    return (
        <DataTable
            onRowClick={onPreview}
            scrollContainerRef={scrollContainerRef}
            scrollFooter={infiniteFooter}
            columns={[
                {
                    key: "article",
                    title: t("profile.blogManage.articleColumn", "文章信息"),
                    width: "36%",
                    render: (post) => (
                        <div className="flex min-w-0 items-center gap-3 py-0.5">
                            <EditorialCover
                                coverImage={post.coverImage}
                                title={
                                    post.title ||
                                    t("profile.blogManage.untitled", "未命名")
                                }
                                seed={post.id}
                                variant="thumb"
                            />
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                    {renderFormatBadge(post, t)}
                                    <span className="truncate text-body font-medium text-ink">
                                        {post.title ||
                                            t(
                                                "profile.blogManage.untitled",
                                                "未命名",
                                            )}
                                    </span>
                                </div>
                                <div className="mt-0.5 line-clamp-1 text-micro text-ink-faint">
                                    {post.summary || post.categoryName || "—"}
                                </div>
                            </div>
                        </div>
                    ),
                },
                {
                    key: "tags",
                    title: t("profile.blogManage.category", "标签"),
                    width: "14%",
                    render: (post) => (
                        <div className="flex flex-wrap gap-1.5">
                            {(post.categoryName
                                ? [post.categoryName]
                                : [t("contentLibrary.uncategorized")]
                            ).map((tag, index) => (
                                <span
                                    key={index}
                                    className="rounded-full bg-surface-muted px-2.5 py-0.5 text-micro font-medium text-ink-secondary"
                                >
                                    {tag}
                                </span>
                            ))}
                        </div>
                    ),
                },
                {
                    key: "status",
                    title: t("profile.blogManage.statusLabel", "状态"),
                    width: "11%",
                    render: (post) =>
                        Number(post.status) === BLOG_STATUS.PUBLISHED ? (
                            <span className="inline-flex rounded-full bg-success-soft px-2 py-0.5 text-micro font-medium text-success-fg">
                                {t(
                                    "profile.blogManage.status.published",
                                    "已发布",
                                )}
                            </span>
                        ) : (
                            <span className="inline-flex rounded-full bg-warning-soft px-2 py-0.5 text-micro font-medium text-warning-fg">
                                {t(
                                    "profile.blogManage.status.draft",
                                    "待发布",
                                )}
                            </span>
                        ),
                },
                {
                    key: "platform",
                    title: t("profile.blogManage.platform", "平台"),
                    width: "15%",
                    render: (post) => renderPlatformBadges(post, t, onUnsync),
                },
                {
                    key: "time",
                    title: t("profile.blogManage.updatedAt", "更新时间"),
                    width: "16%",
                    render: (post) => (
                        <span className="text-caption tabular-nums text-ink-muted">
                            {formatPostTime(post)}
                        </span>
                    ),
                },
                {
                    key: "actions",
                    title: t("profile.blogManage.actionsColumn", "操作"),
                    width: "76px",
                    sticky: "right",
                    render: (post) => {
                        const actions = buildPostActions({
                            post,
                            t,
                            onPreview,
                            onEdit,
                            onStatusChange,
                            onSync,
                            onDelete,
                            busy,
                        });
                        return (
                            <div
                                className="flex items-center justify-end"
                                onClick={(event) => event.stopPropagation()}
                            >
                                <RowActionsMenu
                                    align="right"
                                    actions={actions}
                                    ariaLabel={t(
                                        "profile.blogManage.actionsColumn",
                                    )}
                                    size="sm"
                                />
                            </div>
                        );
                    },
                },
            ]}
            emptyTitle={t("contentLibrary.emptyArticles")}
            emptyHint={t("contentLibrary.emptyArticleHint")}
            emptyIcon={FileText}
            rows={posts}
            loading={loading}
            loadingText={t("profile.blogManage.loading")}
            error={loadError ? t("profile.blogManage.loadError") : ""}
            onRetry={loadPosts}
            onRetryLabel={t("profile.blogManage.retry")}
            minWidth="820px"
            page={isInfinite ? undefined : page}
            pageSize={isInfinite ? undefined : pageSize}
            total={isInfinite ? undefined : total}
            onPageChange={onPageChange}
            onPageSizeChange={onPageSizeChange}
            paginationDisabled={loading}
            className="bg-surface-elevated"
        />
    );
};

BlogManageTable.propTypes = {
    t: PropTypes.func.isRequired,
    posts: PropTypes.array.isRequired,
    loading: PropTypes.bool.isRequired,
    loadingMore: PropTypes.bool,
    hasMore: PropTypes.bool,
    onLoadMore: PropTypes.func,
    loadError: PropTypes.bool.isRequired,
    loadPosts: PropTypes.func.isRequired,
    page: PropTypes.number.isRequired,
    pageSize: PropTypes.number.isRequired,
    total: PropTypes.number.isRequired,
    onPageChange: PropTypes.func.isRequired,
    onPageSizeChange: PropTypes.func.isRequired,
    viewMode: PropTypes.oneOf(["list", "grid"]),
    loadMode: PropTypes.oneOf(["infinite", "pagination"]),
    onPreview: PropTypes.func.isRequired,
    onEdit: PropTypes.func.isRequired,
    onStatusChange: PropTypes.func.isRequired,
    onSync: PropTypes.func.isRequired,
    busy: PropTypes.bool,
    onDelete: PropTypes.func.isRequired,
    onUnsync: PropTypes.func,
};

export default BlogManageTable;
