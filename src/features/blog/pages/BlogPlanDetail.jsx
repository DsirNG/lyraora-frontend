import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
    ArrowLeft,
    ChevronRight,
    Loader2,
    Pencil,
    Trash2,
    Zap,
} from "lucide-react";
import Pagination from "@shared/ui/navigation/Pagination";
import PageSkeleton from "@shared/ui/feedback/PageSkeleton";
import Button from "@shared/ui/primitives/Button";
import { PLAN_STATUS } from "../services/blogPlanService";
import { useToast } from "@shared/hooks/useToast";
import useBlogPlanDetail from "../hooks/useBlogPlanDetail";
import { usePlanActions } from "../hooks/usePlanActions";
import PlanStatusBadge from "../components/plans/PlanStatusBadge";
import PlanFormModal from "../components/plans/PlanFormModal";
import RunDetailModal from "../components/plans/RunDetailModal";

/**
 * 定时发文计划详情页：空间化摘要头 + 紧凑胶囊操作 + 执行记录表（点击行展开详情抽屉）
 */
const BlogPlanDetail = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const id = searchParams.get("planId");
    const toast = useToast();

    const [formOpen, setFormOpen] = useState(false);
    const [detailRun, setDetailRun] = useState(null);

    const {
        plan,
        loading,
        notFound,
        runs,
        runsTotal,
        runsPage,
        runsLoading,
        setRunsPage,
        loadPlan,
        loadRuns,
        runPageSize,
    } = useBlogPlanDetail({ id, t, toast });

    const actions = usePlanActions({
        onChanged: () => {
            loadPlan();
            loadRuns(runsPage);
        },
        t,
    });

    const infoCell = (label, value) => (
        <div className="min-w-0 px-4 py-3">
            <div className="text-micro text-ink-faint">{label}</div>
            <div className="mt-1 truncate text-caption font-medium tabular-nums text-ink">
                {value || "—"}
            </div>
        </div>
    );

    const runError = (run) =>
        run.errorMessage ||
        (run.reviewPass === false ? run.reviewReason : "") ||
        run.csdnErrorMessage ||
        run.juejinErrorMessage ||
        run.wechatMpErrorMessage;

    if (loading) return <PageSkeleton variant="detail" />;

    if (notFound || !plan) {
        return (
            <div className="mx-auto flex h-full w-full max-w-5xl flex-col items-center justify-center gap-4 px-4 py-16 text-center">
                <div className="text-body font-medium text-ink-muted">
                    {t("blogPlans.notFound")}
                </div>
                <Button
                    onClick={() => navigate("/app?view=plans")}
                    variant="outline"
                    size="sm"
                    className="rounded-full"
                >
                    {t("blogPlans.backToList")}
                </Button>
            </div>
        );
    }

    return (
        <div className="mx-auto flex h-full min-h-0 w-full max-w-7xl flex-col overflow-hidden px-4 pb-5 pt-2 sm:px-8 2xl:max-w-[1440px] 2xl:px-10 3xl:max-w-[1800px] 3xl:px-12">
            {/* Top Spatial Navigation & Action Header */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 pb-4">
                <div className="flex min-w-0 items-center gap-3">
                    <Button
                        onClick={() => navigate("/app?view=plans")}
                        variant="ghost"
                        size="sm"
                        icon={ArrowLeft}
                        className="rounded-full"
                    >
                        {t("blogPlans.backToList")}
                    </Button>
                    <span className="h-4 w-px bg-border-subtle" />
                    <PlanStatusBadge status={plan.status} />
                    {plan.runOnce ? (
                        <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-micro font-medium text-ink-secondary">
                            {t("blogPlans.oneShot")}
                        </span>
                    ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {(plan.status === PLAN_STATUS.ACTIVE ||
                        plan.status === PLAN_STATUS.PAUSED) && (
                        <>
                            {!plan.runOnce && (
                                <Button
                                    onClick={() => actions.trigger(plan)}
                                    disabled={
                                        !!actions.busyId ||
                                        plan.status === PLAN_STATUS.RUNNING
                                    }
                                    loading={actions.busyId === plan.id}
                                    variant="ink"
                                    size="sm"
                                    icon={Zap}
                                    className="rounded-full px-3.5"
                                >
                                    {t("blogPlans.triggerNow")}
                                </Button>
                            )}
                            {plan.status === PLAN_STATUS.ACTIVE ? (
                                <Button
                                    onClick={() => actions.pause(plan)}
                                    disabled={!!actions.busyId}
                                    variant="outline"
                                    size="sm"
                                    className="rounded-full"
                                >
                                    {t("blogPlans.pause")}
                                </Button>
                            ) : (
                                <Button
                                    onClick={() => actions.resume(plan)}
                                    disabled={!!actions.busyId}
                                    variant="outline"
                                    size="sm"
                                    className="rounded-full"
                                >
                                    {t("blogPlans.resume")}
                                </Button>
                            )}
                            {!plan.runOnce && (
                                <Button
                                    onClick={() => setFormOpen(true)}
                                    disabled={!!actions.busyId}
                                    variant="outline"
                                    size="sm"
                                    icon={Pencil}
                                    className="rounded-full"
                                >
                                    {t("blogPlans.edit")}
                                </Button>
                            )}
                        </>
                    )}
                    {plan.status !== PLAN_STATUS.RUNNING &&
                        plan.status !== PLAN_STATUS.CANCELLED &&
                        plan.status !== PLAN_STATUS.FINISHED &&
                        plan.status !== PLAN_STATUS.FAILED && (
                            <Button
                                onClick={() => actions.cancel(plan)}
                                disabled={!!actions.busyId}
                                variant="ghost"
                                size="sm"
                                className="rounded-full"
                            >
                                {t("blogPlans.cancel")}
                            </Button>
                        )}
                    {plan.status !== PLAN_STATUS.RUNNING && (
                        <Button
                            onClick={() => actions.remove(plan)}
                            disabled={!!actions.busyId}
                            variant="dangerOutline"
                            size="sm"
                            icon={Trash2}
                            className="rounded-full"
                        >
                            {t("blogPlans.delete")}
                        </Button>
                    )}
                </div>
            </div>

            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto pb-4">
                {/* Unified Plan Cockpit Strip */}
                <section className="overflow-hidden rounded-card border border-border bg-surface-elevated shadow-subtle">
                    <div className="border-b border-border-subtle px-5 py-4">
                        <div className="text-heading font-semibold tracking-tight text-ink">
                            {plan.topic}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-ink-muted">
                            <span className="font-mono tabular-nums">
                                {plan.triggerTimes?.length > 0
                                    ? plan.triggerTimes.join(" / ")
                                    : plan.triggerTime}{" "}
                                ({plan.timezone})
                            </span>
                            <span>·</span>
                            <span>
                                {t("blogPlans.syncCsdn")}:{" "}
                                {plan.syncCsdn
                                    ? t("blogPlans.yes")
                                    : t("blogPlans.no")}
                            </span>
                            <span>·</span>
                            <span>
                                {t("blogPlans.syncJuejin")}:{" "}
                                {plan.syncJuejin
                                    ? t("blogPlans.yes")
                                    : t("blogPlans.no")}
                            </span>
                            <span>·</span>
                            <span>
                                {t("blogPlans.syncWechatMp")}:{" "}
                                {plan.syncWechatMp
                                    ? t("blogPlans.yes")
                                    : t("blogPlans.no")}
                            </span>
                        </div>
                    </div>

                    <div className="grid divide-y divide-border-subtle sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                        {infoCell(
                            t("blogPlans.nextRun"),
                            plan.nextRunAt
                                ? new Date(plan.nextRunAt).toLocaleString()
                                : "—",
                        )}
                        {infoCell(
                            t("blogPlans.lastRunAt"),
                            plan.lastRunAt
                                ? new Date(plan.lastRunAt).toLocaleString()
                                : "—",
                        )}
                        {infoCell(t("blogPlans.audience"), plan.audience)}
                        {infoCell(t("blogPlans.tone"), plan.tone)}
                    </div>

                    {plan.errorMessage && (
                        <div className="border-t border-danger/20 bg-danger-soft px-5 py-2.5 text-caption text-danger-fg">
                            {t("blogPlans.lastError")}: {plan.errorMessage}
                        </div>
                    )}
                </section>

                {/* Run History Table */}
                <section className="space-y-3">
                    <div className="flex items-center justify-between">
                        <div className="text-title text-ink">
                            {t("blogPlans.runHistory")}
                        </div>
                        <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-micro font-medium tabular-nums text-ink-muted">
                            {t("blogPlans.totalRuns", { count: runsTotal })}
                        </span>
                    </div>

                    {runsLoading ? (
                        <PageSkeleton variant="table" compact />
                    ) : runs.length === 0 ? (
                        <div className="rounded-card border border-dashed border-border bg-surface/40 py-12 text-center text-caption text-ink-muted">
                            {t("blogPlans.noRuns")}
                        </div>
                    ) : (
                        <div className="overflow-hidden rounded-card border border-border bg-surface-elevated shadow-subtle">
                            <div className="overflow-x-auto">
                                <table className="w-full text-caption">
                                    <thead>
                                        <tr className="border-b border-border-subtle bg-surface text-left text-micro font-medium text-ink-muted">
                                            <th className="px-4 py-3 font-medium">
                                                {t("blogPlans.time")}
                                            </th>
                                            <th className="px-4 py-3 font-medium">
                                                {t("blogPlans.triggerType")}
                                            </th>
                                            <th className="px-4 py-3 font-medium">
                                                {t("blogPlans.status")}
                                            </th>
                                            <th className="px-4 py-3 font-medium">
                                                CSDN
                                            </th>
                                            <th className="px-4 py-3 font-medium">
                                                {t("blogPlans.juejin")}
                                            </th>
                                            <th className="px-4 py-3 font-medium">
                                                {t("profile.platformConnections.platforms.wechat_mp")}
                                            </th>
                                            <th className="px-4 py-3 font-medium">
                                                {t("blogPlans.result")}
                                            </th>
                                            <th className="w-10 px-3 py-3" />
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border-subtle">
                                        {runs.map((run) => {
                                            const error = runError(run);
                                            return (
                                                <tr
                                                    key={run.id}
                                                    onClick={() =>
                                                        setDetailRun(run)
                                                    }
                                                    className="cursor-pointer transition-colors hover:bg-surface-hover"
                                                >
                                                    <td className="whitespace-nowrap px-4 py-3 tabular-nums text-ink">
                                                        {run.scheduledAt
                                                            ? new Date(
                                                                  run.scheduledAt,
                                                              ).toLocaleString()
                                                            : "—"}
                                                    </td>
                                                    <td className="whitespace-nowrap px-4 py-3 text-ink-secondary">
                                                        {run.triggerType ===
                                                        "MANUAL"
                                                            ? t(
                                                                  "blogPlans.triggerManual",
                                                              )
                                                            : t(
                                                                  "blogPlans.triggerAuto",
                                                              )}
                                                    </td>
                                                    <td className="px-4 py-3 font-medium text-ink">
                                                        {t(
                                                            `blogPlans.runStatus.${run.status}`,
                                                        ) || run.status}
                                                    </td>
                                                    <td className="whitespace-nowrap px-4 py-3 text-ink-muted">
                                                        {run.csdnStatus || "—"}
                                                    </td>
                                                    <td className="whitespace-nowrap px-4 py-3 text-ink-muted">
                                                        {run.juejinStatus ||
                                                            "—"}
                                                    </td>
                                                    <td className="whitespace-nowrap px-4 py-3 text-ink-muted">
                                                        {run.wechatMpStatus ||
                                                            "—"}
                                                    </td>
                                                    <td
                                                        className="max-w-[14rem] px-4 py-3"
                                                        onClick={(e) =>
                                                            e.stopPropagation()
                                                        }
                                                    >
                                                        {run.localPostId ? (
                                                            <a
                                                                href="/app?view=articles"
                                                                className="font-medium text-ink hover:text-brand hover:underline underline-offset-4"
                                                            >
                                                                #
                                                                {
                                                                    run.localPostId
                                                                }
                                                            </a>
                                                        ) : error ? (
                                                            <span
                                                                className="line-clamp-1 text-danger-fg"
                                                                title={error}
                                                            >
                                                                {error}
                                                            </span>
                                                        ) : run.csdnUrl ? (
                                                            <a
                                                                href={
                                                                    run.csdnUrl
                                                                }
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="font-medium text-ink hover:text-brand hover:underline underline-offset-4"
                                                            >
                                                                CSDN
                                                            </a>
                                                        ) : run.juejinUrl ? (
                                                            <a
                                                                href={
                                                                    run.juejinUrl
                                                                }
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="font-medium text-ink hover:text-brand hover:underline underline-offset-4"
                                                            >
                                                                {t(
                                                                    "blogPlans.juejin",
                                                                )}
                                                            </a>
                                                        ) : (
                                                            "—"
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-3 text-right text-ink-faint">
                                                        <ChevronRight className="ml-auto h-4 w-4" />
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                            <Pagination
                                page={runsPage}
                                pageSize={runPageSize}
                                total={runsTotal}
                                onPageChange={setRunsPage}
                                className="!border-x-0 !border-b-0"
                            />
                        </div>
                    )}
                </section>
            </div>

            <PlanFormModal
                isOpen={formOpen}
                plan={plan}
                onClose={() => setFormOpen(false)}
                onSaved={() => {
                    loadPlan();
                    loadRuns(runsPage);
                }}
            />
            <RunDetailModal
                isOpen={!!detailRun}
                run={detailRun}
                onClose={() => setDetailRun(null)}
            />
        </div>
    );
};

export default BlogPlanDetail;
