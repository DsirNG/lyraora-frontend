import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    Check,
    Copy,
    Pencil,
    Pin,
    PinOff,
    Plus,
    QrCode,
    RefreshCw,
    Search,
    ShieldAlert,
    ShieldCheck,
    Trash2,
    X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import Button from "@shared/ui/primitives/Button";
import LoadingSpinner from "@shared/ui/feedback/LoadingSpinner";
import ConfirmModal from "@shared/ui/overlays/ConfirmModal";
import RowActionsMenu from "@shared/ui/overlays/RowActionsMenu";
import { formInputSmCls } from "@shared/ui/forms/formStyles";
import { useToast } from "@shared/hooks/useToast";
import { authenticatorService } from "../services/authenticatorService";
import { formatOtpCode } from "../utils/otpauthParser";
import AuthenticatorAddModal from "../components/AuthenticatorAddModal";
import AuthenticatorExportModal from "../components/AuthenticatorExportModal";

const TIP_DISMISSED_KEY = "dinqor.authenticator.lockoutTipDismissed";

const readTipDismissed = () => {
    try {
        return window.localStorage.getItem(TIP_DISMISSED_KEY) === "1";
    } catch {
        return false;
    }
};

const computeLiveTokenState = (item, syncedNowMs) => {
    const periodMs = (item.period || 30) * 1000;
    const isNextWindow = syncedNowMs >= item.expiresAtMs;
    const activeCode = isNextWindow
        ? item.nextCode || item.code
        : item.code;
    const windowEndMs = isNextWindow
        ? item.expiresAtMs + periodMs
        : item.expiresAtMs;
    const remainingMs = Math.max(0, windowEndMs - syncedNowMs);
    const remainingSeconds = Math.max(
        1,
        Math.min(item.period || 30, Math.ceil(remainingMs / 1000)),
    );
    const progress = Math.max(0, Math.min(1, remainingMs / periodMs));
    return {
        code: activeCode,
        remainingSeconds,
        progress,
        expiringSoon: remainingSeconds <= 5,
        needsRolloverRefresh: isNextWindow,
    };
};

const getMonogram = (issuer, accountName) => {
    const source = (issuer || accountName || "?").trim();
    const first = [...source][0] || "?";
    return first.toUpperCase();
};

