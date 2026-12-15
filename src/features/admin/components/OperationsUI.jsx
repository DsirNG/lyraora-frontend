import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { motion, useReducedMotion } from "framer-motion";
import { RefreshCw } from "lucide-react";
import Button from "@shared/ui/primitives/Button";
import CustomSelect from "@shared/ui/forms/CustomSelect";

const TAB_SPRING = {
    type: "spring",
    stiffness: 520,
    damping: 38,
    mass: 0.75,
};

export function AdminTabs({
    tabs,
    value,
    onChange,
    layoutId = "admin-tabs",
    className = "",
}) {
    const reduceMotion = useReducedMotion();
    const tabRefs = useRef(new Map());

    useEffect(() => {
        const activeEl = tabRefs.current.get(value);
        if (typeof activeEl?.scrollIntoView === "function") {
            activeEl.scrollIntoView({
                behavior: reduceMotion ? "auto" : "smooth",
                block: "nearest",
                inline: "center",
            });
        }
    }, [value, reduceMotion]);

    return (
        <div
            role="tablist"
            className={`no-scrollbar inline-flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto scroll-smooth rounded-xl border border-border-subtle bg-surface p-1 sm:flex-wrap sm:overflow-visible ${className}`}
        >
            {tabs.map((tab) => {
                const active = tab.value === value;
                const Icon = tab.icon;
                return (
                    <button
                        key={tab.value}
                        ref={(node) => {
                            if (node) tabRefs.current.set(tab.value, node);
                            else tabRefs.current.delete(tab.value);
                        }}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => onChange(tab.value)}
                        className={`relative inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-caption font-medium transition-colors duration-150 sm:min-h-0 ${
                            active
                                ? "text-ink"
                                : "text-ink-muted hover:text-ink"
                        }`}
                    >
                        {active ? (
                            <motion.span
                                layoutId={layoutId}
                                aria-hidden="true"
                                transition={
                                    reduceMotion ? { duration: 0 } : TAB_SPRING
                                }
                                className="pointer-events-none absolute inset-0 rounded-lg bg-surface-elevated shadow-subtle ring-1 ring-border-subtle"
                            />
                        ) : null}
                        {Icon ? (
                            <Icon
                                className="relative z-10 h-3.5 w-3.5 shrink-0"
                                aria-hidden="true"
                            />
                        ) : null}
                        <span className="relative z-10 whitespace-nowrap">
                            {tab.label}
                        </span>
                        {tab.badge !== undefined && tab.badge !== null ? (
                            <span className="relative z-10 rounded-full bg-surface-muted px-1.5 py-0.5 text-micro tabular-nums text-ink-muted">
                                {tab.badge}
                            </span>
                        ) : null}
                    </button>
                );
            })}
        </div>
    );
}

