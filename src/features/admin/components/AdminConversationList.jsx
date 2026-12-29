import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { MessagesSquare } from "lucide-react";
import Button from "@shared/ui/primitives/Button";
import DataTable from "@shared/ui/data-display/DataTable";
import CustomSelect from "@shared/ui/forms/CustomSelect";
import FormField from "@shared/ui/forms/FormField";
import LoadingSpinner from "@shared/ui/feedback/LoadingSpinner";
import { formInputSmCls } from "@shared/ui/forms/formStyles";
import { useToast } from "@shared/hooks/useToast";
import { adminService } from "../services/adminService";
import { useAdminResource } from "../hooks/useAdminResource";

const statuses = ["ready", "running", "awaiting_approval", "failed"];
const positiveInteger = (raw, fallback) => /^\d+$/.test(raw || "") && Number.isSafeInteger(Number(raw)) && Number(raw) > 0 ? Number(raw) : fallback;

export default function AdminConversationList() {
    const { t, i18n } = useTranslation();
    const toast = useToast();
    const [search, setSearch] = useSearchParams();
    const userId = search.get("userId") || "";
    const keyword = search.get("keyword") || "";
    const status = search.get("status") || "";
    const page = positiveInteger(search.get("page"), 1);
    const size = Math.min(50, positiveInteger(search.get("size"), 20));
    const [draft, setDraft] = useState({ userId, keyword, status });
    const params = useMemo(() => ({ page, size, ...(userId ? { userId } : {}), ...(keyword ? { keyword } : {}), ...(status ? { status } : {}) }), [page, size, userId, keyword, status]);
    const { data, loading, error, reload } = useAdminResource(adminService.listConversations, params);
    const update = (values) => {
        const next = new URLSearchParams(search);
        Object.entries(values).forEach(([key, value]) => value ? next.set(key, String(value)) : next.delete(key));
        if (next.toString() === search.toString()) reload();
        else setSearch(next);
    };
    const filter = (event) => {
        event.preventDefault();
        const owner = draft.userId.trim();
        if (owner && !positiveInteger(owner, null)) {
            toast.error(t("conversationDiagnostics.invalidUser"));
            return;
        }
        update({ userId: owner, keyword: draft.keyword.trim(), status: draft.status, page: 1 });
    };
    const details = (id) => {
        const next = new URLSearchParams(search);
        next.set("id", String(id));
        return `?${next}`;
    };
    const when = value => value ? new Date(value).toLocaleString(i18n.language) : "—";
    const columns = [
        { key: "title", title: t("conversationDiagnostics.conversation"), width: "29%", render: row => <div className="min-w-0">
            <Link to={details(row.id)} className="block truncate text-caption font-semibold text-ink hover:underline" title={row.title}>{row.title}</Link>
            <div className="mt-1 text-micro text-ink-muted">#{row.id} · {t("conversationDiagnostics.run", { version: row.runVersion })}</div>
            {row.errorMessage && <div className="mt-1 truncate text-caption text-danger-fg" title={row.errorMessage}>{row.errorMessage}</div>}
        </div> },
        { key: "userId", title: t("conversationDiagnostics.user"), width: "12%", render: row => <Link to={`/admin/users/${row.userId}`} className="text-caption text-ink-secondary hover:underline">{t("conversationDiagnostics.owner", { id: row.userId })}</Link> },
        { key: "status", title: t("conversationDiagnostics.status"), width: "14%", render: row => <span className={`inline-flex rounded-full px-2 py-0.5 text-micro ${row.status === "failed" ? "bg-danger-soft text-danger-fg" : "bg-surface-muted text-ink-secondary"}`}>{statuses.includes(row.status) ? t(`conversationDiagnostics.statuses.${row.status}`) : row.status}</span> },
        { key: "messageCount", title: t("conversationDiagnostics.messageCount"), width: "9%", align: "right" },
        { key: "createdAt", title: t("conversationDiagnostics.createdAt"), width: "14%", render: row => <time className="text-caption text-ink-muted">{when(row.createdAt)}</time> },
        { key: "updatedAt", title: t("conversationDiagnostics.updatedAt"), width: "14%", render: row => <time className="text-caption text-ink-muted">{when(row.updatedAt)}</time> },
        { key: "actions", title: t("admin.users.actions"), width: "8%", align: "right", sticky: "right", render: row => <Link to={details(row.id)} aria-label={t("conversationDiagnostics.viewConversation", { id: row.id })} className="inline-flex min-h-9 items-center text-caption font-medium text-ink hover:underline">{t("conversationDiagnostics.view")}</Link> },
    ];

    return <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 p-4 sm:p-6">
        <form onSubmit={filter} className="grid shrink-0 grid-cols-2 items-end gap-3 xl:grid-cols-[minmax(120px,1fr)_minmax(200px,2fr)_minmax(150px,1fr)_auto]">
            <FormField label={t("conversationDiagnostics.user")} htmlFor="conversation-user-filter">
                <input id="conversation-user-filter" inputMode="numeric" className={`${formInputSmCls} w-full`} placeholder={t("conversationDiagnostics.userPlaceholder")} value={draft.userId} onChange={event => setDraft({ ...draft, userId: event.target.value })} />
            </FormField>
            <FormField label={t("conversationDiagnostics.keyword")} htmlFor="conversation-title-filter">
                <input id="conversation-title-filter" maxLength={100} className={`${formInputSmCls} w-full`} placeholder={t("conversationDiagnostics.keywordPlaceholder")} value={draft.keyword} onChange={event => setDraft({ ...draft, keyword: event.target.value })} />
            </FormField>
            <FormField label={t("conversationDiagnostics.status")}>
                <CustomSelect size="sm" value={draft.status} placeholder={t("conversationDiagnostics.status")} options={[{ value: "", label: t("conversationDiagnostics.allStatuses") }, ...statuses.map(value => ({ value, label: t(`conversationDiagnostics.statuses.${value}`) }))]} onChange={value => setDraft({ ...draft, status: value })} />
            </FormField>
            <div className="flex flex-wrap gap-2">
                <Button type="submit" size="sm" loading={loading}>{t("conversationDiagnostics.search")}</Button>
                <Button size="sm" variant="outline" onClick={() => { setDraft({ userId: "", keyword: "", status: "" }); update({ userId: "", keyword: "", status: "", page: 1 }); }}>{t("conversationDiagnostics.reset")}</Button>
            </div>
        </form>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            {!data && loading ? <LoadingSpinner fullScreen text={t("common.loading")} /> : <DataTable className="[&>div:first-child]:min-h-0" columns={columns} rows={data?.records || []} loading={loading}
                error={error ? t("conversationDiagnostics.listFailed") : ""} onRetry={reload} onRetryLabel={t("admin.ops.refresh")} emptyIcon={MessagesSquare}
                emptyTitle={t("conversationDiagnostics.listEmpty")} emptyHint={t("conversationDiagnostics.listEmptyHint")} minWidth="1060px"
                page={page} pageSize={size} total={data?.total || 0} onPageChange={value => update({ page: value })}
                onPageSizeChange={value => update({ size: value, page: 1 })} paginationDisabled={loading} />}
        </div>
    </div>;
}
