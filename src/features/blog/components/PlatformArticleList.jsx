import PropTypes from "prop-types";
import {
    AlertCircle,
    ExternalLink,
    FileText,
    Images,
    Loader2,
    Trash2,
    X,
} from "lucide-react";
import Button from "@shared/ui/primitives/Button";
import PageSkeleton from "@shared/ui/feedback/PageSkeleton";

const formatTime = (value) => {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleString(undefined, {
        hour12: false,
        year: "numeric",
        month: "numeric",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
};

/**
 * 平台账号下的文章列表。
 *
 * 与站内文章列表不同，这里的记录来自第三方平台本身，可能从未经过本站；
 * `postId` 非空才说明这篇文章是本站同步过去的，可以跳回站内并取消同步。
 * 没经过本站的文章也能在这里直接删掉，不必再回平台后台找删除按钮。
 */
const PlatformArticleList = ({
    t,
    platform,
    records,
    loading,
    loadingMore,
    error,
    hasMore,
    onLoadMore,
    onRefresh,
    onOpenPost,
    onUnsync,
    onDeletePlatform,
}) => {
    if (loading) {
        return (
            <section data-platform={platform} className="isolate flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-card border border-border-subtle bg-surface-elevated shadow-subtle">
                <PageSkeleton
                    variant="list"
                    compact
                    text={t("profile.blogManage.loading")}
                />
            </section>
        );
    }

    if (error) {
        return (
            <section data-platform={platform} className="isolate flex h-full min-h-0 min-w-0 flex-1 flex-col items-center justify-center overflow-hidden rounded-card border border-border-subtle bg-surface-elevated shadow-subtle">
                <AlertCircle className="mb-2 h-7 w-7 text-danger" />
                <div className="text-xs font-bold text-danger-fg">
                    {t("articleSync.platformLoadError")}
                </div>
                <Button
                    onClick={onRefresh}
                    variant="danger"
                    size="sm"
                    className="mt-3"
                >
                    {t("profile.blogManage.retry")}
                </Button>
            </section>
        );
    }

    return (
        <section data-platform={platform} className="isolate flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-card border border-border-subtle bg-surface-elevated shadow-subtle">
            <div className="min-h-0 flex-1 overflow-y-auto">
                {records.length === 0 ? (
                    <div className="flex min-h-[220px] flex-col items-center justify-center px-6 text-center">
                        <span className="mb-3 grid h-11 w-11 place-items-center rounded-xl bg-surface text-ink-faint">
                            <FileText className="h-5 w-5" />
                        </span>
                        <div className="text-sm font-semibold text-ink-secondary">
                            {platform === "wechat_mp"
                                ? (hasMore ? t("articleSync.noMatchYet") : t("articleSync.noMatchingContent"))
                                : t("articleSync.platformEmpty")}
                        </div>
                        <div className="mt-1 max-w-xs text-caption font-medium leading-5 text-ink-faint">
                            {platform === "wechat_mp" ? t("articleSync.wechatFilterHint") : t("articleSync.platformEmptyHint")}
                        </div>
                    </div>
                ) : (
                    <ul className="divide-y divide-border-subtle">
                        {records.map((record) => {
                            const synced = record.postId !== null;
                            const kindLabel =
                                record.kind === "draft"
                                    ? t("articleSync.kindDraft")
                                    : t("articleSync.kindPublished");
                            return (
                                <li
                                    key={`${record.externalId}-${record.kind}`}
                                    className="flex flex-wrap items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-muted/40"
                                >
                                    <div className="min-w-0 flex-1">
                                        <div className="flex min-w-0 items-center gap-2">
                                            {record.url ? (
                                                <a
                                                    href={record.url}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="truncate text-body font-medium text-ink hover:underline"
                                                    title={record.title}
                                                >
                                                    {record.title}
                                                </a>
                                            ) : (
                                                <span
                                                    className="truncate text-body font-medium text-ink"
                                                    title={record.title}
                                                >
                                                    {record.title}
                                                </span>
                                            )}
                                            {synced ? (
                                                <span className="shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-micro font-medium text-brand-fg">
                                                    {t(
                                                        "articleSync.syncedFromSite",
                                                    )}
                                                </span>
                                            ) : null}
                                        </div>
                                        <div className="mt-1 flex flex-wrap items-center gap-2 text-micro text-ink-faint">
                                            <span
                                                className={
                                                    record.kind === "draft"
                                                        ? "rounded-full bg-warning-soft px-2 py-0.5 font-medium text-warning-fg"
                                                        : "rounded-full bg-success-soft px-2 py-0.5 font-medium text-success-fg"
                                                }
                                            >
                                                {record.status || kindLabel}
                                            </span>
                                            {platform === "wechat_mp" && record.articleType && (
                                                <span className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 font-medium text-ink-secondary">
                                                    {record.articleType === "news" ? <FileText size={13} /> : <Images size={13} />}
                                                    {record.articleType === "news" ? t("articleSync.articleType")
                                                        : record.articleType === "mixed" ? t("articleSync.mixedType") : t("articleSync.pictureType")}
                                                    {record.imageCount > 0 && t("articleSync.pictureCount", { count: record.imageCount })}
                                                </span>
                                            )}
                                            <span className="tabular-nums">
                                                {formatTime(record.publishedAt)}
                                            </span>
                                            {record.externalId ? (
                                                <span className="tabular-nums">
                                                    #{record.externalId}
                                                </span>
                                            ) : null}
                                        </div>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-1.5">
                                        {record.url ? (
                                            <a
                                                href={record.url}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-1 rounded-md border border-border-subtle px-2 py-1 text-micro font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
                                            >
                                                <ExternalLink className="h-3 w-3" />
                                                {t(
                                                    "articleSync.viewOnPlatform",
                                                )}
                                            </a>
                                        ) : null}
                                        {synced ? (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    onOpenPost(record.postId)
                                                }
                                                className="rounded-md border border-border-subtle px-2 py-1 text-micro font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
                                            >
                                                {t(
                                                    "articleSync.openLocalPost",
                                                )}
                                            </button>
                                        ) : null}
                                        {synced && onUnsync ? (
                                            <button
                                                type="button"
                                                title={t("articleSync.unsync")}
                                                aria-label={t("articleSync.unsync")}
                                                onClick={() => onUnsync(record)}
                                                className="rounded-md p-1 text-ink-faint transition-colors hover:bg-danger-soft hover:text-danger-fg"
                                            >
                                                <X className="h-3.5 w-3.5" />
                                            </button>
                                        ) : null}
                                        {!synced && onDeletePlatform ? (
                                            <button
                                                type="button"
                                                title={t(
                                                    "articleSync.deleteOnPlatform",
                                                )}
                                                aria-label={t(
                                                    "articleSync.deleteOnPlatform",
                                                )}
                                                onClick={() =>
                                                    onDeletePlatform(record)
                                                }
                                                className="rounded-md p-1 text-ink-faint transition-colors hover:bg-danger-soft hover:text-danger-fg"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        ) : null}
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}
                {hasMore ? (
                    <div className="flex justify-center border-t border-border-subtle px-4 py-3">
                        <Button
                            variant="ghost"
                            size="sm"
                            loading={loadingMore}
                            icon={loadingMore ? Loader2 : undefined}
                            onClick={onLoadMore}
                        >
                            {t("articleSync.loadMore")}
                        </Button>
                    </div>
                ) : null}
            </div>
        </section>
    );
};

PlatformArticleList.propTypes = {
    t: PropTypes.func.isRequired,
    platform: PropTypes.string.isRequired,
    records: PropTypes.array.isRequired,
    loading: PropTypes.bool.isRequired,
    loadingMore: PropTypes.bool,
    error: PropTypes.bool.isRequired,
    hasMore: PropTypes.bool,
    onLoadMore: PropTypes.func,
    onRefresh: PropTypes.func.isRequired,
    onOpenPost: PropTypes.func,
    onUnsync: PropTypes.func,
    onDeletePlatform: PropTypes.func,
};

export default PlatformArticleList;
