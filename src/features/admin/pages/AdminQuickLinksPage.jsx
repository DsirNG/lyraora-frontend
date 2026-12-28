import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    ExternalLink,
    Eye,
    EyeOff,
    PenLine,
    Plus,
    RefreshCw,
    Trash2,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { isRequestCancelled } from "@api";
import { useToast } from "@shared/hooks/useToast";
import DataTable from "@shared/ui/data-display/DataTable";
import FormField from "@shared/ui/forms/FormField";
import { formInputCls } from "@shared/ui/forms/formStyles";
import ConfirmModal from "@shared/ui/overlays/ConfirmModal";
import Modal from "@shared/ui/overlays/Modal";
import RowActionsMenu from "@shared/ui/overlays/RowActionsMenu";
import Button from "@shared/ui/primitives/Button";
import {
    SiteFavicon,
    getSiteHostname,
    parseSafeHttpUrl,
    quickLinksService,
} from "@features/quickLinks";

const EMPTY_DRAFT = {
    title: "",
    url: "",
    category: "",
    description: "",
    iconUrl: "",
    sortOrder: 0,
    enabled: true,
};

const AdminQuickLinksPage = () => {
    const { t } = useTranslation();
    const toast = useToast();
    const [records, setRecords] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [draft, setDraft] = useState(null);
    const [saving, setSaving] = useState(false);
    const [removing, setRemoving] = useState(null);
    const [togglingId, setTogglingId] = useState(null);
    const abortRef = useRef(null);
    const actionLockRef = useRef(false);

    const loadRecords = useCallback(async () => {
        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;
        setLoading(true);
        setLoadError("");
        try {
            const data = await quickLinksService.listAdmin({
                signal: controller.signal,
                _silent: true,
            });
            if (controller.signal.aborted) return;
            setRecords(Array.isArray(data?.records) ? data.records : []);
        } catch (error) {
            if (controller.signal.aborted || isRequestCancelled(error)) return;
            const message = error?.message || t("quickLinks.loadFailed");
            setLoadError(message);
            toast.error(message);
        } finally {
            if (!controller.signal.aborted) setLoading(false);
        }
    }, [t, toast]);

    useEffect(() => {
        void loadRecords();
        return () => abortRef.current?.abort();
    }, [loadRecords]);

    const filteredRows = useMemo(() => {
        const query = search.trim().toLowerCase();
        if (!query) return records;
        return records.filter((row) =>
            `${row.title || ""} ${row.url || ""} ${row.category || ""} ${row.description || ""}`
                .toLowerCase()
                .includes(query),
        );
    }, [records, search]);

    const currentPage = Math.min(
        page,
        Math.max(1, Math.ceil(filteredRows.length / pageSize)),
    );
    const pagedRows = filteredRows.slice(
        (currentPage - 1) * pageSize,
        currentPage * pageSize,
    );

    const categorySuggestions = useMemo(
        () =>
            [
                ...new Set(
                    records
                        .map((row) => String(row.category || "").trim())
                        .filter(Boolean),
                ),
            ].sort(),
        [records],
    );

    const handleSave = async (event) => {
        event.preventDefault();
        if (!draft || actionLockRef.current) return;
        const parsedOrder = Number(draft.sortOrder === "" ? 0 : draft.sortOrder);
        if (!Number.isInteger(parsedOrder) || parsedOrder < -99999 || parsedOrder > 99999) {
            toast.error(t("quickLinks.admin.invalidOrder"));
            return;
        }
        actionLockRef.current = true;
        setSaving(true);
        const payload = {
            title: String(draft.title || "").trim(),
            url: String(draft.url || "").trim(),
            category: String(draft.category || "").trim(),
            description: String(draft.description || "").trim(),
            iconUrl: String(draft.iconUrl || "").trim() || null,
            sortOrder: parsedOrder,
            enabled: Boolean(draft.enabled),
        };
        try {
            if (draft.id) {
                await quickLinksService.update(draft.id, payload, { _silent: true });
            } else {
                await quickLinksService.create(payload, { _silent: true });
            }
            toast.success(t(draft.id ? "quickLinks.admin.updated" : "quickLinks.admin.created"));
            setDraft(null);
            await loadRecords();
        } catch (error) {
            if (!isRequestCancelled(error)) {
                toast.error(error?.message || t("quickLinks.admin.saveFailed"));
            }
        } finally {
            actionLockRef.current = false;
            setSaving(false);
        }
    };

    const handleToggleEnabled = useCallback(
        async (row) => {
            if (actionLockRef.current) return;
            actionLockRef.current = true;
            setTogglingId(row.id);
            try {
                await quickLinksService.update(
                    row.id,
                    { enabled: !row.enabled },
                    { _silent: true },
                );
                toast.success(
                    t(
                        row.enabled
                            ? "quickLinks.admin.hiddenSuccess"
                            : "quickLinks.admin.shownSuccess",
                    ),
                );
                await loadRecords();
            } catch (error) {
                if (!isRequestCancelled(error)) {
                    toast.error(error?.message || t("quickLinks.admin.saveFailed"));
                }
            } finally {
                actionLockRef.current = false;
                setTogglingId(null);
            }
        },
        [loadRecords, t, toast],
    );

    const handleConfirmDelete = async () => {
        if (!removing || actionLockRef.current) return;
        actionLockRef.current = true;
        setSaving(true);
        try {
            await quickLinksService.remove(removing.id, { _silent: true });
            toast.success(t("quickLinks.admin.deleted"));
            setRemoving(null);
            await loadRecords();
        } catch (error) {
            if (!isRequestCancelled(error)) {
                toast.error(error?.message || t("quickLinks.admin.deleteFailed"));
            }
        } finally {
            actionLockRef.current = false;
            setSaving(false);
        }
    };

    const columns = [
        {
            key: "site",
            title: t("quickLinks.admin.columns.site"),
            render: (row) => {
                const safeUrl = parseSafeHttpUrl(row.url)?.toString();
                const hostname = getSiteHostname(row.url);
                return (
                    <div className="flex min-w-0 items-center gap-2.5">
                        <SiteFavicon
                            url={row.url}
                            iconUrl={row.iconUrl}
                            title={row.title}
                            size="sm"
                        />
                        <div className="min-w-0">
                            <div className="truncate text-body font-medium text-ink">
                                {row.title}
                            </div>
                            {safeUrl ? (
                                <a
                                    href={safeUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="block truncate text-caption text-ink-muted hover:text-ink hover:underline"
                                >
                                    {hostname || safeUrl}
                                </a>
                            ) : (
                                <span className="block truncate text-caption text-ink-muted">
                                    {row.url}
                                </span>
                            )}
                        </div>
                    </div>
                );
            },
        },
        {
            key: "category",
            title: t("quickLinks.admin.columns.category"),
            render: (row) => (
                <span className="text-caption text-ink-secondary">
                    {row.category || t("quickLinks.uncategorized")}
                </span>
            ),
        },
        {
            key: "description",
            title: t("quickLinks.admin.columns.description"),
            render: (row) => (
                <span className="line-clamp-2 max-w-xs text-caption text-ink-muted">
                    {row.description || "—"}
                </span>
            ),
        },
        {
            key: "sortOrder",
            title: t("quickLinks.admin.columns.sortOrder"),
            render: (row) => (
                <span className="tabular-nums text-caption text-ink-secondary">
                    {row.sortOrder}
                </span>
            ),
        },
        {
            key: "enabled",
            title: t("quickLinks.admin.columns.status"),
            render: (row) => (
                <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-micro font-medium ${
                        row.enabled
                            ? "bg-success-soft text-success-fg"
                            : "bg-surface-muted text-ink-muted"
                    }`}
                >
                    {t(
                        row.enabled
                            ? "quickLinks.admin.statusEnabled"
                            : "quickLinks.admin.statusHidden",
                    )}
                </span>
            ),
        },
        {
            key: "actions",
            title: t("quickLinks.admin.columns.actions"),
            render: (row) => {
                const safeUrl = parseSafeHttpUrl(row.url)?.toString();
                const actions = [
                    {
                        key: "edit",
                        label: t("quickLinks.admin.edit"),
                        icon: PenLine,
                        onClick: () =>
                            setDraft({
                                id: row.id,
                                title: row.title || "",
                                url: row.url || "",
                                category: row.category || "",
                                description: row.description || "",
                                iconUrl: row.iconUrl || "",
                                sortOrder: row.sortOrder ?? 0,
                                enabled: Boolean(row.enabled),
                            }),
                    },
                    {
                        key: "toggle",
                        label: t(
                            row.enabled
                                ? "quickLinks.admin.hide"
                                : "quickLinks.admin.show",
                        ),
                        icon: row.enabled ? EyeOff : Eye,
                        disabled: togglingId === row.id,
                        onClick: () => void handleToggleEnabled(row),
                    },
                    ...(safeUrl
                        ? [
                              {
                                  key: "open",
                                  label: t("quickLinks.admin.open"),
                                  icon: ExternalLink,
                                  onClick: () =>
                                      window.open(
                                          safeUrl,
                                          "_blank",
                                          "noopener,noreferrer",
                                      ),
                              },
                          ]
                        : []),
                    {
                        key: "delete",
                        label: t("quickLinks.admin.delete"),
                        icon: Trash2,
                        danger: true,
                        onClick: () => setRemoving(row),
                    },
                ];
                return (
                    <RowActionsMenu
                        actions={actions}
                        size="sm"
                        align="right"
                        ariaLabel={t("quickLinks.admin.columns.actions")}
                    />
                );
            },
        },
    ];

    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col gap-4 overflow-hidden p-4 md:p-6">
            <div className="flex shrink-0 flex-wrap items-start justify-between gap-3">
                <div>
                    <div className="text-display font-semibold text-ink">
                        {t("quickLinks.admin.title")}
                    </div>
                    <div className="mt-1 max-w-2xl text-caption text-ink-muted">
                        {t("quickLinks.admin.description")}
                    </div>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void loadRecords()}
                        disabled={loading}
                    >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t("quickLinks.refresh")}</span>
                    </Button>
                    <Button
                        size="sm"
                        onClick={() => setDraft({ ...EMPTY_DRAFT })}
                    >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t("quickLinks.admin.add")}</span>
                    </Button>
                </div>
            </div>

            <div className="shrink-0">
                <FormField label={t("quickLinks.searchPlaceholder")}>
                    <input
                        type="search"
                        className={`${formInputCls} max-w-sm`}
                        value={search}
                        placeholder={t("quickLinks.searchPlaceholder")}
                        onChange={(event) => {
                            setSearch(event.target.value);
                            setPage(1);
                        }}
                    />
                </FormField>
            </div>

            <div className="flex min-h-0 flex-1 flex-col">
                <DataTable
                    columns={columns}
                    rows={pagedRows}
                    page={currentPage}
                    pageSize={pageSize}
                    total={filteredRows.length}
                    onPageChange={setPage}
                    onPageSizeChange={(size) => {
                        setPageSize(size);
                        setPage(1);
                    }}
                    loading={loading}
                    error={loadError}
                    onRetry={() => void loadRecords()}
                    onRetryLabel={t("quickLinks.retry")}
                    emptyTitle={t("quickLinks.admin.empty")}
                />
            </div>

            <Modal
                isOpen={Boolean(draft)}
                onClose={() => {
                    if (!actionLockRef.current) setDraft(null);
                }}
                title={t(
                    draft?.id ? "quickLinks.admin.edit" : "quickLinks.admin.add",
                )}
                width="max-w-xl"
                height={560}
                hideCloseButton={saving}
                closeOnOutsideClick={!saving}
                footer={
                    <>
                        <Button
                            variant="ghost"
                            disabled={saving}
                            onClick={() => setDraft(null)}
                        >
                            {t("common.cancel")}
                        </Button>
                        <Button
                            type="submit"
                            form="quick-link-form"
                            loading={saving}
                        >
                            {t("common.save")}
                        </Button>
                    </>
                }
            >
                {draft ? (
                    <form
                        id="quick-link-form"
                        onSubmit={handleSave}
                        className="grid gap-4 sm:grid-cols-2"
                    >
                        <FormField
                            label={t("quickLinks.admin.fields.title")}
                            htmlFor="ql-title"
                        >
                            <input
                                id="ql-title"
                                type="text"
                                required
                                maxLength={80}
                                className={formInputCls}
                                value={draft.title}
                                placeholder={t("quickLinks.admin.placeholders.title")}
                                onChange={(event) =>
                                    setDraft((curr) => ({
                                        ...curr,
                                        title: event.target.value,
                                    }))
                                }
                            />
                        </FormField>

                        <FormField
                            label={t("quickLinks.admin.fields.category")}
                            htmlFor="ql-category"
                        >
                            <input
                                id="ql-category"
                                type="text"
                                list="ql-category-list"
                                maxLength={40}
                                className={formInputCls}
                                value={draft.category}
                                placeholder={t("quickLinks.admin.placeholders.category")}
                                onChange={(event) =>
                                    setDraft((curr) => ({
                                        ...curr,
                                        category: event.target.value,
                                    }))
                                }
                            />
                            <datalist id="ql-category-list">
                                {categorySuggestions.map((cat) => (
                                    <option key={cat} value={cat} />
                                ))}
                            </datalist>
                        </FormField>

                        <FormField
                            label={t("quickLinks.admin.fields.url")}
                            htmlFor="ql-url"
                            className="sm:col-span-2"
                        >
                            <input
                                id="ql-url"
                                type="url"
                                required
                                maxLength={2048}
                                className={formInputCls}
                                value={draft.url}
                                placeholder="https://keenable.ai/"
                                onChange={(event) =>
                                    setDraft((curr) => ({
                                        ...curr,
                                        url: event.target.value,
                                    }))
                                }
                            />
                        </FormField>

                        <FormField
                            label={t("quickLinks.admin.fields.iconUrl")}
                            htmlFor="ql-icon"
                            hint={t("quickLinks.admin.fields.iconHint")}
                        >
                            <input
                                id="ql-icon"
                                type="url"
                                maxLength={2048}
                                className={formInputCls}
                                value={draft.iconUrl}
                                placeholder="https://..."
                                onChange={(event) =>
                                    setDraft((curr) => ({
                                        ...curr,
                                        iconUrl: event.target.value,
                                    }))
                                }
                            />
                        </FormField>

                        <FormField
                            label={t("quickLinks.admin.fields.sortOrder")}
                            htmlFor="ql-order"
                            hint={t("quickLinks.admin.fields.sortHint")}
                        >
                            <input
                                id="ql-order"
                                type="number"
                                step={1}
                                min={-99999}
                                max={99999}
                                className={formInputCls}
                                value={draft.sortOrder}
                                onChange={(event) =>
                                    setDraft((curr) => ({
                                        ...curr,
                                        sortOrder: event.target.value,
                                    }))
                                }
                            />
                        </FormField>

                        <FormField
                            label={t("quickLinks.admin.fields.description")}
                            htmlFor="ql-description"
                            className="sm:col-span-2"
                        >
                            <textarea
                                id="ql-description"
                                rows={3}
                                maxLength={240}
                                className={formInputCls}
                                value={draft.description}
                                placeholder={t("quickLinks.admin.placeholders.description")}
                                onChange={(event) =>
                                    setDraft((curr) => ({
                                        ...curr,
                                        description: event.target.value,
                                    }))
                                }
                            />
                        </FormField>

                        <label className="flex items-center gap-2 text-body text-ink sm:col-span-2">
                            <input
                                type="checkbox"
                                checked={Boolean(draft.enabled)}
                                onChange={(event) =>
                                    setDraft((curr) => ({
                                        ...curr,
                                        enabled: event.target.checked,
                                    }))
                                }
                            />
                            <span>{t("quickLinks.admin.fields.enabled")}</span>
                        </label>
                    </form>
                ) : null}
            </Modal>

            <ConfirmModal
                isOpen={Boolean(removing)}
                onClose={() => {
                    if (!actionLockRef.current) setRemoving(null);
                }}
                onConfirm={() => void handleConfirmDelete()}
                confirming={saving}
                title={t("quickLinks.admin.delete")}
                message={t("quickLinks.admin.deleteConfirm", {
                    title: removing?.title || "",
                })}
            />
        </div>
    );
};

export default AdminQuickLinksPage;