export function OperationsHeader({
    title,
    description,
    children,
    subbar,
    reload,
    loading,
}) {
    const { t } = useTranslation();
    return (
        <div className="shrink-0 border-b border-border-subtle bg-canvas px-4 py-4 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                    <div className="text-heading font-semibold tracking-tight text-ink">
                        {title}
                    </div>
                    {description ? (
                        <div className="mt-1 text-caption text-ink-muted">
                            {description}
                        </div>
                    ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {children}
                    {reload && (
                        <Button
                            variant="outline"
                            size="sm"
                            icon={RefreshCw}
                            loading={loading}
                            onClick={reload}
                        >
                            {t("admin.ops.refresh")}
                        </Button>
                    )}
                </div>
            </div>
            {subbar ? <div className="mt-3.5">{subbar}</div> : null}
        </div>
    );
}

export function PeriodSelect({ days, onChange }) {
    const { t } = useTranslation();
    return (
        <div className="w-40">
            <CustomSelect
                size="sm"
                value={String(days)}
                onChange={(value) => onChange(Number(value))}
                placeholder={t("admin.ops.period")}
                options={[1, 7, 30, 90].map((value) => ({
                    value: String(value),
                    label: t("admin.ops.days", { count: value }),
                }))}
            />
        </div>
    );
}

export function MetricStrip({
    children,
    cols = "sm:grid-cols-3",
    flush = false,
    className = "",
}) {
    return (
        <div
            className={`grid divide-y divide-border-subtle sm:divide-x sm:divide-y-0 ${
                flush
                    ? "border-b border-border-subtle bg-canvas"
                    : "overflow-hidden rounded-card border border-border bg-surface-elevated shadow-subtle"
            } ${cols} ${className}`}
        >
            {children}
        </div>
    );
}

export function Metric({
    label,
    value,
    hint,
    to,
    format = "number",
    borderless = false,
}) {
    const { t, i18n } = useTranslation();
    const display =
        value === null || value === undefined
            ? t("admin.ops.unavailable")
            : new Intl.NumberFormat(
                  i18n.language,
                  format === "points" ? { maximumFractionDigits: 3 } : {},
              ).format(format === "points" ? value / 1000 : value);
    return (
        <div
            className={
                borderless
                    ? "min-w-0 px-4 py-3.5 transition-colors duration-150 hover:bg-surface-hover/40 sm:px-5 sm:py-4"
                    : "min-w-0 rounded-card border border-border bg-surface-elevated p-4 shadow-subtle transition-colors duration-150 hover:border-border-strong"
            }
        >
            <div className="text-caption font-medium text-ink-muted">
                {label}
            </div>
            <div className="mt-1.5 break-words text-display tabular-nums text-ink">
                {display}
            </div>
            {hint && (
                <div className="mt-1 text-micro text-ink-faint">{hint}</div>
            )}
            {to}
        </div>
    );
}

export function LoadError({ reload }) {
    const { t } = useTranslation();
    return (
        <div
            role="alert"
            className="rounded-card border border-danger/30 bg-danger-soft p-4 text-caption text-danger-fg"
        >
            <div>{t("admin.ops.loadFailed")}</div>
            <Button
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={reload}
            >
                {t("admin.ops.retry")}
            </Button>
        </div>
    );
}

export function StatusLabel({ value }) {
    const { t } = useTranslation();
    const known = [
        "QUEUED",
        "PENDING",
        "ACCEPTED",
        "FAILED",
        "UNKNOWN",
        "SUCCEEDED",
        "SENT",
        "SENDING",
        "RUNNING",
        "WAITING_APPROVAL",
        "CANCELLED",
        "PAID",
        "DELIVERED",
        "CLOSED",
        "REFUND_PENDING",
        "REFUNDED",
        "PAUSED",
        "CREATED",
        "COMPLETED",
        "GENERATING",
    ];
    const status = String(value || "UNKNOWN").toUpperCase();
    const color = ["FAILED", "UNKNOWN"].includes(status)
        ? "bg-danger-soft text-danger-fg"
        : [
                "ACCEPTED",
                "SUCCEEDED",
                "SENT",
                "DELIVERED",
                "COMPLETED",
                "PAID",
            ].includes(status)
          ? "bg-success-soft text-success-fg"
          : ["RUNNING", "SENDING", "GENERATING"].includes(status)
            ? "bg-brand-soft text-brand-fg"
            : "bg-surface-muted text-ink-muted";
    return (
        <span
            className={`inline-flex rounded-full px-2 py-0.5 text-micro font-medium ${color}`}
        >
            {known.includes(status) ? t(`admin.ops.status.${status}`) : value}
        </span>
    );
}

export function TrendChart({
    title,
    rows,
    field,
    points = false,
    borderless = false,
    headerExtra = null,
}) {
    const { t, i18n } = useTranslation();
    const [hoveredRow, setHoveredRow] = useState(null);
    const max = Math.max(1, ...rows.map((row) => Number(row[field]) || 0));
    const total = rows.reduce((sum, row) => sum + Number(row[field] || 0), 0);
    const format = (value) =>
        new Intl.NumberFormat(i18n.language, {
            maximumFractionDigits: 3,
        }).format(points ? value / 1000 : value);

    return (
        <section
            className={
                borderless
                    ? "min-w-0 p-4 sm:p-6"
                    : "min-w-0 rounded-card border border-border bg-surface-elevated p-4 shadow-subtle sm:p-5"
            }
        >
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-baseline gap-2.5">
                    <div className="text-title text-ink">{title}</div>
                    <span className="text-caption font-medium tabular-nums text-ink-muted">
                        {format(total)}
                    </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {hoveredRow ? (
                        <span className="rounded-md bg-surface-muted px-2 py-0.5 text-micro font-medium tabular-nums text-ink">
                            {hoveredRow.day} · {format(hoveredRow[field] || 0)}
                        </span>
                    ) : null}
                    {headerExtra}
                </div>
            </div>
            <div
                className="mt-6 flex h-52 items-end gap-1"
                role="img"
                aria-label={t("admin.ops.trendDescription", {
                    title,
                    total: format(total),
                })}
                onMouseLeave={() => setHoveredRow(null)}
            >
                {rows.map((row) => {
                    const active = hoveredRow?.day === row.day;
                    return (
                        <div
                            key={row.day}
                            className="flex h-full min-w-0 flex-1 items-end"
                            title={`${row.day}: ${format(row[field] || 0)}`}
                            onMouseEnter={() => setHoveredRow(row)}
                        >
                            <div
                                className={`w-full rounded-t transition-colors duration-150 ${
                                    active
                                        ? "bg-brand"
                                        : "bg-ink-muted/30 hover:bg-brand/80"
                                }`}
                                style={{
                                    height: `${Math.max(2, (100 * (Number(row[field]) || 0)) / max)}%`,
                                }}
                            />
                        </div>
                    );
                })}
            </div>
            <div className="mt-2.5 flex justify-between text-micro tabular-nums text-ink-faint">
                <span>{rows[0]?.day}</span>
                <span>{rows.at(-1)?.day}</span>
            </div>
            <details className="mt-4 text-caption text-ink-muted">
                <summary className="cursor-pointer transition-colors hover:text-ink">
                    {t("admin.ops.viewData")}
                </summary>
                <div className="mt-2 max-h-48 overflow-auto">
                    <table className="w-full text-left">
                        <thead>
                            <tr className="border-b border-border-subtle text-micro text-ink-faint">
                                <th className="py-1.5 font-medium">
                                    {t("admin.ops.date")}
                                </th>
                                <th className="py-1.5 font-medium">{title}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row) => (
                                <tr
                                    key={row.day}
                                    className="border-b border-border-subtle last:border-b-0"
                                >
                                    <td className="py-1.5 tabular-nums">
                                        {row.day}
                                    </td>
                                    <td className="py-1.5 tabular-nums">
                                        {format(row[field] || 0)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </details>
        </section>
    );
}
