import { useState } from "react";
import { AlertCircle, ChevronDown, ChevronRight, Globe, Loader2, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { safeSourceUrl, webResearchResult } from "./webResearch";

const toggleClass = "flex w-fit min-w-0 max-w-full items-center gap-2 rounded-md py-1 text-left hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus-ring";

function SourceChip({ source }) {
    const { url, title, host } = source;
    return (
        <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            title={title ? `${title} · ${host}` : host}
            className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full bg-surface-muted py-1 pl-1.5 pr-3 text-caption text-ink-secondary hover:bg-surface-hover hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus-ring sm:max-w-48"
        >
            <span aria-hidden="true" className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-canvas text-micro font-semibold uppercase">
                {host[0]}
            </span>
            <span className="truncate">{title || host}</span>
        </a>
    );
}

export default function WebResearchResultCard({ tool, result, trace, defaultOpen = false }) {
    const { t } = useTranslation();
    const [open, setOpen] = useState(defaultOpen);
    const { sources, failed, errorCode, query, url } = webResearchResult(result);
    const search = tool === "search_web";
    const running = trace?.status === "running";
    const stopped = trace?.status === "cancelled" || trace?.status === "interrupted";
    const error = failed || trace?.status === "error";
    const target = url || safeSourceUrl(trace?.args?.url);
    const keywords = query || (typeof trace?.args?.query === "string" ? trace.args.query.trim() : "");
    const value = search ? keywords : sources[0]?.title || sources[0]?.host || target;
    const Icon = running ? Loader2 : error ? AlertCircle : search ? Search : Globe;
    const Chevron = open ? ChevronDown : ChevronRight;
    let summary;
    if (stopped) {
        const status = t(trace.status === "cancelled" ? "blog.agentChat.toolCancelled" : "blog.agentChat.toolInterrupted");
        summary = `${status} · ${value || t(search ? "webResearch.search" : "webResearch.read")}`;
    } else if (running) {
        summary = value
            ? t(search ? "webResearch.searching" : "webResearch.reading", { value })
            : t(search ? "webResearch.search" : "webResearch.read");
    } else if (error) {
        summary = t(search ? "webResearch.searchFailed" : "webResearch.readFailed");
        if (value) summary += ` · ${value}`;
    } else {
        summary = value
            ? t(search ? "webResearch.searched" : "webResearch.readDone", { value })
            : t(search ? "webResearch.searchedGeneric" : "webResearch.readDoneGeneric");
    }

    const label = (
        <>
            <Icon aria-hidden="true" className={`h-3.5 w-3.5 shrink-0 ${running ? "motion-safe:animate-spin" : error ? "text-danger" : ""}`} />
            <span className="min-w-0 truncate" title={summary}>{summary}</span>
        </>
    );
    return (
        <section className="min-w-0 text-body text-ink-muted" aria-label={t("webResearch.sources")}>
            {running || stopped ? (
                <div className="flex min-w-0 items-center gap-2 py-1">{label}</div>
            ) : (
                <button type="button" className={toggleClass} aria-expanded={open} onClick={() => setOpen(!open)}>
                    {label}
                    <Chevron className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </button>
            )}
            {open && !running && !stopped && (
                error ? (
                    <div role="alert" className="break-words text-caption text-danger">
                        {t(`webResearch.errors.${errorCode}`, { defaultValue: t("webResearch.failed") })}
                    </div>
                ) : sources.length ? (
                    <div className="flex min-w-0 flex-wrap gap-1.5 pb-2">
                        {sources.map(source => <SourceChip key={source.url} source={source} />)}
                    </div>
                ) : <div className="text-caption">{t("webResearch.empty")}</div>
            )}
        </section>
    );
}

export function WebResearchGroup({ traces }) {
    const { t } = useTranslation();
    const [open, setOpen] = useState(true);
    const searches = traces.filter(trace => trace.tool === "search_web").length;
    const reads = traces.length - searches;
    const running = traces.some(trace => trace.status === "running");
    const title = running ? t("webResearch.inProgress") : [
        searches && t("webResearch.searchCount", { count: searches }),
        reads && t("webResearch.readCount", { count: reads }),
    ].filter(Boolean).join(" · ");
    const Chevron = open ? ChevronDown : ChevronRight;
    const grouped = traces.length > 1;
    return (
        <div className="min-w-0 text-body text-ink-muted">
            {grouped && (
                <button type="button" className={toggleClass} aria-expanded={open} onClick={() => setOpen(!open)}>
                    <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 truncate">{title}</span>
                    <Chevron className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </button>
            )}
            <div hidden={grouped && !open} className={grouped ? "ml-2 mt-1 space-y-1 border-l border-border pl-4" : undefined}>
                {traces.map((trace, index) => (
                    <WebResearchResultCard
                        key={trace.invocationId ?? trace.id ?? index}
                        tool={trace.tool}
                        result={trace.result}
                        trace={trace}
                        defaultOpen={index === 0}
                    />
                ))}
            </div>
        </div>
    );
}
