import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Button from "@shared/ui/primitives/Button";
import LoadingSpinner from "@shared/ui/feedback/LoadingSpinner";
import { formInputSmCls } from "@shared/ui/forms/formStyles";
import { adminService } from "../services/adminService";
import { parseDiagnosticId, exportConversationDiagnostics } from "../services/conversationDiagnostics";
import { useAdminResource } from "../hooks/useAdminResource";
import { AdminTabs, LoadError, OperationsHeader } from "../components/OperationsUI";
import AdminConversationList from "../components/AdminConversationList";
import AdminConversationMessages from "../components/AdminConversationMessages";
import { useToast } from "@shared/hooks/useToast";
import { isRequestCancelled } from "@api";

const sections = ["messages", "invocations", "events"];
const loader = async (params, config) => {
    if (!params.id) return null;
    try { return await adminService.conversationDiagnostics(params, config); }
    catch (error) {
        if (error?.response?.status === 404) return { notFound: true };
        throw error;
    }
};
const pretty = (value) => {
    if (typeof value !== "string") return JSON.stringify(value, null, 2);
    try { return JSON.stringify(JSON.parse(value), null, 2); }
    catch { return value; }
};

export default function AdminConversationDiagnosticsPage() {
    const { t } = useTranslation();
    const toast = useToast();
    const [search, setSearch] = useSearchParams();
    const id = parseDiagnosticId(search.get("id") || "");
    const section = sections.includes(search.get("section")) ? search.get("section") : "messages";
    const recordView = search.get("view") === "records";
    const rawAfter = search.get("afterId") || "0";
    const afterId = /^\d+$/.test(rawAfter) && Number.isSafeInteger(Number(rawAfter)) ? Number(rawAfter) : 0;
    const [input, setInput] = useState(search.get("id") || "");
    const [exporting, setExporting] = useState(false);
    const exportLock = useRef(null);
    const params = useMemo(() => ({ id, section, afterId, limit: 25 }), [id, section, afterId]);
    const { data, loading, error, reload } = useAdminResource(loader, params);
    useEffect(() => () => { exportLock.current?.abort(); }, [id]);

    const navigate = (nextSection, nextAfter = 0) => {
        const next = new URLSearchParams(search);
        next.set("section", nextSection);
        if (nextAfter) next.set("afterId", String(nextAfter));
        else next.delete("afterId");
        setSearch(next);
    };
    const lookup = (event) => {
        event.preventDefault();
        const parsed = parseDiagnosticId(input);
        if (!parsed) { toast.error(t("conversationDiagnostics.invalid")); return; }
        if (parsed === id && afterId === 0 && section === "messages") reload();
        const next = new URLSearchParams(search);
        next.set("id", parsed);
        next.delete("section");
        next.delete("afterId");
        setSearch(next);
    };
    const exportJson = async () => {
        if (exportLock.current || !data?.conversation) return;
        const controller = new AbortController();
        exportLock.current = controller;
        setExporting(true);
        try {
            const bundle = await exportConversationDiagnostics(id, data, controller.signal);
            if (controller.signal.aborted) return;
            const url = URL.createObjectURL(new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" }));
            const link = document.createElement("a");
            link.href = url;
            link.download = `conversation-${id}-diagnostics.json`;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (cause) {
            if (!controller.signal.aborted && !isRequestCancelled(cause)) toast.error(t(`conversationDiagnostics.${cause.message === "EXPORT_LIMIT" ? "exportLimit" : "exportFailed"}`));
        } finally {
            if (exportLock.current === controller) exportLock.current = null;
            setExporting(false);
        }
    };
    const listSearch = new URLSearchParams(search);
    ["id", "section", "afterId", "view"].forEach(key => listSearch.delete(key));

    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
            <OperationsHeader title={t(id ? "conversationDiagnostics.title" : "conversationDiagnostics.listTitle")} description={t(id ? "conversationDiagnostics.description" : "conversationDiagnostics.listDescription")}>
                {id && <Link to={listSearch.size ? `?${listSearch}` : "/admin/agent-conversations"} className="inline-flex min-h-9 items-center text-caption text-ink-secondary hover:underline">{t("conversationDiagnostics.backList")}</Link>}
                <form onSubmit={lookup} className="flex w-80 max-w-full flex-nowrap items-center gap-2">
                    <input className={`${formInputSmCls} min-w-0 flex-1`} aria-label={t("conversationDiagnostics.lookup")}
                        placeholder={t("conversationDiagnostics.placeholder")} value={input} onChange={event => setInput(event.target.value)} />
                    <Button type="submit" size="sm" loading={Boolean(id && loading)}>{t("conversationDiagnostics.open")}</Button>
                </form>
            </OperationsHeader>
            {!id ? <AdminConversationList key={search.toString()} /> : <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
                {loading ? <LoadingSpinner fullScreen text={t("common.loading")} />
                    : error ? <LoadError reload={reload} />
                    : data?.notFound ? <p role="alert" className="text-ink-muted">{t("conversationDiagnostics.notFound")}</p>
                    : data?.conversation ? <>
                        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0 break-words">
                                <h1 className="text-title font-semibold text-ink">#{id} · {data.conversation.title}</h1>
                                <p className="mt-1 text-caption text-ink-muted">
                                    <Link to={`/admin/users/${data.conversation.userId}`}>{t("conversationDiagnostics.owner", { id: data.conversation.userId })}</Link>
                                    {" · "}{data.conversation.status}{" · "}{t("conversationDiagnostics.run", { version: data.conversation.runVersion })}
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                <Button size="sm" variant="outline" onClick={reload} disabled={exporting}>{t("admin.ops.refresh")}</Button>
                                <Button size="sm" onClick={exportJson} loading={exporting}>{t("conversationDiagnostics.export")}</Button>
                            </div>
                        </div>
                        <p className="mb-4 text-caption text-ink-muted">{t("conversationDiagnostics.notice", { limit: data.fieldLimit })}</p>
                        {data.conversation.errorMessage && <p className="mb-3 whitespace-pre-wrap break-words text-danger-fg">{data.conversation.errorMessage}</p>}
                        {data.conversation.planJson && <details className="mb-4 rounded-xl border border-border p-3">
                            <summary className="cursor-pointer text-ink">{t("conversationDiagnostics.plan")}</summary>
                            {Boolean(data.conversation.planTruncated) && <p className="text-warning-fg">{t("conversationDiagnostics.truncated")}</p>}
                            <pre className="mt-2 whitespace-pre-wrap break-all text-caption text-ink-secondary">{pretty(data.conversation.planJson)}</pre>
                        </details>}
                        <AdminTabs tabs={sections.map(value => ({ value, label: t(`conversationDiagnostics.${value}`), badge: data.counts[value] }))}
                            value={section} onChange={value => navigate(value)} />
                        {section === "messages" && <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                            <p className="text-caption text-ink-muted">{t("conversationDiagnostics.chatNotice")}</p>
                            <div className="flex gap-1">{["chat", "records"].map(view => <Button key={view} size="xs" variant={(view === "records") === recordView ? "outline" : "ghost"} aria-pressed={(view === "records") === recordView} onClick={() => {
                                const next = new URLSearchParams(search);
                                if (view === "records") next.set("view", view);
                                else next.delete("view");
                                setSearch(next);
                            }}>{t(`conversationDiagnostics.${view === "chat" ? "chatView" : "recordView"}`)}</Button>)}</div>
                        </div>}
                        <div className="mt-4 space-y-3">
                            {data.records.length === 0 && <p className="text-ink-muted">{t("conversationDiagnostics.noRecords")}</p>}
                            {section === "messages" && !recordView ? <AdminConversationMessages key={`${id}-${afterId}`} records={data.records} conversationId={id} /> : data.records.map(row => <article key={`${section}-${row.id}`} className="min-w-0 rounded-xl border border-border bg-surface p-4">
                                <div className="flex flex-wrap gap-2 text-caption text-ink-muted">
                                    <span>#{row.id}</span><span>{row.role || row.toolName || row.eventType}</span>
                                    {row.kind && <span>{row.kind}</span>}{row.status && <span>{row.status}</span>}
                                    {row.runVersion != null && <span>{t("conversationDiagnostics.run", { version: row.runVersion })}</span>}
                                    <time>{row.createdAt}</time>
                                </div>
                                {row.invocationId && <p className="mt-1 break-all font-mono text-micro text-ink-faint">{row.toolName} · {row.invocationId}</p>}
                                {Boolean(row.truncated) && <p className="mt-2 text-warning-fg">{t("conversationDiagnostics.truncated")}</p>}
                                {section === "messages" && <pre className="mt-3 whitespace-pre-wrap break-all font-sans text-body text-ink">{pretty(row.content)}</pre>}
                                <details className="mt-3 text-caption text-ink-secondary">
                                    <summary className="cursor-pointer">{t("conversationDiagnostics.details")}</summary>
                                    <dl className="mt-2 space-y-3">{Object.entries(row).filter(([key]) => section !== "messages" || key !== "content").map(([key, value]) => <div key={key}>
                                        <dt className="font-mono text-micro text-ink-muted">{key}</dt>
                                        <dd><pre className="whitespace-pre-wrap break-all">{pretty(value)}</pre></dd>
                                    </div>)}</dl>
                                </details>
                            </article>)}
                        </div>
                        <div className="mt-4 flex flex-wrap gap-2">
                            {afterId > 0 && <Button variant="outline" size="sm" onClick={() => navigate(section)}>{t("conversationDiagnostics.first")}</Button>}
                            {data.nextAfterId !== null && <Button variant="outline" size="sm" onClick={() => navigate(section, data.nextAfterId)}>{t("conversationDiagnostics.next")}</Button>}
                        </div>
                    </> : null}
            </div>}
        </div>
    );
}
