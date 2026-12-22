import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import {
    AlertCircle,
    Ban,
    CalendarClock,
    Clock,
    Eye,
    LayoutGrid,
    LayoutList,
    Pause,
    Pencil,
    Play,
    Plus,
    RefreshCw,
    SlidersHorizontal,
    Sparkles,
    Trash2,
    X,
    Zap,
} from "lucide-react";
import DataTable from "@shared/ui/data-display/DataTable";
import PageSkeleton from "@shared/ui/feedback/PageSkeleton";
import Pagination from "@shared/ui/navigation/Pagination";
import RowActionsMenu from "@shared/ui/overlays/RowActionsMenu";
import { blogPlanService, PLAN_STATUS } from "../services/blogPlanService";
import useBlogPlans from "../hooks/useBlogPlans";
import { usePlanActions } from "../hooks/usePlanActions";
import PlanStatusBadge from "../components/plans/PlanStatusBadge";
import PlanFormModal from "../components/plans/PlanFormModal";
import PlanAiGenerateModal from "../components/plans/PlanAiGenerateModal";
import PlanSeriesList from "../components/plans/PlanSeriesList";
import EditorialCover from "../components/EditorialCover";
import {
    CollectionViewControls,
    InfiniteLoadFooter,
    readStoredPreference,
    writeStoredPreference,
} from "../components/CollectionViewControls";
import Button from "@shared/ui/primitives/Button";
import useIsMobile from "@shared/hooks/useIsMobile";

const PLANS_VIEW_MODE_KEY = "dinqor.plans.viewMode";
const PLANS_LOAD_MODE_KEY = "dinqor.plans.loadMode";

/**
 * 定时发文计划：支持列表/网格视图 + 滚动加载/分页切换 + 默认艺术字封面
 */
