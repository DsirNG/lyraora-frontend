import { useMemo, useRef, useState, useEffect } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Button from "@shared/ui/primitives/Button";
import PageSkeleton from "@shared/ui/feedback/PageSkeleton";
import CustomSelect from "@shared/ui/forms/CustomSelect";
import FormField from "@shared/ui/forms/FormField";
import ConfirmModal from "@shared/ui/overlays/ConfirmModal";
import { formInputCls } from "@shared/ui/forms/formStyles";
import { useToast } from "@shared/hooks/useToast";
import { adminService } from "../services/adminService";
import { useAdminResource } from "../hooks/useAdminResource";
import {
    OperationsHeader,
    Metric,
    MetricStrip,
    LoadError,
} from "../components/OperationsUI";
function AdminUserDetailPage() {
    const { id } = useParams();
    const [searchParams] = useSearchParams();
    const [direction, setDirection] = useState(searchParams.get("action") === "deduct" ? "deduct" : "grant");
    const actionKey = direction === "deduct" ? "deductPoints" : "grantPoints";
    const { t, i18n } = useTranslation();
    const toast = useToast();
    const params = useMemo(() => ({ id }), [id]);
    const { data, loading, error, reload } = useAdminResource(
        adminService.getUserOverview,
        params,
    );
    const [amount, setAmount] = useState(""),
        [reason, setReason] = useState(""),
        [confirm, setConfirm] = useState(false);
    const [pending, setPending] = useState(false),
        [notice, setNotice] = useState("");
    const [subTier, setSubTier] = useState("PLUS"),
        [subDays, setSubDays] = useState("30"),
        [subReason, setSubReason] = useState(""),
        [subConfirm, setSubConfirm] = useState(false),
        [subPending, setSubPending] = useState(false);
    const requestKey = useRef(null),
        subRequestKey = useRef(null),
        lock = useRef(false),
        subLock = useRef(false),
        lifetime = useRef(null);
    useEffect(() => {
        const controller = new AbortController();
        lifetime.current = controller;
        return () => controller.abort();
    }, []);
    const amountMilli = Math.round(Number(amount) * 1000);
    const valid =
        /^\d+(?:\.\d{1,3})?$/.test(amount) &&
        Number.isSafeInteger(amountMilli) &&
        amountMilli > 0 &&
        amountMilli <= 1000000000 &&
        reason.trim().length > 0 &&
        (direction !== "deduct" || amountMilli <= Number(data?.balanceMilli ?? 0));
    const grant = async () => {
        if (lock.current || !valid || !data) return;
        lock.current = true;
        setPending(true);
        setNotice("");
        // Retain the same request identity on an ambiguous timeout; edits create a new intent.
        requestKey.current ||= crypto.randomUUID();
        const signal = lifetime.current.signal;
        try {
            await (direction === "deduct" ? adminService.deductUserPoints : adminService.grantUserPoints)(
                id,
                {
                    amountMilli,
                    reason: reason.trim(),
                    requestId: requestKey.current,
                },
                { _silent: true, signal },
            );
            if (signal.aborted) return;
            requestKey.current = null;
            setAmount("");
            setReason("");
            setNotice(direction === "deduct" ? "deductSuccess" : "grantSuccess");
            setConfirm(false);
            reload();
        } catch {
            if (!signal.aborted) {
                setNotice("grantFailed");
                setConfirm(false);
            }
        } finally {
            lock.current = false;
            if (!signal.aborted) setPending(false);
        }
    };
    const durationDays = Number(subDays);
    const subValid =
        ["PLUS", "PRO", "ULTRA"].includes(subTier) &&
        /^\d+$/.test(subDays.trim()) &&
        Number.isSafeInteger(durationDays) &&
        durationDays >= 1 &&
        durationDays <= 3660 &&
        subReason.trim().length > 0;
    const grantSubscription = async () => {
        if (subLock.current || !subValid || !data) return;
        subLock.current = true;
        setSubPending(true);
        subRequestKey.current ||= crypto.randomUUID();
        const signal = lifetime.current.signal;
        try {
            await adminService.grantUserSubscription(
                id,
                {
                    tier: subTier,
                    durationDays,
                    reason: subReason.trim(),
                    requestId: subRequestKey.current,
                },
                { _silent: true, signal },
            );
            if (signal.aborted) return;
            subRequestKey.current = null;
            setSubReason("");
            setSubConfirm(false);
            toast.success(t("admin.ops.grantSubscriptionSuccess"));
            reload();
        } catch (err) {
            if (!signal.aborted) {
                setSubConfirm(false);
                toast.error(
                    err?.response?.data?.message ||
                        t("admin.ops.grantSubscriptionFailed"),
                );
            }
        } finally {
            subLock.current = false;
            if (!signal.aborted) setSubPending(false);
        }
    };
    if (!data && loading) return <PageSkeleton variant="detail" />;
    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col">
            <OperationsHeader
                title={data?.username || t("admin.ops.userDetail")}
                description={t("admin.ops.userDetailHint")}
                reload={reload}
                loading={loading}
            >
                <Link to={`/admin/agent-conversations?userId=${id}`} className="inline-flex h-9 items-center rounded-menu-item border border-border px-3 text-caption font-medium text-ink-secondary hover:bg-surface-hover">{t("conversationDiagnostics.userConversations")}</Link>
                <Link
                    to="/admin/users"
                    className="inline-flex h-9 items-center rounded-menu-item border border-border bg-surface-elevated px-3 text-caption font-medium text-ink-secondary shadow-subtle transition-colors hover:border-border-strong hover:bg-surface-hover hover:text-ink"
                >
                    {t("admin.ops.backUsers")}
                </Link>
            </OperationsHeader>
            <div className="min-h-0 flex-1 overflow-y-auto">
                {error && (
                    <div className="border-b border-border-subtle p-4 sm:px-6">
                        <LoadError reload={reload} />
                    </div>
                )}
                {data && (
                    <>
                        <MetricStrip flush cols="sm:grid-cols-2 lg:grid-cols-4">
                            <Metric
                                borderless
                                label={t("admin.ops.balance")}
                                value={data.balanceMilli}
                                format="points"
                            />
                            <Metric
                                borderless
                                label={t("admin.ops.subscriptionPoints")}
                                value={data.subscriptionMilli}
                                format="points"
                            />
                            <Metric
                                borderless
                                label={t("admin.ops.permanentPoints")}
                                value={data.permanentMilli}
                                format="points"
                            />
                            <Metric
                                borderless
                                label={t("admin.ops.smsEligiblePoints")}
                                value={data.smsEligibleMilli ?? 0}
                                format="points"
                            />
                        </MetricStrip>
                        <div className="grid divide-y divide-border-subtle xl:grid-cols-12 xl:divide-x xl:divide-y-0">
                            <section className="p-4 sm:p-6 xl:col-span-6">
                                <div className="text-title text-ink">
                                    {t("admin.ops.userDetail")}
                                </div>
                                <dl className="mt-4 divide-y divide-border-subtle">
                                    {[
                                        ["user", `#${data.id}`],
                                        [
                                            "loginMethods",
                                            [
                                                data.phoneBound
                                                    ? data.phoneMasked
                                                        ? `${t("admin.users.methodPhone")} (${data.phoneMasked})`
                                                        : t("admin.users.methodPhone")
                                                    : null,
                                                data.wechatBound
                                                    ? t("admin.users.methodWechat")
                                                    : null,
                                                data.email
                                                    ? t("admin.users.methodEmail")
                                                    : null,
                                            ]
                                                .filter(Boolean)
                                                .join(" / ") || null,
                                        ],
                                        ["email", data.email],
                                        ...(Math.max(
                                            0,
                                            Number(data.balanceMilli ?? 0) -
                                                Number(
                                                    data.smsEligibleMilli ?? 0,
                                                ),
                                        ) > 0
                                            ? [
                                                  [
                                                      "registrationBonusPoints",
                                                      String(
                                                          Math.max(
                                                              0,
                                                              Number(
                                                                  data.balanceMilli ??
                                                                      0,
                                                              ) -
                                                                  Number(
                                                                      data.smsEligibleMilli ??
                                                                          0,
                                                                  ),
                                                          ) / 1000,
                                                      ),
                                                  ],
                                              ]
                                            : []),
                                        ["tier", data.tier],
                                        [
                                            "tierExpiresAt",
                                            data.tierExpiresAt
                                                ? new Date(
                                                      data.tierExpiresAt,
                                                  ).toLocaleString(
                                                      i18n.language,
                                                  )
                                                : null,
                                        ],
                                        [
                                            "lastBilledAt",
                                            data.lastBilledAt
                                                ? new Date(
                                                      data.lastBilledAt,
                                                  ).toLocaleString(
                                                      i18n.language,
                                                  )
                                                : null,
                                        ],
                                    ].map(([key, value]) => (
                                        <div
                                            key={key}
                                            className="flex flex-wrap justify-between gap-3 py-3 text-caption first:pt-0 last:pb-0"
                                        >
                                            <dt className="text-ink-muted">
                                                {t(`admin.ops.${key}`)}
                                            </dt>
                                            <dd className="break-all font-medium tabular-nums text-ink">
                                                {value ||
                                                    t("admin.ops.notRecorded")}
                                            </dd>
                                        </div>
                                    ))}
                                </dl>
                                <div className="mt-5 flex flex-wrap gap-2 border-t border-border-subtle pt-4 text-caption">
                                    <Link
                                        to={`/admin/usage?userId=${id}`}
                                        className="rounded-menu-item border border-border-subtle bg-surface px-3 py-1.5 font-medium text-ink-secondary transition-colors hover:border-border-strong hover:bg-surface-hover hover:text-ink"
                                    >
                                        {t("admin.ops.usage")}
                                    </Link>
                                    <Link
                                        to={`/admin/orders?userId=${id}`}
                                        className="rounded-menu-item border border-border-subtle bg-surface px-3 py-1.5 font-medium text-ink-secondary transition-colors hover:border-border-strong hover:bg-surface-hover hover:text-ink"
                                    >
                                        {t("admin.ops.orders")}
                                    </Link>
                                    <Link
                                        to={`/admin/tasks?userId=${id}`}
                                        className="rounded-menu-item border border-border-subtle bg-surface px-3 py-1.5 font-medium text-ink-secondary transition-colors hover:border-border-strong hover:bg-surface-hover hover:text-ink"
                                    >
                                        {t("admin.ops.tasks")}
                                    </Link>
                                </div>
                            </section>
                            <form
                                className="space-y-4 p-4 sm:p-6 xl:col-span-6"
                                onSubmit={(event) => {
                                    event.preventDefault();
                                    if (valid && !pending) setConfirm(true);
                                }}
                            >
                                <div className="text-title text-ink">
                                    {t("admin.ops.grantPoints")}
                                </div>
                                <div className="text-caption text-ink-muted">
                                    {t("admin.ops.grantHint")}
                                </div>
                                <FormField
                                    htmlFor="points-direction"
                                    label={t("admin.ops.adjustmentType")}
                                >
                                    <CustomSelect
                                        id="points-direction"
                                        value={direction}
                                        disabled={pending}
                                        placeholder={t(
                                            "admin.ops.adjustmentType",
                                        )}
                                        options={[
                                            {
                                                value: "grant",
                                                label: t(
                                                    "admin.ops.grantPoints",
                                                ),
                                            },
                                            {
                                                value: "deduct",
                                                label: t(
                                                    "admin.ops.deductPoints",
                                                ),
                                            },
                                        ]}
                                        onChange={(nextValue) => {
                                            setDirection(nextValue);
                                            requestKey.current = null;
                                            setNotice("");
                                        }}
                                    />
                                </FormField>
                                <FormField
                                    htmlFor="grant-amount"
                                    label={t("admin.ops.grantAmount")}
                                >
                                    <input
                                        id="grant-amount"
                                        type="number"
                                        min="0.001"
                                        max="1000000"
                                        step="0.001"
                                        required
                                        value={amount}
                                        disabled={pending}
                                        className={formInputCls}
                                        onChange={(event) => {
                                            setAmount(event.target.value);
                                            requestKey.current = null;
                                            setNotice("");
                                        }}
                                    />
                                </FormField>
                                <FormField
                                    htmlFor="grant-reason"
                                    label={t("admin.ops.reason")}
                                >
                                    <input
                                        id="grant-reason"
                                        required
                                        maxLength={200}
                                        value={reason}
                                        disabled={pending}
                                        className={formInputCls}
                                        onChange={(event) => {
                                            setReason(event.target.value);
                                            requestKey.current = null;
                                            setNotice("");
                                        }}
                                    />
                                </FormField>
                                <Button
                                    type="submit"
                                    disabled={!valid || pending}
                                    loading={pending}
                                >
                                    {t(`admin.ops.${actionKey}`)}
                                </Button>
                                {notice && (
                                    <div
                                        role="status"
                                        className={`text-caption ${notice === "grantSuccess" ? "text-success-fg" : "text-danger-fg"}`}
                                    >
                                        {t(`admin.ops.${notice}`)}
                                    </div>
                                )}
                            </form>
                        </div>
                        <div className="border-t border-border-subtle p-4 sm:p-6">
                            <form
                                className="max-w-xl space-y-4"
                                onSubmit={(event) => {
                                    event.preventDefault();
                                    if (subValid && !subPending) setSubConfirm(true);
                                }}
                            >
                                <div className="text-title text-ink">
                                    {t("admin.ops.grantSubscription")}
                                </div>
                                <div className="text-caption text-ink-muted">
                                    {t("admin.ops.grantSubscriptionHint")}
                                </div>
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <FormField
                                        htmlFor="sub-tier"
                                        label={t("admin.ops.subscriptionTier")}
                                    >
                                        <CustomSelect
                                            id="sub-tier"
                                            value={subTier}
                                            disabled={subPending}
                                            options={[
                                                { value: "PLUS", label: "PLUS" },
                                                { value: "PRO", label: "PRO" },
                                                { value: "ULTRA", label: "ULTRA" },
                                            ]}
                                            onChange={(nextValue) => {
                                                setSubTier(nextValue);
                                                subRequestKey.current = null;
                                            }}
                                        />
                                    </FormField>
                                    <FormField
                                        htmlFor="sub-days"
                                        label={t("admin.ops.subscriptionDays")}
                                    >
                                        <input
                                            id="sub-days"
                                            type="number"
                                            min="1"
                                            max="3660"
                                            step="1"
                                            required
                                            value={subDays}
                                            disabled={subPending}
                                            className={formInputCls}
                                            onChange={(event) => {
                                                setSubDays(event.target.value);
                                                subRequestKey.current = null;
                                            }}
                                        />
                                    </FormField>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {[30, 90, 365].map((preset) => (
                                        <button
                                            key={preset}
                                            type="button"
                                            disabled={subPending}
                                            onClick={() => {
                                                setSubDays(String(preset));
                                                subRequestKey.current = null;
                                            }}
                                            className="rounded-menu-item border border-border-subtle bg-surface px-2.5 py-1 text-micro font-medium text-ink-secondary hover:border-border-strong hover:bg-surface-hover hover:text-ink"
                                        >
                                            {t("admin.ops.subscriptionDaysPreset", { days: preset })}
                                        </button>
                                    ))}
                                </div>
                                <FormField
                                    htmlFor="sub-reason"
                                    label={t("admin.ops.reason")}
                                >
                                    <input
                                        id="sub-reason"
                                        required
                                        maxLength={200}
                                        value={subReason}
                                        disabled={subPending}
                                        className={formInputCls}
                                        onChange={(event) => {
                                            setSubReason(event.target.value);
                                            subRequestKey.current = null;
                                        }}
                                    />
                                </FormField>
                                <Button
                                    type="submit"
                                    disabled={!subValid || subPending}
                                    loading={subPending}
                                >
                                    {t("admin.ops.grantSubscription")}
                                </Button>
                            </form>
                        </div>
                    </>
                )}
            </div>
            <ConfirmModal
                isOpen={confirm}
                onClose={() => {
                    if (!pending) setConfirm(false);
                }}
                onConfirm={grant}
                confirming={pending}
                title={t(`admin.ops.${actionKey}`)}
                danger={direction === "deduct"}
                message={t(direction === "deduct" ? "admin.ops.deductConfirm" : "admin.ops.grantConfirm", {
                    amount,
                    user: data?.username,
                })}
                confirmText={t(`admin.ops.${actionKey}`)}
            />
            <ConfirmModal
                isOpen={subConfirm}
                onClose={() => {
                    if (!subPending) setSubConfirm(false);
                }}
                onConfirm={grantSubscription}
                confirming={subPending}
                title={t("admin.ops.grantSubscription")}
                message={t("admin.ops.grantSubscriptionConfirm", {
                    tier: subTier,
                    days: durationDays,
                    user: data?.username,
                })}
                confirmText={t("admin.ops.grantSubscription")}
            />
        </div>
    );
}

export default function AdminUserDetailRoute() {
    const { id } = useParams();
    return <AdminUserDetailPage key={id} />;
}
