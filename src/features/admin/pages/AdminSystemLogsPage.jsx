import React, { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
    Check,
    Copy,
    Eye,
    ScrollText,
    Search,
    Trash2,
} from "lucide-react";
import { twMerge } from "@shared/ui/utils/cn";
import { isRequestCancelled } from "@api";
import { useToast } from "@shared/hooks/useToast";
import DataTable from "@shared/ui/data-display/DataTable";
import CustomSelect from "@shared/ui/forms/CustomSelect";
import { formInputSmCls } from "@shared/ui/forms/formStyles";
import ConfirmModal from "@shared/ui/overlays/ConfirmModal";
import Drawer from "@shared/ui/overlays/Drawer";
import Button from "@shared/ui/primitives/Button";
import { adminService } from "../services/adminService";
import { OperationsHeader } from "../components/OperationsUI";

const SERVICE_OPTIONS = [
    "all",
    "core",
    "agent",
    "payment",
    "platform-integration",
    "content-automation",
    "bloghtml-preview",
    "sms",
    "gateway",
];

const HOURS_OPTIONS = [1, 6, 24, 168];

const STATUS_GROUP_OPTIONS = ["all", "5xx", "4xx", "slow"];

const SLOW_MS = 1500;

function formatTimestamp(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleString(undefined, {
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
    });
}

function statusBadgeClass(status, level) {
    if (status >= 500 || level === "ERROR") {
        return "bg-danger-subtle text-danger ring-1 ring-danger/25";
    }
    if (status >= 400 || level === "WARN") {
        return "bg-warning-subtle text-warning ring-1 ring-warning/25";
    }
    return "bg-surface-muted text-ink-secondary ring-1 ring-border-subtle";
}

function methodBadgeClass(method) {
    switch (method) {
        case "POST":
            return "bg-brand/10 text-brand";
        case "PUT":
        case "PATCH":
            return "bg-warning-subtle text-warning";
        case "DELETE":
            return "bg-danger-subtle text-danger";
        default:
            return "bg-surface-muted text-ink-secondary";
    }
}