const WorkspaceAuthenticatorPage = ({ embedded = false }) => {
    const { t } = useTranslation();
    const toast = useToast();

    const [items, setItems] = useState([]);
    const [query, setQuery] = useState("");
    const [initialLoading, setInitialLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");
    const [copiedId, setCopiedId] = useState(null);
    const [tipDismissed, setTipDismissed] = useState(readTipDismissed);

    const [addModalOpen, setAddModalOpen] = useState(false);
    const [editingItem, setEditingItem] = useState(null);
    const [exportingItem, setExportingItem] = useState(null);
    const [pendingDelete, setPendingDelete] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const [pinningId, setPinningId] = useState(null);

    const clockOffsetRef = useRef(0);
    const [syncedNowMs, setSyncedNowMs] = useState(() => Date.now());
    const loadVersionRef = useRef(0);
    const rolloverSyncInFlightRef = useRef(false);
    const deleteLockRef = useRef(false);
    const copyTimerRef = useRef(null);

    const applyServerClock = useCallback((serverTimeMs) => {
        if (typeof serverTimeMs === "number" && Number.isFinite(serverTimeMs)) {
            const offset = serverTimeMs - Date.now();
            clockOffsetRef.current = offset;
            setSyncedNowMs(Date.now() + offset);
        }
    }, []);

    const loadAccounts = useCallback(
        async ({ silent = false } = {}) => {
            const version = ++loadVersionRef.current;
            if (!silent) {
                setRefreshing(true);
                setError("");
            }
            try {
                const res = await authenticatorService.list(
                    silent ? { _silent: true } : undefined,
                );
                if (version !== loadVersionRef.current) return;
                applyServerClock(res?.serverTimeMs);
                setItems(Array.isArray(res?.items) ? res.items : []);
                setError("");
            } catch (err) {
                if (version !== loadVersionRef.current) return;
                if (!silent) {
                    setError(
                        err?.message || t("authenticator.errors.loadFailed"),
                    );
                }
            } finally {
                if (version === loadVersionRef.current) {
                    setInitialLoading(false);
                    setRefreshing(false);
                    rolloverSyncInFlightRef.current = false;
                }
            }
        },
        [applyServerClock, t],
    );

    useEffect(() => {
        loadAccounts();
        return () => {
            loadVersionRef.current += 1;
            if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        };
    }, [loadAccounts]);

    // Tick synced clock every 250ms and re-sync when tab returns to foreground
    useEffect(() => {
        const timer = setInterval(() => {
            setSyncedNowMs(Date.now() + clockOffsetRef.current);
        }, 250);
        const handleVisibility = () => {
            if (document.visibilityState === "visible") {
                loadAccounts({ silent: true });
            }
        };
        document.addEventListener("visibilitychange", handleVisibility);
        return () => {
            clearInterval(timer);
            document.removeEventListener("visibilitychange", handleVisibility);
        };
    }, [loadAccounts]);

    // Silently refresh window codes once any active token enters its precomputed nextCode window
    useEffect(() => {
        if (
            items.length === 0 ||
            rolloverSyncInFlightRef.current ||
            initialLoading
        ) {
            return;
        }
        const anyRolledOver = items.some(
            (item) => syncedNowMs >= item.expiresAtMs,
        );
        // A hidden tab cannot show the codes; the visibilitychange handler reloads on return.
        if (anyRolledOver && document.visibilityState !== "hidden") {
            rolloverSyncInFlightRef.current = true;
            loadAccounts({ silent: true });
        }
    }, [initialLoading, items, loadAccounts, syncedNowMs]);

    const filteredItems = useMemo(() => {
        const keyword = query.trim().toLowerCase();
        if (!keyword) return items;
        return items.filter(
            (item) =>
                (item.issuer || "").toLowerCase().includes(keyword) ||
                (item.accountName || "").toLowerCase().includes(keyword),
        );
    }, [items, query]);

    const handleCopyCode = async (item, liveCode) => {
        if (!liveCode) return;
        try {
            await navigator.clipboard.writeText(liveCode);
            setCopiedId(item.id);
            toast.success(t("authenticator.copiedCodeToast"));
            if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
            copyTimerRef.current = setTimeout(() => setCopiedId(null), 1600);
        } catch {
            toast.error(t("authenticator.copyFailedToast"));
        }
    };

    const handleSubmitSingle = async (payload, editId) => {
        if (editId) {
            const res = await authenticatorService.update(editId, payload);
            applyServerClock(res?.serverTimeMs);
            if (res?.item) {
                setItems((prev) =>
                    prev.map((entry) =>
                        entry.id === editId ? res.item : entry,
                    ),
                );
            } else {
                await loadAccounts({ silent: true });
            }
            toast.success(t("authenticator.updatedToast"));
            return;
        }

        const res = await authenticatorService.create(payload);
        applyServerClock(res?.serverTimeMs);
        await loadAccounts({ silent: true });
        toast.success(t("authenticator.addedToast"));
    };

    const handleSubmitBatch = async (batchAccounts) => {
        const res = await authenticatorService.importBatch(batchAccounts);
        applyServerClock(res?.serverTimeMs);
        await loadAccounts({ silent: true });
        toast.success(
            res?.skippedDuplicates > 0
                ? t("authenticator.importedWithSkippedToast", {
                      imported: res.importedCount,
                      skipped: res.skippedDuplicates,
                  })
                : t("authenticator.importedToast", {
                      imported: res?.importedCount ?? batchAccounts.length,
                  }),
        );
    };

    const handleTogglePin = async (item) => {
        if (pinningId) return;
        setPinningId(item.id);
        try {
            const res = await authenticatorService.update(item.id, {
                isPinned: !item.isPinned,
            });
            applyServerClock(res?.serverTimeMs);
            await loadAccounts({ silent: true });
        } catch (err) {
            toast.error(err?.message || t("authenticator.errors.saveFailed"));
        } finally {
            setPinningId(null);
        }
    };

    const handleConfirmDelete = async () => {
        if (!pendingDelete || deleteLockRef.current) return;
        deleteLockRef.current = true;
        setDeleting(true);
        try {
            await authenticatorService.remove(pendingDelete.id);
            setItems((prev) =>
                prev.filter((entry) => entry.id !== pendingDelete.id),
            );
            setPendingDelete(null);
            toast.success(t("authenticator.deletedToast"));
        } catch (err) {
            toast.error(
                err?.message || t("authenticator.errors.deleteFailed"),
            );
        } finally {
            deleteLockRef.current = false;
            setDeleting(false);
        }
    };

    const dismissTip = () => {
        setTipDismissed(true);
        try {
            window.localStorage.setItem(TIP_DISMISSED_KEY, "1");
        } catch {
            // Keep dismissed in memory when storage is blocked.
        }
    };

    if (initialLoading) {
        return (
            <LoadingSpinner
                fullScreen={!embedded}
                text={t("authenticator.loading")}
            />
        );
    }

    const ringRadius = 11;
    const ringCircumference = 2 * Math.PI * ringRadius;

    return (
        <div
            className={
                embedded
                    ? "flex w-full flex-col"
                    : "mx-auto flex h-full min-h-0 w-full max-w-7xl flex-col overflow-hidden bg-canvas px-4 pb-5 pt-2 sm:px-8 2xl:max-w-[1440px] 2xl:px-10 3xl:max-w-[1800px] 3xl:px-12"
            }
        >
            <header className="flex shrink-0 flex-wrap items-end justify-between gap-4 pb-4">
                <div className="min-w-0">
                    <div className="flex items-center gap-2.5">
                        <div
                            className={
                                embedded
                                    ? "text-title font-semibold tracking-tight text-ink"
                                    : "text-display font-semibold tracking-tight text-ink"
                            }
                        >
                            {t("authenticator.title")}
                        </div>
                        <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-micro font-medium tabular-nums text-ink-muted">
                            {items.length}
                        </span>
                    </div>
                    <div className="mt-1 text-caption text-ink-muted">
                        {t("authenticator.subtitle")}
                    </div>
                </div>

                <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto">
                    <label className="relative flex min-w-0 flex-1 items-center sm:w-60 sm:flex-none">
                        <Search
                            className="pointer-events-none absolute left-3.5 h-3.5 w-3.5 text-ink-faint"
                            aria-hidden="true"
                        />
                        <input
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder={t("authenticator.searchPlaceholder")}
                            aria-label={t("authenticator.searchPlaceholder")}
                            className={`${formInputSmCls} rounded-full pl-9`}
                        />
                    </label>
                    <Button
                        variant="ghost"
                        size="sm"
                        icon={RefreshCw}
                        loading={refreshing}
                        onClick={() => loadAccounts()}
                        title={t("common.refresh")}
                        aria-label={t("common.refresh")}
                        className="rounded-full"
                    />
                    <Button
                        variant="ink"
                        size="sm"
                        icon={Plus}
                        className="rounded-full px-4"
                        onClick={() => {
                            setEditingItem(null);
                            setAddModalOpen(true);
                        }}
                    >
                        {t("authenticator.addButton")}
                    </Button>
                </div>
            </header>

            {!tipDismissed ? (
                <div className="mb-3.5 flex shrink-0 items-start justify-between gap-3 rounded-card border border-border bg-surface px-3.5 py-2.5">
                    <div className="flex min-w-0 items-start gap-2.5">
                        <ShieldAlert
                            className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                            aria-hidden="true"
                        />
                        <div className="min-w-0 text-caption text-ink-secondary">
                            {t("authenticator.lockoutTip")}
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={dismissTip}
                        aria-label={t("common.close")}
                        className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
                    >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                </div>
            ) : null}

            {error ? (
                <div
                    role="alert"
                    className="mb-3.5 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-card border border-danger/30 bg-danger-soft px-4 py-3 text-caption text-danger-fg"
                >
                    <span>{error}</span>
                    <Button
                        variant="outline"
                        size="xs"
                        onClick={() => loadAccounts()}
                    >
                        {t("authenticator.actions.retry")}
                    </Button>
                </div>
            ) : null}

            <div
                className={
                    embedded
                        ? "min-h-0"
                        : "flex-1 min-h-0 overflow-y-auto pr-0.5"
                }
            >
                {filteredItems.length === 0 ? (
                    <div className="flex min-h-72 flex-col items-center justify-center rounded-panel border border-border bg-surface px-6 py-12 text-center">
                        <div className="grid h-12 w-12 place-items-center rounded-2xl border border-border bg-surface-elevated text-ink-secondary shadow-subtle">
                            <ShieldCheck
                                className="h-6 w-6"
                                aria-hidden="true"
                            />
                        </div>
                        <div className="mt-4 text-title text-ink">
                            {query.trim()
                                ? t("authenticator.emptySearchTitle")
                                : t("authenticator.emptyTitle")}
                        </div>
                        <div className="mt-1.5 max-w-md text-caption text-ink-muted">
                            {query.trim()
                                ? t("authenticator.emptySearchDesc")
                                : t("authenticator.emptyDesc")}
                        </div>
                        {!query.trim() ? (
                            <div className="mt-5">
                                <Button
                                    variant="ink"
                                    size="sm"
                                    icon={Plus}
                                    onClick={() => {
                                        setEditingItem(null);
                                        setAddModalOpen(true);
                                    }}
                                >
                                    {t("authenticator.emptyAction")}
                                </Button>
                            </div>
                        ) : null}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-3.5 pb-4 md:grid-cols-2 xl:grid-cols-3">
                        {filteredItems.map((item) => {
                            const live = computeLiveTokenState(
                                item,
                                syncedNowMs,
                            );
                            const isCopied = copiedId === item.id;
                            const strokeOffset =
                                ringCircumference * (1 - live.progress);
                            const primaryTitle =
                                item.issuer || item.accountName;
                            const subLabel =
                                item.issuer &&
                                item.accountName !== item.issuer
                                    ? item.accountName
                                    : item.secretHint;

                            const actions = [
                                {
                                    key: "pin",
                                    label: item.isPinned
                                        ? t("workspace.agent.unpin")
                                        : t("workspace.agent.pin"),
                                    icon: item.isPinned ? PinOff : Pin,
                                    loading: pinningId === item.id,
                                    onClick: () => handleTogglePin(item),
                                },
                                {
                                    key: "export",
                                    label: t("authenticator.actions.showQr"),
                                    icon: QrCode,
                                    onClick: () => setExportingItem(item),
                                },
                                {
                                    key: "edit",
                                    label: t("authenticator.actions.edit"),
                                    icon: Pencil,
                                    onClick: () => {
                                        setEditingItem(item);
                                        setAddModalOpen(true);
                                    },
                                },
                                {
                                    key: "delete",
                                    label: t("common.delete"),
                                    icon: Trash2,
                                    danger: true,
                                    onClick: () => setPendingDelete(item),
                                },
                            ];

                            return (
                                <div
                                    key={item.id}
                                    className="group relative flex min-w-0 flex-col justify-between rounded-card border border-border bg-surface-elevated p-4 shadow-subtle transition-colors hover:border-border-strong"
                                >
                                    <div className="flex min-w-0 items-start justify-between gap-2">
                                        <div className="flex min-w-0 items-center gap-3">
                                            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-border-subtle bg-surface text-body font-semibold text-ink">
                                                {getMonogram(
                                                    item.issuer,
                                                    item.accountName,
                                                )}
                                            </div>
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="truncate text-body font-semibold text-ink">
                                                        {primaryTitle}
                                                    </span>
                                                    {item.isPinned ? (
                                                        <Pin
                                                            className="h-3 w-3 shrink-0 -rotate-12 text-ink-muted"
                                                            aria-hidden="true"
                                                        />
                                                    ) : null}
                                                </div>
                                                <div className="truncate text-caption text-ink-muted">
                                                    {subLabel}
                                                </div>
                                            </div>
                                        </div>

                                        <RowActionsMenu
                                            size="sm"
                                            align="right"
                                            actions={actions}
                                        />
                                    </div>

                                    <div className="mt-4 flex items-center justify-between gap-3 border-t border-border-subtle pt-3.5">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                handleCopyCode(item, live.code)
                                            }
                                            aria-label={t(
                                                "authenticator.copyCodeAria",
                                                {
                                                    name: primaryTitle,
                                                },
                                            )}
                                            className="group/code inline-flex min-w-0 items-center gap-2.5 rounded-xl px-2 py-1 -ml-2 text-left transition-colors hover:bg-surface-hover active:scale-[0.99]"
                                        >
                                            <span
                                                className={`font-mono text-display font-bold tracking-wider tabular-nums transition-colors ${
                                                    live.expiringSoon
                                                        ? "text-warning"
                                                        : "text-ink"
                                                }`}
                                            >
                                                {formatOtpCode(live.code)}
                                            </span>
                                            <span
                                                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-micro font-medium transition-colors ${
                                                    isCopied
                                                        ? "bg-success-soft text-success-fg"
                                                        : "bg-surface-muted text-ink-muted group-hover/code:text-ink"
                                                }`}
                                            >
                                                {isCopied ? (
                                                    <>
                                                        <Check className="h-3 w-3" />
                                                        <span>
                                                            {t(
                                                                "authenticator.copied",
                                                            )}
                                                        </span>
                                                    </>
                                                ) : (
                                                    <Copy className="h-3.5 w-3.5" />
                                                )}
                                            </span>
                                        </button>

                                        <div
                                            className="flex shrink-0 items-center gap-1.5"
                                            title={t(
                                                "authenticator.expiresInSeconds",
                                                {
                                                    seconds:
                                                        live.remainingSeconds,
                                                },
                                            )}
                                        >
                                            <span
                                                className={`text-caption font-medium tabular-nums ${
                                                    live.expiringSoon
                                                        ? "text-warning"
                                                        : "text-ink-muted"
                                                }`}
                                            >
                                                {live.remainingSeconds}s
                                            </span>
                                            <svg
                                                className="h-7 w-7 -rotate-90"
                                                viewBox="0 0 28 28"
                                                aria-hidden="true"
                                            >
                                                <circle
                                                    cx="14"
                                                    cy="14"
                                                    r={ringRadius}
                                                    fill="none"
                                                    stroke="currentColor"
                                                    strokeWidth="2.5"
                                                    className="text-surface-muted"
                                                />
                                                <circle
                                                    cx="14"
                                                    cy="14"
                                                    r={ringRadius}
                                                    fill="none"
                                                    stroke="currentColor"
                                                    strokeWidth="2.5"
                                                    strokeLinecap="round"
                                                    strokeDasharray={
                                                        ringCircumference
                                                    }
                                                    strokeDashoffset={
                                                        strokeOffset
                                                    }
                                                    className={`transition-[stroke-dashoffset,color] duration-200 ${
                                                        live.expiringSoon
                                                            ? "text-warning"
                                                            : "text-accent"
                                                    }`}
                                                />
                                            </svg>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            <AuthenticatorAddModal
                isOpen={addModalOpen}
                onClose={() => {
                    setAddModalOpen(false);
                    setEditingItem(null);
                }}
                editingItem={editingItem}
                onSubmitSingle={handleSubmitSingle}
                onSubmitBatch={handleSubmitBatch}
            />

            <AuthenticatorExportModal
                item={exportingItem}
                onClose={() => setExportingItem(null)}
            />

            <ConfirmModal
                isOpen={Boolean(pendingDelete)}
                onClose={() => {
                    if (!deleting) setPendingDelete(null);
                }}
                onConfirm={handleConfirmDelete}
                confirming={deleting}
                danger
                title={t("authenticator.deleteConfirmTitle")}
                message={t("authenticator.deleteConfirmMessage", {
                    name:
                        pendingDelete?.issuer ||
                        pendingDelete?.accountName ||
                        "",
                })}
            />
        </div>
    );
};

export default WorkspaceAuthenticatorPage;
