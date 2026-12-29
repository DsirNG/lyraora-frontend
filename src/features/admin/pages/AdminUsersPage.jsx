import { Link, useNavigate } from "react-router-dom";
import { formatPoints } from "@features/account";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Ban, RotateCcw, Search, Users } from "lucide-react";
import { twMerge } from "@shared/ui/utils/cn";
import { formInputSmCls } from "@shared/ui/forms/formStyles";
import DataTable from "@shared/ui/data-display/DataTable";
import RowActionsMenu from "@shared/ui/overlays/RowActionsMenu";
import ConfirmModal from "@shared/ui/overlays/ConfirmModal";
import { useToast } from "@shared/hooks/useToast";
import { isRequestCancelled } from "@api";
import { adminService } from "../services/adminService";
import { OperationsHeader } from "../components/OperationsUI";

/**
 * 管理台-用户列表：关键字过滤、分页、封禁/解封。
 * 封禁会立即撤销该用户全部登录会话。
 */
const AdminUsersPage = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const toast = useToast();
    const [keyword, setKeyword] = useState("");
    const [searchKeyword, setSearchKeyword] = useState("");
    const request = useRef(null);
    const mutationLock = useRef(false);
    useEffect(() => {
        const timer = setTimeout(() => {
            setSearchKeyword(keyword);
            setPage(1);
        }, 300);
        return () => clearTimeout(timer);
    }, [keyword]);
    const [users, setUsers] = useState([]);
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [pendingTarget, setPendingTarget] = useState(null);
    const [busyId, setBusyId] = useState(null);

    const loadUsers = useCallback(async () => {
        request.current?.abort();
        const controller = new AbortController();
        request.current = controller;
        try {
            setLoading(true);
            const data = await adminService.listUsers(
                {
                    keyword: searchKeyword || undefined,
                    page,
                    size: pageSize,
                },
                { _silent: true, signal: controller.signal },
            );
            if (controller.signal.aborted) return;
            setUsers(data?.records || []);
            setTotal(Number(data?.total) || 0);
        } catch (error) {
            if (controller.signal.aborted || isRequestCancelled(error)) return;
            toast.error(error?.message || t("admin.users.loadFailed"));
        } finally {
            if (!controller.signal.aborted) setLoading(false);
        }
    }, [toast, t, searchKeyword, page, pageSize]);

    useEffect(() => {
        loadUsers();
        return () => request.current?.abort();
    }, [loadUsers]);

    const handleToggleStatus = async (user) => {
        if (mutationLock.current) return;
        mutationLock.current = true;
        const nextStatus = user.status === 1 ? 0 : 1;
        try {
            setBusyId(user.id);
            await adminService.updateUserStatus(user.id, nextStatus);
            toast.success(
                nextStatus === 0
                    ? t("admin.users.banned")
                    : t("admin.users.unbanned"),
            );
            await loadUsers();
        } catch {
            // HTTP 层已统一提示
        } finally {
            mutationLock.current = false;
            setBusyId(null);
            setPendingTarget(null);
        }
    };

    const formatWhen = (value) =>
        value ? new Date(value).toLocaleString() : "—";

    const columns = [
        {
            key: "username",
            title: t("admin.users.username"),
            width: "15%",
            render: (user) => (
                <div className="min-w-0">
                    <Link
                        to={`/admin/users/${user.id}`}
                        className="block truncate text-caption font-semibold text-ink transition-colors hover:text-brand hover:underline underline-offset-4"
                    >
                        {user.username}
                    </Link>
                    {user.nickname && (
                        <div className="mt-0.5 truncate text-micro text-ink-faint">
                            {user.nickname}
                        </div>
                    )}
                    <Link to={`/admin/agent-conversations?userId=${user.id}`} className="mt-1 block text-micro text-ink-muted hover:text-ink hover:underline">{t("conversationDiagnostics.userConversations")}</Link>
                </div>
            ),
        },
        {
            key: "email",
            title: t("admin.users.loginMethods"),
            width: "19%",
            render: (user) => {
                const methods = [
                    user.phoneBound
                        ? user.phoneMasked
                            ? `${t("admin.users.methodPhone")} · ${user.phoneMasked}`
                            : t("admin.users.methodPhone")
                        : null,
                    user.wechatBound ? t("admin.users.methodWechat") : null,
                    user.email ? t("admin.users.methodEmail") : null,
                ].filter(Boolean);
                return (
                    <div className="min-w-0 space-y-1">
                        {user.email ? (
                            <span
                                className="block truncate text-caption text-ink-muted"
                                title={user.email}
                            >
                                {user.email}
                            </span>
                        ) : null}
                        <div className="flex flex-wrap gap-1">
                            {methods.length > 0 ? (
                                methods.map((label) => (
                                    <span
                                        key={label}
                                        className="inline-flex rounded-full bg-surface-muted px-2 py-0.5 text-micro font-medium text-ink-secondary"
                                    >
                                        {label}
                                    </span>
                                ))
                            ) : (
                                <span className="text-caption text-ink-faint">
                                    —
                                </span>
                            )}
                        </div>
                    </div>
                );
            },
        },
        {
            key: "role",
            title: t("admin.users.role"),
            width: "8%",
            render: (user) => (
                <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-micro font-medium ${
                        user.role === "ADMIN"
                            ? "bg-brand-soft text-brand-fg"
                            : "bg-surface-muted text-ink-muted"
                    }`}
                >
                    {user.role === "ADMIN"
                        ? t("admin.users.roleAdmin")
                        : t("admin.users.roleUser")}
                </span>
            ),
        },
        {
            key: "status",
            title: t("admin.users.status"),
            width: "8%",
            render: (user) => {
                const banned = user.status === 0;
                return (
                    <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-micro font-medium ${
                            banned
                                ? "bg-danger-soft text-danger-fg"
                                : "bg-success-soft text-success-fg"
                        }`}
                    >
                        {banned
                            ? t("admin.users.statusBanned")
                            : t("admin.users.statusActive")}
                    </span>
                );
            },
        },
        {
            key: "tier",
            title: t("admin.ops.tier"),
            width: "10%",
            render: (user) => (
                <div className="min-w-0">
                    <div className="truncate text-caption font-medium text-ink">
                        {user.tier || "—"}
                    </div>
                    <div className="truncate text-micro text-ink-faint">
                        {formatWhen(user.tierExpiresAt)}
                    </div>
                </div>
            ),
        },
        {
            key: "balance",
            title: t("admin.ops.balance"),
            width: "13%",
            render: (user) => (
                <div className="min-w-0 tabular-nums">
                    <div className="truncate text-caption font-semibold text-ink">
                        {formatPoints(user.balanceMilli)}
                    </div>
                    <div className="truncate text-micro text-ink-muted">
                        {t("admin.ops.subscriptionPoints")}:{" "}
                        {formatPoints(user.subscriptionMilli)}
                    </div>
                    <div className="truncate text-micro text-ink-faint">
                        {t("admin.ops.permanentPoints")}:{" "}
                        {formatPoints(user.permanentMilli)}
                    </div>
                </div>
            ),
        },
        {
            key: "usage",
            title: t("admin.ops.usage30Days"),
            width: "11%",
            render: (user) => (
                <div className="min-w-0 tabular-nums">
                    <div className="truncate text-caption text-ink">
                        {formatPoints(user.consumedMilli)}
                    </div>
                    <div className="truncate text-micro text-ink-faint">
                        {formatWhen(user.lastBilledAt)}
                    </div>
                </div>
            ),
        },
        {
            key: "createdAt",
            title: t("admin.users.createdAt"),
            width: "11%",
            render: (user) => (
                <span className="block truncate text-caption text-ink-muted tabular-nums">
                    {formatWhen(user.createdAt)}
                </span>
            ),
        },
        {
            key: "actions",
            title: t("admin.users.actions"),
            width: "7%",
            align: "right",
            sticky: "right",
            render: (user) => {
                if (user.role === "ADMIN") {
                    return (
                        <span className="inline-flex rounded-full bg-surface-muted px-2 py-0.5 text-micro text-ink-faint">
                            {t("admin.users.protected")}
                        </span>
                    );
                }
                const banned = user.status === 0;
                const items = [
                    { key: "details", label: t("admin.ops.userDetail"), onClick: () => navigate(`/admin/users/${user.id}`) },
                    { key: "grant", label: t("admin.ops.grantPoints"), onClick: () => navigate(`/admin/users/${user.id}?action=grant`) },
                    { key: "deduct", label: t("admin.ops.deductPoints"), danger: true, onClick: () => navigate(`/admin/users/${user.id}?action=deduct`) },
                    { key: "ledger", label: t("admin.ops.usage"), onClick: () => navigate(`/admin/usage?userId=${user.id}`) },
                    {
                        key: banned ? "unban" : "ban",
                        label: banned
                            ? t("admin.users.unban")
                            : t("admin.users.ban"),
                        icon: banned ? RotateCcw : Ban,
                        danger: !banned,
                        disabled: busyId === user.id,
                        loading: busyId === user.id,
                        loadingLabel: banned
                            ? t("admin.users.unban")
                            : t("admin.users.ban"),
                        onClick: () => setPendingTarget(user),
                    },
                ];
                return <RowActionsMenu actions={items} align="right" />;
            },
        },
    ];

    return (
        <div className="flex h-full min-h-0 min-w-0 w-full flex-col overflow-hidden">
            <OperationsHeader
                title={t("admin.users.title")}
                description={t("admin.users.subtitle")}
                reload={loadUsers}
                loading={loading}
            >
                <div className="relative w-full sm:w-64">
                    <Search
                        className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint"
                        aria-hidden="true"
                    />
                    <input
                        value={keyword}
                        onChange={(e) => {
                            setKeyword(e.target.value);
                            setPage(1);
                        }}
                        placeholder={t("admin.users.keywordPlaceholder")}
                        className={twMerge(
                            formInputSmCls,
                            "w-full rounded-control pl-8",
                        )}
                    />
                </div>
            </OperationsHeader>

            <div className="flex min-h-0 flex-1 flex-col p-4 sm:p-6">
                <DataTable
                    columns={columns}
                    rows={users}
                    loading={loading}
                    emptyTitle={t("admin.users.empty")}
                    emptyHint={t("admin.users.emptyHint")}
                    emptyIcon={Users}
                    minWidth="1080px"
                    page={page}
                    pageSize={pageSize}
                    total={total}
                    onPageChange={setPage}
                    onPageSizeChange={(size) => {
                        setPageSize(size);
                        setPage(1);
                    }}
                    paginationDisabled={loading}
                />
            </div>

            <ConfirmModal
                isOpen={Boolean(pendingTarget)}
                onClose={() => setPendingTarget(null)}
                onConfirm={() => handleToggleStatus(pendingTarget)}
                confirming={busyId === pendingTarget?.id}
                title={
                    pendingTarget?.status === 1
                        ? t("admin.users.banTitle")
                        : t("admin.users.unbanTitle")
                }
                message={
                    pendingTarget?.status === 1
                        ? t("admin.users.banMessage", {
                              name: pendingTarget?.username,
                          })
                        : t("admin.users.unbanMessage", {
                              name: pendingTarget?.username,
                          })
                }
                confirmText={
                    pendingTarget?.status === 1
                        ? t("admin.users.ban")
                        : t("admin.users.unban")
                }
                cancelText={t("common.cancel")}
                danger={pendingTarget?.status === 1}
            />
        </div>
    );
};

export default AdminUsersPage;
