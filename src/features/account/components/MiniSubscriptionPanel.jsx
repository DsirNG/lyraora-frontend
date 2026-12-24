import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuthSession } from "@features/auth";
import Button from "@shared/ui/primitives/Button";
import PageSkeleton from "@shared/ui/feedback/PageSkeleton";
import { miniPaymentService } from "../services/miniPaymentService";
import { pointsService, formatPoints } from "../services/pointsService";
import { activeTier, canBuyTier, money } from "../utils/miniPayment";
import MiniPaymentQrModal from "./MiniPaymentQrModal";

function SubscriptionContent({ userInfo, refresh }) {
    const { t, i18n } = useTranslation();
    const [data, setData] = useState(null);
    const [error, setError] = useState(false);
    const [loading, setLoading] = useState(false);
    const [target, setTarget] = useState(null);
    const request = useRef(null);
    const load = useCallback(async () => {
        request.current?.abort();
        const controller = new AbortController();
        request.current = controller;
        setLoading(true);
        setError(false);
        try {
            const [catalog, wallet] = await Promise.all([
                miniPaymentService.catalog({ signal: controller.signal }),
                pointsService.overview({ signal: controller.signal, _silent: true, dedupe: false }),
            ]);
            if (!controller.signal.aborted) setData({ catalog, wallet });
        } catch {
            if (!controller.signal.aborted) setError(true);
        } finally { if (!controller.signal.aborted) setLoading(false); }
    }, []);
    useEffect(() => { void load(); return () => request.current?.abort(); }, [load]);
    const onPaid = useCallback(async () => { await Promise.all([load(), refresh()]); }, [load, refresh]);
    const tier = activeTier(userInfo?.tier, userInfo?.tierExpiresAt);
    if (!data && !error) return <PageSkeleton variant="cards" compact />;
    if (!data) return <div role="alert" className="space-y-3"><div>{t("webAccount.loadFailed")}</div><Button loading={loading} onClick={load}>{t("webAccount.retry")}</Button></div>;
    return (
        <section className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <div className="text-caption text-ink-muted">{t("webAccount.currentPlan")}</div>
                    <div className="mt-1 flex items-center gap-2.5">
                        <span className="text-display font-bold tracking-tight text-ink">{tier}</span>
                        <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-micro font-medium text-ink-secondary">
                            {tier === "FREE"
                                ? t("webAccount.freePlan")
                                : userInfo?.tierExpiresAt
                                  ? t("webAccount.expires", {
                                        date: userInfo.tierExpiresAt.slice(0, 10),
                                    })
                                  : t("webAccount.permanentPlan")}
                        </span>
                    </div>
                </div>
                <Button variant="ghost" size="sm" loading={loading} onClick={onPaid} className="rounded-full">{t("webAccount.refresh")}</Button>
            </div>
            {error ? <div role="alert" className="text-caption text-danger-fg">{t("webAccount.loadFailed")}</div> : null}
            {(() => {
                const smsEligible = data.wallet.smsEligibleBalance ?? data.wallet.balance ?? 0;
                const bonusPoints = Math.max(0, Number(data.wallet.balance ?? 0) - Number(smsEligible));
                return (
                    <div className="space-y-2">
                        <div className="grid grid-cols-2 overflow-hidden rounded-card border border-border-subtle bg-surface/60 divide-y divide-border-subtle sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                            {[
                                ["balance", data.wallet.balance],
                                ["subscriptionBalance", data.wallet.subscriptionBalance],
                                ["permanentBalance", data.wallet.permanentBalance],
                                ["smsEligibleBalance", smsEligible],
                            ].map(([key, value], index) => (
                                <div
                                    key={key}
                                    className={`px-4 py-3.5 ${index % 2 === 1 ? "border-l border-border-subtle sm:border-l-0" : ""}`}
                                >
                                    <div className="text-micro font-medium text-ink-muted">{t(`webAccount.${key}`)}</div>
                                    <div className="mt-1 text-title font-semibold tabular-nums text-ink">{formatPoints(value)}</div>
                                </div>
                            ))}
                        </div>
                        {bonusPoints > 0 ? (
                            <div className="text-micro text-ink-muted">
                                {t("webAccount.registrationBonusNote", { points: formatPoints(bonusPoints) })}
                            </div>
                        ) : null}
                    </div>
                );
            })()}
            {data.wallet.nextExpiry ? <div className="text-micro text-ink-muted">{t("webAccount.pointsExpiry", { date: data.wallet.nextExpiry.slice(0, 10) })}</div> : null}
            {!data.catalog.enabled ? <div role="status" className="rounded-control bg-surface-muted px-3.5 py-2.5 text-caption text-ink-muted">{t("webAccount.unavailable")}</div> : null}
            {["subscription", "points"].map(kind => <div key={kind} className="space-y-3">
                <div>
                    <div className="text-title text-ink">{t(kind === "points" ? "webAccount.pointsCards" : "webAccount.choosePlan")}</div>
                    {kind === "points" ? <div className="mt-0.5 text-caption text-ink-muted">{t("webAccount.pointsRule")}</div> : null}
                </div>
                <div className="grid gap-3.5 sm:grid-cols-2">
                    {data.catalog.products.filter(product => (product.kind || "subscription") === kind).map(product => {
                        const allowed = kind === "points" ? tier !== "FREE" : canBuyTier(tier, product.tier);
                        return <article key={product.productId} className="flex min-w-0 flex-col justify-between gap-4 rounded-card border border-border bg-surface-elevated p-4 shadow-subtle transition-colors hover:border-border-strong">
                            <div className="space-y-1.5">
                                <div className="text-caption font-semibold uppercase tracking-wide text-ink-secondary">{kind === "points" ? t("webAccount.pointsQuantity", { points: product.points ?? 0 }) : product.tier}</div>
                                <div className="text-display font-bold tabular-nums text-ink">{money(product.goodsPrice, i18n.language)}</div>
                                {kind !== "points" ? <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1 text-micro text-ink-muted"><span>{t("webAccount.duration", { days: product.durationDays })}</span><span>·</span><span>{t("webAccount.planPoints", { points: product.points ?? 0 })}</span></div> : null}
                            </div>
                            <Button variant={allowed ? "ink" : "outline"} size="sm" block disabled={!allowed || !data.catalog.enabled} onClick={() => setTarget({ productId: product.productId })} className="rounded-full">{!allowed ? t(kind === "points" ? "webAccount.subscriberOnly" : tier === product.tier ? "webAccount.currentPlan" : "webAccount.upgradeOnly") : t("webAccount.scanPay")}</Button>
                        </article>;
                    })}
                </div>
            </div>)}
            {target ? <MiniPaymentQrModal target={target} onClose={() => setTarget(null)} onPaid={onPaid} /> : null}
        </section>
    );
}
export default function MiniSubscriptionPanel() {
    const { userInfo, refresh } = useAuthSession();
    return <SubscriptionContent key={userInfo?.id} userInfo={userInfo} refresh={refresh} />;
}
