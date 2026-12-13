import { mediaDownloadUrl } from "@shared/utils/mediaDownloadUrl";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronRight, ExternalLink } from "lucide-react";
import Button from "@shared/ui/primitives/Button";
import Drawer from "@shared/ui/overlays/Drawer";
import { formInputSmCls } from "@shared/ui/forms/formStyles";
import useIsMobile from "@shared/hooks/useIsMobile";
import { adminService } from "../services/adminService";
import { useAdminResource } from "../hooks/useAdminResource";
import {
    LoadError,
    OperationsHeader,
    PeriodSelect,
    StatusLabel,
} from "../components/OperationsUI";

const loader = (params, config) => adminService.generationTasks(params, config);
const parseMaybeJson = (value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    if (!trimmed) return value;
    try {
        return JSON.parse(trimmed);
    } catch {
        return value;
    }
};
const pretty = (value) =>
    JSON.stringify(parseMaybeJson(value) ?? null, null, 2);
const getOutcome = (record) => {
    const parsed = parseMaybeJson(record.outcome);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? parsed
        : {};
};
const getResult = (record) => {
    const outcome = getOutcome(record);
    const parsed = parseMaybeJson(outcome.result);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? parsed
        : {};
};
const getImages = (result) =>
    Array.isArray(result.images) ? result.images : result.url ? [result] : [];
const formatDuration = (ms) => {
    if (typeof ms !== "number" || !Number.isFinite(ms) || ms < 0) return null;
    if (ms < 1000) return `${Math.round(ms)}ms`;
    return `${(ms / 1000).toFixed(1)}s`;
};
const getFailureReason = (record) => {
    if (typeof record.errorMessage === "string" && record.errorMessage.trim()) {
        return record.errorMessage.trim();
    }
    const outcome = getOutcome(record);
    if (typeof outcome.error === "string" && outcome.error.trim()) {
        return outcome.error.trim();
    }
    const result = getResult(record);
    if (typeof result.error === "string" && result.error.trim()) {
        return result.error.trim();
    }
    return null;
};
const getRecordStatus = (record) => {
    const canonical =
        typeof record.status === "string" ? record.status.toUpperCase() : "";
    if (["SUCCEEDED", "FAILED", "CANCELLED", "RUNNING"].includes(canonical)) {
        return canonical;
    }
    if (getFailureReason(record) || getResult(record).ok === false) {
        return "FAILED";
    }
    return getImages(getResult(record)).length ? "SUCCEEDED" : "RUNNING";
};

