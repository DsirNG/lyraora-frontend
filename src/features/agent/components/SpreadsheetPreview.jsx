import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Search, X } from "lucide-react";
import { columnLetters } from "./spreadsheetParser";

export default function SpreadsheetPreview({ data }) {
    const { t } = useTranslation();
    const sheets = useMemo(
        () => (Array.isArray(data?.sheets) ? data.sheets : []),
        [data],
    );
    const [sheetIndex, setSheetIndex] = useState(0);
    const [query, setQuery] = useState("");

    const safeIndex = sheetIndex < sheets.length ? sheetIndex : 0;
    const sheet = sheets[safeIndex];
    const trimmedQuery = query.trim().toLowerCase();
    const isFiltering = trimmedQuery.length > 0;

    const visibleRows = useMemo(() => {
        if (!sheet) return [];
        if (!isFiltering) {
            return sheet.rows.map((cells, idx) => ({ rowNumber: idx + 1, cells }));
        }
        const matched = [];
        for (let idx = 0; idx < sheet.rows.length; idx += 1) {
            const cells = sheet.rows[idx];
            if (idx === 0 || cells.some((cell) => cell.text.toLowerCase().includes(trimmedQuery))) {
                matched.push({ rowNumber: idx + 1, cells });
            }
        }
        return matched;
    }, [sheet, isFiltering, trimmedQuery]);

    if (!sheet) {
        return (
            <div className="p-4 text-body text-ink-muted">
                {t("attachmentPreview.spreadsheet.empty")}
            </div>
        );
    }

    const colIndices = Array.from({ length: sheet.colCount }, (_, idx) => idx);
    const hasMeta =
        sheet.totalRows > 0 ||
        sheet.truncatedRows ||
        sheet.truncatedCols ||
        sheet.unresolvedFormulas > 0;

    return (
        <div className="flex h-full min-h-0 flex-col bg-canvas text-ink">
            <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-surface/60 px-3 py-2">
                <div className="relative flex min-w-[160px] flex-1 items-center sm:max-w-xs">
                    <Search
                        size={14}
                        aria-hidden="true"
                        className="pointer-events-none absolute left-2.5 text-ink-faint"
                    />
                    <input
                        type="text"
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder={t("attachmentPreview.spreadsheet.searchPlaceholder")}
                        aria-label={t("attachmentPreview.spreadsheet.searchPlaceholder")}
                        className="h-8 w-full rounded-lg border border-border bg-canvas pl-8 pr-7 text-caption text-ink placeholder:text-ink-faint focus:border-border-strong focus:outline-none"
                    />
                    {query ? (
                        <button
                            type="button"
                            onClick={() => setQuery("")}
                            aria-label={t("attachmentPreview.spreadsheet.clearSearch")}
                            className="absolute right-1.5 rounded p-0.5 text-ink-faint hover:bg-surface-hover hover:text-ink"
                        >
                            <X size={13} />
                        </button>
                    ) : null}
                </div>
                {hasMeta ? (
                    <div className="ml-auto flex flex-wrap items-center gap-2 text-micro text-ink-muted">
                        <span>
                            {t("attachmentPreview.spreadsheet.stats", {
                                rows: isFiltering ? Math.max(0, visibleRows.length - (sheet.rows.length > 0 ? 1 : 0)) : sheet.totalRows,
                                cols: sheet.totalCols,
                            })}
                        </span>
                        {sheet.truncatedRows || sheet.truncatedCols ? (
                            <span className="rounded bg-warning-soft px-1.5 py-0.5 text-warning-fg">
                                {t("attachmentPreview.spreadsheet.truncated", {
                                    rows: sheet.rows.length,
                                    cols: sheet.colCount,
                                })}
                            </span>
                        ) : null}
                        {sheet.unresolvedFormulas > 0 ? (
                            <span className="rounded bg-surface-muted px-1.5 py-0.5 text-ink-muted">
                                {t("attachmentPreview.spreadsheet.formulaNotice", {
                                    count: sheet.unresolvedFormulas,
                                })}
                            </span>
                        ) : null}
                    </div>
                ) : null}
            </div>

            <div className="min-h-0 flex-1 overflow-auto bg-canvas">
                {sheet.rows.length === 0 || sheet.colCount === 0 ? (
                    <div className="p-4 text-body text-ink-muted">
                        {t("attachmentPreview.spreadsheet.empty")}
                    </div>
                ) : (
                    <table className="w-max min-w-full border-collapse text-caption">
                        <thead className="sticky top-0 z-20">
                            <tr className="bg-surface">
                                <th className="sticky left-0 z-30 w-11 min-w-[44px] border-b border-r border-border bg-surface px-1.5 py-1 text-center text-micro font-medium text-ink-faint">
                                    #
                                </th>
                                {colIndices.map((cIdx) => (
                                    <th
                                        key={cIdx}
                                        style={
                                            sheet.colWidths[cIdx]
                                                ? { minWidth: `${sheet.colWidths[cIdx]}px` }
                                                : { minWidth: "88px" }
                                        }
                                        className="border-b border-r border-border bg-surface px-2.5 py-1 text-center text-micro font-medium text-ink-muted"
                                    >
                                        {columnLetters(cIdx)}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {visibleRows.map(({ rowNumber, cells }) => {
                                const rIdx = rowNumber - 1;
                                const isFirstRow = rIdx === 0;
                                return (
                                    <tr key={rowNumber} className="group">
                                        <td
                                            className={`sticky left-0 z-10 border-b border-r border-border bg-surface px-1.5 py-1.5 text-center text-micro tabular-nums text-ink-faint ${
                                                isFirstRow ? "font-semibold" : ""
                                            }`}
                                        >
                                            {rowNumber}
                                        </td>
                                        {cells.map((cell, cIdx) => {
                                            if (!isFiltering && sheet.mergedHidden.has(`${rIdx}:${cIdx}`)) {
                                                return null;
                                            }
                                            const span = !isFiltering
                                                ? sheet.mergeSpans.get(`${rIdx}:${cIdx}`)
                                                : undefined;
                                            const customStyle = {};
                                            if (cell.fill) {
                                                customStyle.backgroundColor = cell.fill;
                                                customStyle.color = cell.fillIsDark
                                                    ? "#FFFFFF"
                                                    : cell.textColor || "#111827";
                                            } else if (cell.textColor) {
                                                // Only apply explicit non-black colors so dark mode text stays readable.
                                                const normalized = cell.textColor.toUpperCase();
                                                if (normalized !== "#000000" && normalized !== "#111111") {
                                                    customStyle.color = cell.textColor;
                                                }
                                            }
                                            if (sheet.colWidths[cIdx] && !span?.colSpan) {
                                                customStyle.maxWidth = `${Math.max(sheet.colWidths[cIdx], 180)}px`;
                                            }
                                            const alignCls =
                                                cell.align === "center"
                                                    ? "text-center"
                                                    : cell.align === "right"
                                                      ? "text-right"
                                                      : "text-left";
                                            const titleText = cell.formula
                                                ? cell.unresolvedFormula
                                                    ? t("attachmentPreview.spreadsheet.formulaTooltip", {
                                                          formula: cell.formula,
                                                      })
                                                    : `${cell.text} (${cell.formula})`
                                                : cell.text.length > 48
                                                  ? cell.text
                                                  : undefined;

                                            return (
                                                <td
                                                    key={cIdx}
                                                    rowSpan={span?.rowSpan}
                                                    colSpan={span?.colSpan}
                                                    style={customStyle}
                                                    title={titleText}
                                                    className={`break-words border-b border-r border-border-subtle px-2.5 py-1.5 align-middle leading-5 ${alignCls} ${
                                                        cell.numeric ? "tabular-nums" : ""
                                                    } ${cell.bold ? "font-semibold" : ""} ${
                                                        cell.unresolvedFormula ? "text-ink-faint italic" : ""
                                                    } ${!cell.fill ? "group-hover:bg-surface-hover/60" : ""}`}
                                                >
                                                    {cell.text}
                                                </td>
                                            );
                                        })}
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                )}
                {isFiltering && visibleRows.length <= (sheet.rows.length > 0 ? 1 : 0) ? (
                    <div className="p-4 text-center text-caption text-ink-muted">
                        {t("attachmentPreview.spreadsheet.noMatches")}
                    </div>
                ) : null}
            </div>

            {sheets.length > 1 ? (
                <div
                    role="tablist"
                    aria-label={t("attachmentPreview.spreadsheet.sheets")}
                    aria-orientation="horizontal"
                    className="flex shrink-0 items-center gap-1 overflow-x-auto border-t border-border bg-surface px-3 py-1.5"
                >
                    {sheets.map((item, idx) => {
                        const active = idx === safeIndex;
                        return (
                            <button
                                key={`${item.name}-${idx}`}
                                type="button"
                                role="tab"
                                aria-selected={active}
                                onClick={() => {
                                    setSheetIndex(idx);
                                    setQuery("");
                                }}
                                className={`h-7 shrink-0 rounded-lg border px-2.5 text-caption transition ${
                                    active
                                        ? "border-border-strong bg-canvas font-medium text-ink shadow-subtle"
                                        : "border-transparent text-ink-muted hover:bg-surface-hover hover:text-ink"
                                }`}
                            >
                                {item.name}
                            </button>
                        );
                    })}
                </div>
            ) : null}
        </div>
    );
}