const AdminSystemLogsPage = () => {
    const { t } = useTranslation();
    const toast = useToast();

    const [archive, setArchive] = useState(false);
    const [isolated, setIsolated] = useState(false);
    const [hours, setHours] = useState(24);
    const [service, setService] = useState("all");
    const [statusGroup, setStatusGroup] = useState("all");
    const [keyword, setKeyword] = useState("");
    const [debouncedKeyword, setDebouncedKeyword] = useState("");
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);

    const [records, setRecords] = useState([]);
    const [total, setTotal] = useState(0);
    const [summary, setSummary] = useState({
        total: 0,
        errorCount: 0,
        warnCount: 0,
        slowCount: 0,
    });
    const [loading, setLoading] = useState(true);
    const [selectedLog, setSelectedLog] = useState(null);
    const [copiedTrace, setCopiedTrace] = useState(false);
    const [clearOpen, setClearOpen] = useState(false);
    const [clearing, setClearing] = useState(false);

    const requestRef = useRef(null);

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedKeyword(keyword.trim());
            setPage(1);
        }, 300);
        return () => clearTimeout(timer);
    }, [keyword]);

    const loadLogs = useCallback(async () => {
        requestRef.current?.abort();
        const controller = new AbortController();
        requestRef.current = controller;
        try {
            setLoading(true);
            const data = await adminService.getSystemLogs(
                {
                    page,
                    source: archive ? "legacy" : undefined,
                    size: pageSize,
                    hours,
                    service: service === "all" ? undefined : service,
                    statusGroup: statusGroup === "all" ? undefined : statusGroup,
                    keyword: debouncedKeyword || undefined,
                },
                { _silent: true, signal: controller.signal },
            );
            if (controller.signal.aborted) return;
            if (!archive) setIsolated(data?.source === "admin" && data?.sampled === true);
            setRecords(Array.isArray(data?.records) ? data.records : []);
            setTotal(Number(data?.total) || 0);
            setSummary({
                total: Number(data?.summary?.total) || 0,
                errorCount: Number(data?.summary?.errorCount) || 0,
                warnCount: Number(data?.summary?.warnCount) || 0,
                slowCount: Number(data?.summary?.slowCount) || 0,
            });
        } catch (error) {
            if (controller.signal.aborted || isRequestCancelled(error)) return;
            toast.error(error?.message || t("admin.systemLogs.loadFailed"));
        } finally {
            if (!controller.signal.aborted) setLoading(false);
        }
    }, [archive, page, pageSize, hours, service, statusGroup, debouncedKeyword, toast, t]);

    useEffect(() => {
        loadLogs();
        return () => requestRef.current?.abort();
    }, [loadLogs]);

    const switchSource = () => {
        requestRef.current?.abort();
        setClearOpen(false);
        setSelectedLog(null);
        setRecords([]);
        setTotal(0);
        setSummary({ total: 0, errorCount: 0, warnCount: 0, slowCount: 0 });
        setPage(1);
        setArchive((previous) => !previous);
    };

    const handleClearLogs = async () => {
        if (clearing || archive || !isolated) return;
        try {
            setClearing(true);
            await adminService.clearSystemLogs({ source: "admin" });
            toast.success(t("admin.systemLogs.cleared"));
            setClearOpen(false);
            setSelectedLog(null);
            if (page === 1) await loadLogs();
            else setPage(1);
        } catch {
            // HTTP layer displays error toast
        } finally {
            setClearing(false);
        }
    };

    const handleCopyTrace = async (value) => {
        if (!value || !navigator?.clipboard?.writeText) return;
        try {
            await navigator.clipboard.writeText(value);
            setCopiedTrace(true);
            toast.success(t("admin.systemLogs.traceCopied"));
            setTimeout(() => setCopiedTrace(false), 1800);
        } catch {
            // Ignore clipboard denial
        }
    };

    const summaryCards = [
        {
            key: "all",
            label: t("admin.systemLogs.summaryTotal"),
            value: summary.total,
            tone: "text-ink",
        },
        {
            key: "5xx",
            label: t("admin.systemLogs.summary5xx"),
            value: summary.errorCount,
            tone: summary.errorCount > 0 ? "text-danger" : "text-ink",
        },
        {
            key: "4xx",
            label: t("admin.systemLogs.summary4xx"),
            value: summary.warnCount,
            tone: summary.warnCount > 0 ? "text-warning" : "text-ink",
        },
        {
            key: "slow",
            label: t("admin.systemLogs.summarySlow"),
            value: summary.slowCount,
            tone: summary.slowCount > 0 ? "text-brand" : "text-ink",
        },
    ];

    const columns = [
        {
            key: "occurredAt",
            title: t("admin.systemLogs.colTime"),
            width: "13%",
            render: (row) => (
                <span className="font-mono text-micro tabular-nums text-ink-secondary">
                    {formatTimestamp(row.occurredAt)}
                </span>
            ),
        },
        {
            key: "status",
            title: t("admin.systemLogs.colStatus"),
            width: "10%",
            render: (row) => (
                <div className="flex items-center gap-1.5">
                    <span
                        className={`inline-flex items-center rounded-md px-1.5 py-0.5 font-mono text-micro font-semibold tabular-nums ${statusBadgeClass(row.status, row.level)}`}
                    >
                        {row.status}
                    </span>
                    <span className="text-micro font-medium text-ink-faint">
                        {row.level}
                    </span>
                </div>
            ),
        },
        {
            key: "service",
            title: t("admin.systemLogs.colService"),
            width: "11%",
            render: (row) => (
                <span className="inline-flex max-w-full truncate rounded-md bg-surface-muted px-2 py-0.5 font-mono text-micro text-ink-secondary">
                    {row.service}
                </span>
            ),
        },
        {
            key: "path",
            title: t("admin.systemLogs.colRequest"),
            width: "28%",
            render: (row) => (
                <div className="flex min-w-0 items-center gap-1.5">
                    <span
                        className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-micro font-semibold ${methodBadgeClass(row.method)}`}
                    >
                        {row.method}
                    </span>
                    <span
                        className="truncate font-mono text-micro text-ink"
                        title={row.path}
                    >
                        {row.path}
                    </span>
                </div>
            ),
        },
        {
            key: "latencyMs",
            title: t("admin.systemLogs.colLatency"),
            width: "9%",
            align: "right",
            render: (row) => {
                const ms = Math.round(Number(row.latencyMs) || 0);
                return (
                    <span
                        className={`font-mono text-micro tabular-nums ${
                            ms >= SLOW_MS
                                ? "font-semibold text-warning"
                                : "text-ink-secondary"
                        }`}
                    >
                        {ms} ms
                    </span>
                );
            },
        },
        {
            key: "userId",
            title: t("admin.systemLogs.colUser"),
            width: "8%",
            render: (row) => (
                <span className="font-mono text-micro tabular-nums text-ink-muted">
                    {row.userId ? `#${row.userId}` : "—"}
                </span>
            ),
        },
        {
            key: "message",
            title: t("admin.systemLogs.colMessage"),
            width: "15%",
            render: (row) => (
                <span
                    className="block truncate text-micro text-ink-secondary"
                    title={row.message || ""}
                >
                    {row.message || "—"}
                </span>
            ),
        },
        {
            key: "actions",
            title: t("admin.systemLogs.colActions"),
            width: "6%",
            align: "right",
            sticky: "right",
            render: (row) => (
                <Button
                    variant="ghost"
                    size="xs"
                    icon={Eye}
                    onClick={() => {
                        setCopiedTrace(false);
                        setSelectedLog(row);
                    }}
                    aria-label={t("admin.systemLogs.viewDetail")}
                >
                    {t("admin.systemLogs.detailBtn")}
                </Button>
            ),
        },
    ];

    return (
        <div className="flex h-full min-h-0 min-w-0 w-full flex-col overflow-hidden">
            <OperationsHeader
                title={t("admin.systemLogs.title")}
                description={t(archive
                    ? "admin.systemLogs.archiveSubtitle"
                    : isolated ? "admin.systemLogs.sampleSubtitle" : "admin.systemLogs.subtitle")}
                reload={loadLogs}
                loading={loading}
                subbar={
                    <div className="flex flex-col gap-3">
                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                            {summaryCards.map((card) => {
                                const active = statusGroup === card.key;
                                return (
                                    <button
                                        key={card.key}
                                        type="button"
                                        onClick={() => {
                                            setStatusGroup(card.key);
                                            setPage(1);
                                        }}
                                        className={`flex flex-col items-start rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                                            active
                                                ? "border-brand/50 bg-surface-elevated shadow-subtle"
                                                : "border-border-subtle bg-surface hover:border-border hover:bg-surface-elevated"
                                        }`}
                                    >
                                        <span className="text-micro text-ink-muted">
                                            {card.label}
                                        </span>
                                        <span
                                            className={`mt-1 text-title font-semibold tabular-nums ${card.tone}`}
                                        >
                                            {card.value}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <div className="w-32">
                                <CustomSelect
                                    size="sm"
                                    value={String(hours)}
                                    onChange={(val) => {
                                        setHours(Number(val));
                                        setPage(1);
                                    }}
                                    options={HOURS_OPTIONS.map((h) => ({
                                        value: String(h),
                                        label: t(`admin.systemLogs.range.${h}`),
                                    }))}
                                />
                            </div>
                            <div className="w-44">
                                <CustomSelect
                                    size="sm"
                                    value={service}
                                    onChange={(val) => {
                                        setService(val);
                                        setPage(1);
                                    }}
                                    options={SERVICE_OPTIONS.map((svc) => ({
                                        value: svc,
                                        label:
                                            svc === "all"
                                                ? t("admin.systemLogs.allServices")
                                                : svc,
                                    }))}
                                />
                            </div>
                            <div className="w-36">
                                <CustomSelect
                                    size="sm"
                                    value={statusGroup}
                                    onChange={(val) => {
                                        setStatusGroup(val);
                                        setPage(1);
                                    }}
                                    options={STATUS_GROUP_OPTIONS.map((group) => ({
                                        value: group,
                                        label: t(`admin.systemLogs.group.${group}`),
                                    }))}
                                />
                            </div>
                            <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
                                <Search
                                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint"
                                    aria-hidden="true"
                                />
                                <input
                                    value={keyword}
                                    maxLength={80}
                                    onChange={(e) => setKeyword(e.target.value)}
                                    placeholder={t(
                                        "admin.systemLogs.keywordPlaceholder",
                                    )}
                                    className={twMerge(
                                        formInputSmCls,
                                        "w-full rounded-control pl-8",
                                    )}
                                />
                            </div>
                            <div className="ml-auto flex flex-wrap items-center gap-2">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={clearing}
                                    onClick={switchSource}
                                >
                                    {t(archive ? "admin.systemLogs.backToLive" : "admin.systemLogs.showArchive")}
                                </Button>
                                {!archive && isolated && (
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        icon={Trash2}
                                        disabled={loading || summary.total === 0}
                                        onClick={() => setClearOpen(true)}
                                    >
                                        {t("admin.systemLogs.clearBtn")}
                                    </Button>
                                )}
                            </div>
                        </div>
                    </div>
                }
            />

            <div className="flex min-h-0 flex-1 flex-col p-4 sm:p-6">
                <DataTable
                    columns={columns}
                    rows={records}
                    loading={loading}
                    emptyTitle={t("admin.systemLogs.empty")}
                    emptyHint={t("admin.systemLogs.emptyHint")}
                    emptyIcon={ScrollText}
                    minWidth="1040px"
                    page={page}
                    pageSize={pageSize}
                    total={total}
                    onPageChange={setPage}
                    onPageSizeChange={(nextSize) => {
                        setPageSize(nextSize);
                        setPage(1);
                    }}
                />
            </div>

            <Drawer
                isOpen={Boolean(selectedLog)}
                onClose={() => setSelectedLog(null)}
                side="right"
                width="max-w-lg"
                title={t("admin.systemLogs.drawerTitle")}
                description={
                    selectedLog
                        ? `${selectedLog.method} ${selectedLog.path}`
                        : ""
                }
            >
                {selectedLog ? (
                    <div className="flex flex-col gap-4">
                        <div className="grid grid-cols-2 gap-3 rounded-xl border border-border-subtle bg-surface p-3.5">
                            <div>
                                <div className="text-micro text-ink-faint">
                                    {t("admin.systemLogs.colStatus")}
                                </div>
                                <div className="mt-1 flex items-center gap-1.5">
                                    <span
                                        className={`inline-flex rounded-md px-1.5 py-0.5 font-mono text-micro font-semibold ${statusBadgeClass(selectedLog.status, selectedLog.level)}`}
                                    >
                                        {selectedLog.status}
                                    </span>
                                    <span className="text-caption font-medium text-ink">
                                        {selectedLog.level}
                                    </span>
                                </div>
                            </div>
                            <div>
                                <div className="text-micro text-ink-faint">
                                    {t("admin.systemLogs.colLatency")}
                                </div>
                                <div className="mt-1 font-mono text-caption font-semibold tabular-nums text-ink">
                                    {Math.round(Number(selectedLog.latencyMs) || 0)} ms
                                </div>
                            </div>
                            <div>
                                <div className="text-micro text-ink-faint">
                                    {t("admin.systemLogs.colService")}
                                </div>
                                <div className="mt-1 font-mono text-caption text-ink">
                                    {selectedLog.service}
                                </div>
                            </div>
                            <div>
                                <div className="text-micro text-ink-faint">
                                    {t("admin.systemLogs.colTime")}
                                </div>
                                <div className="mt-1 font-mono text-micro tabular-nums text-ink-secondary">
                                    {selectedLog.occurredAt}
                                </div>
                            </div>
                            <div>
                                <div className="text-micro text-ink-faint">
                                    {t("admin.systemLogs.colUser")}
                                </div>
                                <div className="mt-1 font-mono text-caption text-ink">
                                    {selectedLog.userId ? `#${selectedLog.userId}` : "—"}
                                </div>
                            </div>
                            <div>
                                <div className="text-micro text-ink-faint">
                                    {t("admin.systemLogs.fieldClientIp")}
                                </div>
                                <div className="mt-1 font-mono text-caption text-ink">
                                    {selectedLog.clientIp || "—"}
                                </div>
                            </div>
                        </div>

                        <div className="flex flex-col gap-2.5 rounded-xl border border-border-subtle bg-surface p-3.5">
                            <div>
                                <div className="text-micro text-ink-faint">
                                    {t("admin.systemLogs.fieldRoutePattern")}
                                </div>
                                <div className="mt-1 break-all font-mono text-micro text-ink">
                                    {selectedLog.routePattern}
                                </div>
                            </div>
                            <div>
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-micro text-ink-faint">
                                        {t("admin.systemLogs.fieldTraceId")}
                                    </span>
                                    {selectedLog.traceId && selectedLog.traceId !== "-" ? (
                                        <Button
                                            variant="ghost"
                                            size="xs"
                                            icon={copiedTrace ? Check : Copy}
                                            onClick={() =>
                                                handleCopyTrace(selectedLog.traceId)
                                            }
                                        >
                                            {copiedTrace
                                                ? t("admin.systemLogs.copied")
                                                : t("admin.systemLogs.copy")}
                                        </Button>
                                    ) : null}
                                </div>
                                <div className="mt-1 break-all font-mono text-micro text-ink">
                                    {selectedLog.traceId || "—"}
                                </div>
                            </div>
                            <div>
                                <div className="text-micro text-ink-faint">
                                    {t("admin.systemLogs.fieldRequestId")}
                                </div>
                                <div className="mt-1 break-all font-mono text-micro text-ink-secondary">
                                    {selectedLog.requestId || "—"}
                                </div>
                            </div>
                            <div>
                                <div className="text-micro text-ink-faint">
                                    {t("admin.systemLogs.fieldUserAgent")}
                                </div>
                                <div className="mt-1 break-all font-mono text-micro text-ink-secondary">
                                    {selectedLog.userAgent || "—"}
                                </div>
                            </div>
                        </div>

                        <div className="rounded-xl border border-border-subtle bg-surface p-3.5">
                            <div className="text-micro text-ink-faint">
                                {t("admin.systemLogs.colMessage")}
                            </div>
                            <div className="mt-1.5 whitespace-pre-wrap break-words font-mono text-micro leading-relaxed text-ink">
                                {selectedLog.message || t("admin.systemLogs.noMessage")}
                            </div>
                        </div>
                    </div>
                ) : null}
            </Drawer>

            <ConfirmModal
                isOpen={clearOpen}
                onClose={() => setClearOpen(false)}
                onConfirm={handleClearLogs}
                title={t("admin.systemLogs.clearConfirmTitle")}
                message={t("admin.systemLogs.clearConfirmMessage")}
                confirmText={t("admin.systemLogs.clearConfirmBtn")}
                variant="danger"
                loading={clearing}
            />
        </div>
    );
};

export default AdminSystemLogsPage;