export default function AdminGenerationTasksPage() {
    const { t, i18n } = useTranslation();
    const [search, setSearch] = useSearchParams();
    const [days, setDays] = useState(30);
    const [page, setPage] = useState(1);
    const size = 20;
    const [selectedRecord, setSelectedRecord] = useState(null);
    const [activePayloadTab, setActivePayloadTab] = useState("request");
    const isMobile = useIsMobile(768);
    const userId = search.get("userId") || "";
    const params = useMemo(
        () => ({ days, page, size, ...(userId ? { userId } : {}) }),
        [days, page, size, userId],
    );
    const { data, loading, error, reload } = useAdminResource(loader, params);
    const records = data?.records || [];
    const totalPages = Math.max(1, Math.ceil((data?.total || 0) / size));
    const when = (value) =>
        value ? new Date(value).toLocaleString(i18n.language) : "—";

    const inspected = useMemo(() => {
        if (!selectedRecord) return null;
        const status = getRecordStatus(selectedRecord);
        const failureReason = getFailureReason(selectedRecord);
        const parsedRequest = parseMaybeJson(selectedRecord.request);
        const requestObj =
            parsedRequest &&
            typeof parsedRequest === "object" &&
            !Array.isArray(parsedRequest)
                ? parsedRequest
                : null;
        const result = getResult(selectedRecord);
        const hasResultFields = Object.keys(result).length > 0;
        const images = getImages(result);
        const outcome = getOutcome(selectedRecord);
        const traces = Array.isArray(selectedRecord.httpTrace)
            ? selectedRecord.httpTrace
            : [];
        const upstreamRequests =
            result.images
                ?.map((image) => image.upstreamRequest)
                .filter(Boolean) ||
            (result.upstreamRequest ? [result.upstreamRequest] : []);
        const upstreamResponses =
            result.images
                ?.map((image) => image.upstreamResponse)
                .filter(Boolean) ||
            (result.upstreamResponse ? [result.upstreamResponse] : []);
        const unwrapSingle = (items) => (items.length === 1 ? items[0] : items);

        const requestContent =
            parsedRequest !== null && parsedRequest !== undefined
                ? parsedRequest
                : {
                      status,
                      tool: selectedRecord.tool || "image_generate",
                      requestedCount: selectedRecord.requestedCount ?? 1,
                      invocationId: selectedRecord.invocationId || null,
                      note: t("admin.ops.legacyRequestUnavailable"),
                  };

        const upstreamRequestContent = upstreamRequests.length
            ? unwrapSingle(upstreamRequests)
            : {
                  status,
                  tool: selectedRecord.tool || "image_generate",
                  ...(requestObj?.model
                      ? { requestedModel: requestObj.model }
                      : {}),
                  ...(requestObj?.aspect_ratio
                      ? { aspectRatio: requestObj.aspect_ratio }
                      : {}),
                  ...(requestObj?.output_format
                      ? { outputFormat: requestObj.output_format }
                      : {}),
                  ...(requestObj?.image_source
                      ? { imageSource: requestObj.image_source }
                      : {}),
                  ...(requestObj?.asset_id
                      ? { sourceAssetId: requestObj.asset_id }
                      : {}),
                  ...(failureReason ? { error: failureReason } : {}),
              };

        const upstreamResponseContent = upstreamResponses.length
            ? unwrapSingle(upstreamResponses)
            : Object.keys(outcome).length > 0 && !hasResultFields
              ? {
                    status,
                    ...outcome,
                    ...(selectedRecord.startedAt
                        ? { startedAt: selectedRecord.startedAt }
                        : {}),
                    ...(selectedRecord.completedAt
                        ? { completedAt: selectedRecord.completedAt }
                        : {}),
                    ...(selectedRecord.durationMs !== undefined &&
                    selectedRecord.durationMs !== null
                        ? { durationMs: selectedRecord.durationMs }
                        : {}),
                }
              : {
                    status,
                    ...(failureReason ? { error: failureReason } : {}),
                    startedAt:
                        selectedRecord.startedAt ||
                        selectedRecord.createdAt ||
                        null,
                    completedAt: selectedRecord.completedAt || null,
                    durationMs: selectedRecord.durationMs ?? null,
                };

        const responseContent = hasResultFields
            ? {
                  status,
                  ...(selectedRecord.durationMs !== undefined &&
                  selectedRecord.durationMs !== null
                      ? { durationMs: selectedRecord.durationMs }
                      : {}),
                  ...result,
              }
            : {
                  ok: status === "SUCCEEDED",
                  status,
                  tool: selectedRecord.tool || "image_generate",
                  invocationId: selectedRecord.invocationId || null,
                  conversationId: selectedRecord.conversationId || null,
                  runVersion: selectedRecord.runVersion || null,
                  startedAt:
                      selectedRecord.startedAt ||
                      selectedRecord.createdAt ||
                      null,
                  completedAt: selectedRecord.completedAt || null,
                  durationMs: selectedRecord.durationMs ?? null,
                  ...(failureReason ? { error: failureReason } : {}),
              };

        return {
            status,
            failureReason,
            durationLabel: formatDuration(selectedRecord.durationMs),
            result,
            images,
            tabs: [
                {
                    key: "request",
                    label: t("admin.ops.requestParams"),
                    content: requestContent,
                },
                {
                    key: "upstreamRequest",
                    label: t("admin.ops.upstreamRequest"),
                    content: traces.length
                        ? traces.map(({ index, request, sourceUrl }) => ({
                              index,
                              request,
                              platformSourceUrl: sourceUrl,
                          }))
                        : upstreamRequestContent,
                    legacy: !traces.length,
                    sources: [
                        ...new Set(
                            traces
                                .map((row) => row.sourceUrl)
                                .filter(
                                    (url) =>
                                        typeof url === "string" &&
                                        url.startsWith(
                                            "https://api.xiaodongding.dpdns.org/api/public/blog/media/",
                                        ),
                                ),
                        ),
                    ],
                },
                {
                    key: "upstreamResponse",
                    label: t("admin.ops.upstreamResponse"),
                    content: traces.length
                        ? {
                              attempts: traces.map(({ index, response }) => ({
                                  index,
                                  ...response,
                              })),
                              summary: upstreamResponseContent,
                          }
                        : upstreamResponseContent,
                },
                {
                    key: "response",
                    label: t("admin.ops.responseResult"),
                    content: responseContent,
                },
            ],
        };
    }, [selectedRecord, t]);

    const currentTabData =
        inspected?.tabs.find((tab) => tab.key === activePayloadTab) ||
        inspected?.tabs[0];

    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col">
            <OperationsHeader
                title={t("admin.ops.generationTasks")}
                description={t("admin.ops.generationTasksHint")}
                reload={reload}
                loading={loading}
            >
                <label className="text-caption text-ink-muted">
                    <span className="sr-only">{t("admin.ops.userFilter")}</span>
                    <input
                        aria-label={t("admin.ops.userFilter")}
                        type="number"
                        min="1"
                        placeholder={t("admin.ops.userFilter")}
                        className={`${formInputSmCls} w-36`}
                        value={userId}
                        onChange={(event) => {
                            const next = new URLSearchParams(search);
                            if (event.target.value)
                                next.set("userId", event.target.value);
                            else next.delete("userId");
                            setSearch(next, { replace: true });
                            setPage(1);
                        }}
                    />
                </label>
                <PeriodSelect
                    days={days}
                    onChange={(value) => {
                        setDays(value);
                        setPage(1);
                    }}
                />
            </OperationsHeader>
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-4 sm:p-6">
                {error ? <LoadError reload={reload} /> : null}
                <div className="shrink-0 text-caption tabular-nums text-ink-muted">
                    {t("admin.ops.generationTaskTotal", {
                        count: data?.total || 0,
                    })}
                </div>
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-card border border-border bg-surface-elevated shadow-subtle">
                    <div className="min-h-0 flex-1 overflow-auto">
                        {isMobile ? (
                            <div className="divide-y divide-border-subtle">
                                {!loading && records.length === 0 ? (
                                    <div className="px-4 py-12 text-center text-caption text-ink-muted">
                                        {t("admin.ops.empty")}
                                    </div>
                                ) : null}
                                {records.map((record) => {
                                    const active =
                                        selectedRecord?.id === record.id;
                                    const status = getRecordStatus(record);
                                    const reason = getFailureReason(record);
                                    const duration = formatDuration(
                                        record.durationMs,
                                    );
                                    return (
                                        <article
                                            key={record.id}
                                            onClick={() => {
                                                setSelectedRecord(record);
                                                setActivePayloadTab("request");
                                            }}
                                            className={`cursor-pointer px-4 py-3.5 transition-colors active:bg-surface-hover ${
                                                active ? "bg-surface-muted" : ""
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="flex min-w-0 items-center gap-2">
                                                    <span className="font-mono text-caption font-semibold tabular-nums text-ink">
                                                        #{record.id}
                                                    </span>
                                                    <span className="truncate rounded-md bg-surface-muted px-1.5 py-0.5 font-mono text-micro text-ink-secondary">
                                                        {record.tool ||
                                                            "image_generate"}
                                                    </span>
                                                </div>
                                                <div className="flex shrink-0 items-center gap-1.5">
                                                    <StatusLabel
                                                        value={status}
                                                    />
                                                    <ChevronRight className="h-4 w-4 text-ink-faint" />
                                                </div>
                                            </div>
                                            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-micro text-ink-muted">
                                                <div className="flex items-center gap-2">
                                                    {record.userId ? (
                                                        <Link
                                                            className="font-medium text-ink-secondary hover:text-brand hover:underline"
                                                            to={`/admin/users/${record.userId}`}
                                                            onClick={(event) =>
                                                                event.stopPropagation()
                                                            }
                                                        >
                                                            {t(
                                                                "admin.ops.user",
                                                            )}{" "}
                                                            #{record.userId}
                                                        </Link>
                                                    ) : null}
                                                    {duration ? (
                                                        <span className="tabular-nums text-ink-faint">
                                                            {duration}
                                                        </span>
                                                    ) : null}
                                                </div>
                                                <span className="tabular-nums text-ink-faint">
                                                    {when(record.createdAt)}
                                                </span>
                                            </div>
                                            {reason ? (
                                                <div className="mt-2 line-clamp-2 rounded-lg bg-danger-soft/50 px-2.5 py-1.5 text-micro text-danger-fg">
                                                    {reason}
                                                </div>
                                            ) : null}
                                        </article>
                                    );
                                })}
                            </div>
                        ) : (
                            <table className="w-full min-w-[780px] text-left text-caption">
                                <thead className="sticky top-0 z-10 border-b border-border bg-surface text-micro font-medium text-ink-muted">
                                    <tr>
                                        <th className="px-4 py-3 font-medium">
                                            {t("admin.ops.recordId")}
                                        </th>
                                        <th className="px-4 py-3 font-medium">
                                            {t("admin.ops.user")}
                                        </th>
                                        <th className="px-4 py-3 font-medium">
                                            {t("admin.ops.kind")}
                                        </th>
                                        <th className="px-4 py-3 font-medium">
                                            {t("admin.ops.state")}
                                        </th>
                                        <th className="px-4 py-3 font-medium">
                                            {t("admin.ops.createdAt")}
                                        </th>
                                        <th className="w-10 px-3 py-3" />
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border-subtle">
                                    {!loading && records.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan="6"
                                                className="px-4 py-12 text-center text-ink-muted"
                                            >
                                                {t("admin.ops.empty")}
                                            </td>
                                        </tr>
                                    ) : null}
                                    {records.map((record) => {
                                        const active =
                                            selectedRecord?.id === record.id;
                                        return (
                                            <tr
                                                key={record.id}
                                                className={`cursor-pointer transition-colors hover:bg-surface-hover ${
                                                    active
                                                        ? "bg-surface-muted"
                                                        : ""
                                                }`}
                                                onClick={() => {
                                                    setSelectedRecord(record);
                                                    setActivePayloadTab(
                                                        "request",
                                                    );
                                                }}
                                            >
                                                <td className="px-4 py-3 font-mono font-medium tabular-nums text-ink">
                                                    #{record.id}
                                                </td>
                                                <td
                                                    className="px-4 py-3"
                                                    onClick={(event) =>
                                                        event.stopPropagation()
                                                    }
                                                >
                                                    {record.userId ? (
                                                        <Link
                                                            className="font-medium text-ink transition-colors hover:text-brand hover:underline underline-offset-4"
                                                            to={`/admin/users/${record.userId}`}
                                                        >
                                                            #{record.userId}
                                                        </Link>
                                                    ) : (
                                                        "—"
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 font-mono text-micro text-ink-secondary">
                                                    {record.tool ||
                                                        "image_generate"}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <StatusLabel
                                                        value={getRecordStatus(
                                                            record,
                                                        )}
                                                    />
                                                </td>
                                                <td className="px-4 py-3 tabular-nums text-ink-muted">
                                                    {when(record.createdAt)}
                                                </td>
                                                <td className="px-3 py-3 text-right text-ink-faint">
                                                    <ChevronRight className="ml-auto h-4 w-4" />
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        )}
                    </div>
                    <div className="flex shrink-0 items-center justify-between border-t border-border-subtle bg-surface px-4 py-3 text-caption">
                        <span className="tabular-nums text-ink-muted">
                            {t("admin.ops.pageInfo", {
                                page,
                                pages: totalPages,
                            })}
                        </span>
                        <div className="flex gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={page <= 1 || loading}
                                onClick={() => setPage((value) => value - 1)}
                            >
                                {t("admin.ops.previousPage")}
                            </Button>
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={page >= totalPages || loading}
                                onClick={() => setPage((value) => value + 1)}
                            >
                                {t("admin.ops.nextPage")}
                            </Button>
                        </div>
                    </div>
                </div>
            </div>

            <Drawer
                isOpen={Boolean(selectedRecord)}
                onClose={() => setSelectedRecord(null)}
                title={
                    selectedRecord
                        ? `#${selectedRecord.id} · ${selectedRecord.tool || "image_generate"}`
                        : ""
                }
                subtitle={
                    selectedRecord ? when(selectedRecord.createdAt) : undefined
                }
                width="max-w-2xl"
                footer={
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSelectedRecord(null)}
                    >
                        {t("common.close")}
                    </Button>
                }
            >
                {selectedRecord && inspected ? (
                    <div className="space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border-subtle bg-surface px-3.5 py-2.5 text-caption">
                            <div className="flex flex-wrap items-center gap-2.5">
                                <StatusLabel value={inspected.status} />
                                {selectedRecord.userId ? (
                                    <Link
                                        className="font-medium text-ink transition-colors hover:text-brand hover:underline underline-offset-4"
                                        to={`/admin/users/${selectedRecord.userId}`}
                                    >
                                        {t("admin.ops.user")} #
                                        {selectedRecord.userId}
                                    </Link>
                                ) : null}
                                {selectedRecord.conversationId ? (
                                    <Link
                                        className="font-medium text-ink-secondary transition-colors hover:text-brand hover:underline underline-offset-4"
                                        to={`/admin/agent-conversations?id=${selectedRecord.conversationId}&section=invocations`}
                                    >
                                        {t("admin.ops.conversationRef", {
                                            id: selectedRecord.conversationId,
                                            version:
                                                selectedRecord.runVersion ?? 1,
                                        })}
                                    </Link>
                                ) : null}
                            </div>
                            <div className="flex items-center gap-2.5">
                                {inspected.durationLabel ? (
                                    <span className="tabular-nums text-micro text-ink-muted">
                                        {t("admin.ops.taskDuration", {
                                            duration: inspected.durationLabel,
                                        })}
                                    </span>
                                ) : null}
                                <span className="font-mono text-micro text-ink-faint">
                                    {selectedRecord.tool || "image_generate"}
                                </span>
                            </div>
                        </div>

                        {inspected.failureReason ? (
                            <div className="rounded-control border border-danger/25 bg-danger-soft/60 px-3.5 py-2.5 text-caption text-danger-fg">
                                <div className="text-micro font-semibold">
                                    {t("admin.ops.failureReason")}
                                </div>
                                <div className="mt-1 break-words">
                                    {inspected.failureReason}
                                </div>
                            </div>
                        ) : null}

                        {inspected.images.length > 0 && (
                            <section className="space-y-2.5">
                                <h3 className="text-caption font-semibold text-ink">
                                    {t("admin.ops.generatedImages", {
                                        count: inspected.images.length,
                                    })}
                                </h3>
                                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                                    {inspected.images.map((image, index) =>
                                        image.url ? (
                                            <a
                                                key={
                                                    image.assetId ||
                                                    image.url ||
                                                    index
                                                }
                                                href={image.url}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="group overflow-hidden rounded-card border border-border bg-surface transition-colors hover:border-border-strong"
                                            >
                                                <img
                                                    src={image.url}
                                                    alt={
                                                        image.title ||
                                                        `${t("admin.ops.generatedImage")} ${index + 1}`
                                                    }
                                                    loading="lazy"
                                                    className="aspect-square w-full object-cover"
                                                />
                                                <div className="flex items-center justify-between gap-1 px-2.5 py-2 text-micro text-ink-secondary">
                                                    <span className="truncate">
                                                        {image.title ||
                                                            `${t("admin.ops.generatedImage")} ${index + 1}`}
                                                    </span>
                                                    <ExternalLink className="h-3 w-3 shrink-0 opacity-60 group-hover:opacity-100" />
                                                </div>
                                            </a>
                                        ) : null,
                                    )}
                                </div>
                            </section>
                        )}

                        <section className="space-y-3">
                            <div className="no-scrollbar flex flex-nowrap gap-1 overflow-x-auto scroll-smooth rounded-control bg-surface-muted p-1 sm:flex-wrap sm:overflow-visible">
                                {inspected.tabs.map((tab) => {
                                    const active =
                                        currentTabData?.key === tab.key;
                                    return (
                                        <button
                                            key={tab.key}
                                            type="button"
                                            onClick={() =>
                                                setActivePayloadTab(tab.key)
                                            }
                                            className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-menu-item px-3 py-1.5 text-micro font-medium transition-colors sm:min-h-0 ${
                                                active
                                                    ? "bg-surface-elevated text-ink shadow-subtle"
                                                    : "text-ink-muted hover:text-ink"
                                            }`}
                                        >
                                            {tab.label}
                                        </button>
                                    );
                                })}
                            </div>
                            {currentTabData?.legacy && (
                                <p className="text-caption text-ink-secondary">
                                    {t("admin.ops.traceLegacy")}
                                </p>
                            )}
                            {currentTabData?.sources?.map((url) => (
                                <div
                                    key={url}
                                    className="flex items-center gap-3"
                                >
                                    <a
                                        href={url}
                                        target="_blank"
                                        rel="noreferrer"
                                    >
                                        <img
                                            src={url}
                                            className="max-h-40 max-w-44 rounded-control"
                                            alt={t("admin.ops.sourceImage")}
                                        />
                                    </a>
                                    <a
                                        className="underline"
                                        href={mediaDownloadUrl(url)}
                                        download
                                    >
                                        {t("admin.ops.sourceImage")}
                                    </a>
                                </div>
                            ))}
                            <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap break-words rounded-card border border-border bg-surface p-3.5 font-mono text-micro leading-relaxed text-ink-secondary">
                                {pretty(currentTabData?.content)}
                            </pre>
                        </section>
                    </div>
                ) : null}
            </Drawer>
        </div>
    );
}