const BlogPlans = ({
    islandExpanded = false,
    onToggleIslandExpanded,
    filterSlotEl = null,
    actionSlotEl = null,
}) => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const hasIslandShell = Boolean(onToggleIslandExpanded && actionSlotEl);
    const [formOpen, setFormOpen] = useState(false);
    const [aiOpen, setAiOpen] = useState(false);
    const [editingPlan, setEditingPlan] = useState(null);
    const [series, setSeries] = useState([]);
    const [editingSeries, setEditingSeries] = useState(null);
    const [viewMode, setViewMode] = useState(() =>
        readStoredPreference(PLANS_VIEW_MODE_KEY, ["list", "grid"], "list"),
    );
    const [loadMode, setLoadMode] = useState(() =>
        readStoredPreference(
            PLANS_LOAD_MODE_KEY,
            ["infinite", "pagination"],
            "infinite",
        ),
    );
    const isMobile = useIsMobile(768);
    const effectiveViewMode = isMobile ? "grid" : viewMode;
    const scrollContainerRef = useRef(null);

    const loadSeries = useCallback(async () => {
        try {
            setSeries((await blogPlanService.listSeries()) || []);
        } catch {
            setSeries([]);
        }
    }, []);
    useEffect(() => {
        loadSeries();
    }, [loadSeries]);

    const {
        plans,
        loadError,
        total,
        loading,
        loadingMore,
        hasMore,
        page,
        pageSize,
        setPage,
        setPageSize,
        loadMore,
        reloadFromStart,
    } = useBlogPlans({ loadMode });

    const handleViewModeChange = useCallback((nextMode) => {
        setViewMode(nextMode);
        writeStoredPreference(PLANS_VIEW_MODE_KEY, nextMode);
    }, []);

    const handleLoadModeChange = useCallback(
        (nextMode) => {
            setLoadMode(nextMode);
            writeStoredPreference(PLANS_LOAD_MODE_KEY, nextMode);
            setPage(1);
        },
        [setPage],
    );

    const actions = usePlanActions({ onChanged: reloadFromStart, t });
    const refreshPlansAndSeries = async () =>
        Promise.all([reloadFromStart(), loadSeries()]);

    const openCreate = () => {
        setEditingPlan(null);
        setFormOpen(true);
    };
    const openEdit = (plan) => {
        setEditingPlan(plan);
        setFormOpen(true);
    };
    const openDetail = (plan) =>
        navigate(`/creator?tab=plans&planId=${plan.id}`);

    const buildPlanActions = (plan) => {
        const items = [];
        if (
            plan.status === PLAN_STATUS.ACTIVE ||
            plan.status === PLAN_STATUS.PAUSED
        ) {
            if (!plan.runOnce) {
                items.push({
                    key: "trigger",
                    label: t("blogPlans.triggerNow"),
                    icon: Zap,
                    disabled:
                        !!actions.busyId || plan.status === PLAN_STATUS.RUNNING,
                    loading: actions.busyId === plan.id,
                    loadingLabel: t("blogPlans.triggerNow"),
                    onClick: () => actions.trigger(plan),
                });
            }
            items.push(
                plan.status === PLAN_STATUS.ACTIVE
                    ? {
                          key: "pause",
                          label: t("blogPlans.pause"),
                          icon: Pause,
                          disabled: !!actions.busyId,
                          onClick: () => actions.pause(plan),
                      }
                    : {
                          key: "resume",
                          label: t("blogPlans.resume"),
                          icon: Play,
                          disabled: !!actions.busyId,
                          onClick: () => actions.resume(plan),
                      },
            );
            if (!plan.runOnce) {
                items.push({
                    key: "edit",
                    label: t("blogPlans.edit"),
                    icon: Pencil,
                    disabled: !!actions.busyId,
                    onClick: () => openEdit(plan),
                });
            }
        }
        if (
            plan.status !== PLAN_STATUS.RUNNING &&
            plan.status !== PLAN_STATUS.CANCELLED &&
            plan.status !== PLAN_STATUS.FINISHED &&
            plan.status !== PLAN_STATUS.FAILED
        ) {
            items.push({
                key: "cancel",
                label: t("blogPlans.cancel"),
                icon: Ban,
                disabled: !!actions.busyId,
                onClick: () => actions.cancel(plan),
            });
        }
        if (plan.status !== PLAN_STATUS.RUNNING) {
            items.push({
                key: "delete",
                label: t("blogPlans.delete"),
                icon: Trash2,
                danger: true,
                disabled: !!actions.busyId,
                onClick: () => actions.remove(plan),
            });
        }
        items.push({
            key: "detail",
            label: t("blogPlans.detail"),
            icon: Eye,
            onClick: () => openDetail(plan),
        });
        return items;
    };

    const isInfinite = loadMode === "infinite";
    const infiniteFooter = isInfinite ? (
        <InfiniteLoadFooter
            hasMore={hasMore}
            loadingMore={loadingMore}
            loadedCount={plans.length}
            total={total}
            onLoadMore={loadMore}
            scrollRootRef={scrollContainerRef}
            t={t}
        />
    ) : null;

    const columns = [
        {
            key: "topic",
            title: t("contentLibrary.topic"),
            width: "38%",
            render: (plan) => {
                const mainTag = plan.runOnce
                    ? t("blogPlans.oneShot")
                    : t(
                          plan.scheduleType === "WEEKLY"
                              ? "blogPlans.typeWeekly"
                              : "blogPlans.typeDaily",
                      );
                const secondaryTag =
                    plan.autoPublish === false
                        ? t("blog.saveDraft")
                        : t("blog.publishNow");

                return (
                    <div className="flex min-w-0 items-center gap-3 py-0.5">
                        <EditorialCover
                            coverImage={plan.coverImage}
                            title={plan.topic}
                            seed={plan.id}
                            variant="thumb"
                        />
                        <div className="min-w-0 flex-1">
                            <div
                                className="truncate text-body font-medium text-ink"
                                title={plan.topic}
                            >
                                {plan.topic}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-micro">
                                <span className="rounded-full bg-surface-muted px-2 py-0.5 font-medium text-ink-secondary">
                                    {mainTag}
                                </span>
                                <span className="text-ink-faint">
                                    {secondaryTag}
                                </span>
                            </div>
                        </div>
                    </div>
                );
            },
        },
        {
            key: "trigger",
            title: t("blogPlans.triggerTimeInfo", "每日触发时间 ⓘ"),
            width: "20%",
            render: (plan) => (
                <div className="min-w-0">
                    <span className="block truncate font-mono text-caption font-medium tabular-nums text-ink">
                        {plan.triggerTimes?.length > 0
                            ? plan.triggerTimes.join(" / ")
                            : plan.triggerTime}
                    </span>
                    <span className="mt-0.5 block truncate text-micro text-ink-muted">
                        {plan.timezone}
                    </span>
                </div>
            ),
        },
        {
            key: "nextRun",
            title: t("blogPlans.nextRun", "下次执行"),
            width: "22%",
            render: (plan) => (
                <div className="min-w-0">
                    <span
                        className="block truncate text-caption font-medium tabular-nums text-ink"
                        title={plan.nextRunAt}
                    >
                        {plan.nextRunAt
                            ? new Date(plan.nextRunAt).toLocaleString(
                                  undefined,
                                  { timeZone: plan.timezone || undefined },
                              )
                            : "—"}
                    </span>
                    <span className="mt-0.5 block truncate text-micro text-ink-faint">
                        {plan.timezone || ""}
                    </span>
                </div>
            ),
        },
        {
            key: "status",
            title: t("blogPlans.status", "状态"),
            width: "12%",
            render: (plan) => <PlanStatusBadge status={plan.status} />,
        },
        {
            key: "actions",
            title: t("blogPlans.actions", "操作"),
            width: "76px",
            sticky: "right",
            render: (plan) => (
                <div
                    className="flex justify-end"
                    onClick={(event) => event.stopPropagation()}
                >
                    <RowActionsMenu
                        align="right"
                        actions={buildPlanActions(plan)}
                    />
                </div>
            ),
        },
    ];

    const renderIslandFilterControls = () => (
        <>
            <span className="rounded-full bg-surface-muted/80 px-2.5 py-0.5 text-micro font-medium tabular-nums text-ink-muted">
                {t("contentLibrary.total", { count: total })}
            </span>
            <button
                type="button"
                onClick={() =>
                    handleViewModeChange(viewMode === "grid" ? "list" : "grid")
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
            <button
                type="button"
                onClick={() =>
                    handleLoadModeChange(
                        loadMode === "infinite" ? "pagination" : "infinite",
                    )
                }
                className="h-7 shrink-0 rounded-full border border-border-subtle bg-surface-elevated px-2.5 text-micro font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
            >
                {loadMode === "infinite"
                    ? t("contentLibrary.loadInfinite", "滚动加载")
                    : t("contentLibrary.loadPagination", "分页")}
            </button>
            <Button
                variant="outline"
                size="sm"
                icon={RefreshCw}
                loading={loading}
                onClick={refreshPlansAndSeries}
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
        <>
            <Button
                variant="outline"
                size="sm"
                icon={Sparkles}
                onClick={() => setAiOpen(true)}
                className="h-8 shrink-0 rounded-full px-3 font-medium"
            >
                {t("blogPlans.aiGenerate")}
            </Button>
            <Button
                variant="ink"
                size="sm"
                icon={Plus}
                onClick={openCreate}
                className="h-8 shrink-0 rounded-full px-3.5 font-medium"
            >
                {t("blogPlans.createCustom")}
            </Button>
        </>
    );

    return (
        <div className="mx-auto flex h-full min-h-0 w-full max-w-7xl flex-col overflow-hidden bg-canvas px-4 pb-5 pt-2 sm:px-8 2xl:max-w-[1440px] 2xl:px-10 3xl:max-w-[1800px] 3xl:px-12">
            {hasIslandShell && actionSlotEl
                ? createPortal(renderIslandHeaderActions(), actionSlotEl)
                : null}
            {hasIslandShell && islandExpanded && filterSlotEl
                ? createPortal(renderIslandFilterControls(), filterSlotEl)
                : null}

            <header
                className={`flex shrink-0 flex-wrap items-center justify-between gap-3 pb-4 pt-1 ${
                    hasIslandShell ? "md:hidden" : ""
                }`}
            >
                <span className="rounded-full bg-surface-muted/80 px-2.5 py-0.5 text-micro font-medium tabular-nums text-ink-muted">
                    {t("contentLibrary.total", { count: total })}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                    <CollectionViewControls
                        viewMode={viewMode}
                        onViewModeChange={handleViewModeChange}
                        loadMode={loadMode}
                        onLoadModeChange={handleLoadModeChange}
                        t={t}
                    />
                    <Button
                        variant="ghost"
                        size="sm"
                        icon={RefreshCw}
                        loading={loading}
                        onClick={refreshPlansAndSeries}
                        aria-label={t("contentLibrary.refresh")}
                        className="rounded-full"
                    />
                    <Button
                        variant="outline"
                        size="sm"
                        icon={Sparkles}
                        onClick={() => setAiOpen(true)}
                        className="rounded-full px-3.5"
                    >
                        {t("blogPlans.aiGenerate")}
                    </Button>
                    <Button
                        variant="ink"
                        size="sm"
                        icon={Plus}
                        onClick={openCreate}
                        className="rounded-full px-4"
                    >
                        {t("blogPlans.createCustom")}
                    </Button>
                </div>
            </header>

            <PlanSeriesList
                t={t}
                series={series}
                onEdit={(item) => {
                    setEditingSeries(item);
                    setAiOpen(true);
                }}
                onChanged={refreshPlansAndSeries}
            />

            <div className="flex min-h-0 flex-1 flex-col">
                {effectiveViewMode === "grid" ? (
                    <section className="isolate flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-card border border-border-subtle bg-surface-elevated shadow-subtle">
                        <div
                            ref={scrollContainerRef}
                            className="min-h-[220px] min-w-0 flex-1 overflow-y-auto p-4 sm:p-5"
                        >
                            {loading ? (
                                <PageSkeleton variant="cards" compact />
                            ) : loadError ? (
                                <div className="flex min-h-[220px] flex-col items-center justify-center px-6 text-center">
                                    <AlertCircle className="mb-2 h-7 w-7 text-danger" />
                                    <div className="text-xs font-bold text-danger-fg">
                                        {t("blogPlans.loadFailed")}
                                    </div>
                                    <Button
                                        onClick={reloadFromStart}
                                        variant="danger"
                                        size="sm"
                                        className="mt-3"
                                    >
                                        {t("contentLibrary.refresh")}
                                    </Button>
                                </div>
                            ) : plans.length === 0 ? (
                                <div className="flex min-h-[220px] flex-col items-center justify-center px-6 text-center">
                                    <span className="mb-3 grid h-11 w-11 place-items-center rounded-xl bg-surface text-ink-faint">
                                        <CalendarClock className="h-5 w-5" />
                                    </span>
                                    <div className="text-sm font-semibold text-ink-secondary">
                                        {t("blogPlans.empty")}
                                    </div>
                                    <div className="mt-1 max-w-xs text-caption font-medium leading-5 text-ink-faint">
                                        {t("blogPlans.emptyHint")}
                                    </div>
                                </div>
                            ) : (
                                <>
                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                                        {plans.map((plan) => {
                                            const mainTag = plan.runOnce
                                                ? t("blogPlans.oneShot")
                                                : t(
                                                      plan.scheduleType ===
                                                          "WEEKLY"
                                                          ? "blogPlans.typeWeekly"
                                                          : "blogPlans.typeDaily",
                                                  );
                                            const secondaryTag =
                                                plan.autoPublish === false
                                                    ? t("blog.saveDraft")
                                                    : t("blog.publishNow");
                                            const triggerText =
                                                plan.triggerTimes?.length > 0
                                                    ? plan.triggerTimes.join(
                                                          " / ",
                                                      )
                                                    : plan.triggerTime;
                                            return (
                                                <article
                                                    key={plan.id}
                                                    onClick={() =>
                                                        openDetail(plan)
                                                    }
                                                    className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-border-subtle bg-canvas transition-all duration-150 hover:border-border-strong hover:shadow-md"
                                                >
                                                    <EditorialCover
                                                        coverImage={
                                                            plan.coverImage
                                                        }
                                                        title={plan.topic}
                                                        seed={plan.id}
                                                        variant="card"
                                                        badge={mainTag}
                                                    />
                                                    <div className="flex flex-1 flex-col p-3.5">
                                                        <div className="flex items-start justify-between gap-2">
                                                            <h3 className="line-clamp-2 min-w-0 flex-1 text-body font-semibold leading-snug text-ink">
                                                                {plan.topic}
                                                            </h3>
                                                            <div
                                                                onClick={(e) =>
                                                                    e.stopPropagation()
                                                                }
                                                            >
                                                                <RowActionsMenu
                                                                    align="right"
                                                                    actions={buildPlanActions(
                                                                        plan,
                                                                    )}
                                                                    size="sm"
                                                                />
                                                            </div>
                                                        </div>
                                                        <div className="mt-2 flex items-center gap-1.5 font-mono text-micro tabular-nums text-ink-muted">
                                                            <Clock
                                                                className="h-3 w-3 shrink-0 text-ink-faint"
                                                                aria-hidden="true"
                                                            />
                                                            <span className="truncate">
                                                                {triggerText ||
                                                                    "—"}
                                                            </span>
                                                            {plan.timezone ? (
                                                                <span className="truncate text-ink-faint">
                                                                    ·{" "}
                                                                    {
                                                                        plan.timezone
                                                                    }
                                                                </span>
                                                            ) : null}
                                                        </div>
                                                        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
                                                            <div className="flex items-center gap-1.5">
                                                                <PlanStatusBadge
                                                                    status={
                                                                        plan.status
                                                                    }
                                                                />
                                                                <span className="text-micro text-ink-faint">
                                                                    {
                                                                        secondaryTag
                                                                    }
                                                                </span>
                                                            </div>
                                                            <span className="text-micro tabular-nums text-ink-faint">
                                                                {plan.nextRunAt
                                                                    ? new Date(
                                                                          plan.nextRunAt,
                                                                      ).toLocaleDateString()
                                                                    : "—"}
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
                                onPageChange={setPage}
                                onPageSizeChange={(size) => {
                                    setPageSize(size);
                                    setPage(1);
                                }}
                            />
                        ) : null}
                    </section>
                ) : (
                    <DataTable
                        columns={columns}
                        rows={plans}
                        onRowClick={openDetail}
                        scrollContainerRef={scrollContainerRef}
                        scrollFooter={infiniteFooter}
                        loading={loading}
                        error={loadError ? t("blogPlans.loadFailed") : ""}
                        onRetry={reloadFromStart}
                        onRetryLabel={t("contentLibrary.refresh")}
                        emptyTitle={t("blogPlans.empty")}
                        emptyHint={t("blogPlans.emptyHint")}
                        emptyIcon={CalendarClock}
                        minWidth="820px"
                        page={isInfinite ? undefined : page}
                        pageSize={isInfinite ? undefined : pageSize}
                        total={isInfinite ? undefined : total}
                        onPageChange={setPage}
                        onPageSizeChange={(size) => {
                            setPageSize(size);
                            setPage(1);
                        }}
                        paginationDisabled={loading}
                        className="bg-surface-elevated"
                    />
                )}
            </div>

            <PlanFormModal
                isOpen={formOpen}
                plan={editingPlan}
                onClose={() => setFormOpen(false)}
                onSaved={reloadFromStart}
            />
            <PlanAiGenerateModal
                isOpen={aiOpen}
                initialDraft={editingSeries}
                onClose={() => {
                    setAiOpen(false);
                    setEditingSeries(null);
                }}
                onSaved={refreshPlansAndSeries}
            />
        </div>
    );
};

export default BlogPlans;
