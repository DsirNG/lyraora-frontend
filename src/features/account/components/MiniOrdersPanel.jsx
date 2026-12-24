import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuthSession } from "@features/auth";
import Button from "@shared/ui/primitives/Button";
import PageSkeleton from "@shared/ui/feedback/PageSkeleton";
import ConfirmModal from "@shared/ui/overlays/ConfirmModal";
import { miniPaymentService } from "../services/miniPaymentService";
import { countdown, money, orderState, utcTime } from "../utils/miniPayment";
import MiniPaymentQrModal from "./MiniPaymentQrModal";

const refundReasons = { APPLE: "apple", EXPIRED: "expired", LEGACY: "legacy", REVIEW: "review", NO_REMAINING: "none", NOT_DELIVERED: "notDelivered", REFUND_EXISTS: "exists" };
function OrdersContent({ refresh }) {
    const { t, i18n } = useTranslation();
    const [records, setRecords] = useState(null);
    const [cursor, setCursor] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState(null);
    const [busy, setBusy] = useState(null);
    const [quote, setQuote] = useState(null);
    const [target, setTarget] = useState(null);
    const [now, setNow] = useState(Date.now());
    const offset = useRef(0);
    const request = useRef(null);
    const action = useRef(null);
    const lock = useRef(false);
    const load = useCallback(async (before) => {
        request.current?.abort();
        const controller = new AbortController();
        request.current = controller;
        const config = { signal: controller.signal };
        setLoading(true);
        setError("");
        try {
            const page = await miniPaymentService.orders(before, config);
            // Refresh nonterminal records using the same reconciliation APIs as the mini program.
            const results = await Promise.allSettled(page.records.map(async (order) => {
                if (order.refund && !["SUCCEEDED", "FAILED"].includes(order.refund.status)) {
                    return { ...order, refund: await miniPaymentService.refundStatus(order.outTradeNo, config) };
                }
                if (order.status === "PENDING") return { ...order, ...await miniPaymentService.reconcile(order.outTradeNo, config) };
                return order;
            }));
            if (controller.signal.aborted) return;
            const rows = results.map((result, index) => result.status === "fulfilled" ? result.value : page.records[index]);
            if (results.some(result => result.status === "rejected")) setError("checkFailed");
            offset.current = page.serverNow ? Date.parse(page.serverNow) - Date.now() : 0;
            setNow(Date.now() + offset.current);
            setRecords(previous => before ? [...previous, ...rows.filter(row => !previous.some(old => old.outTradeNo === row.outTradeNo))] : rows);
            setCursor(page.nextCursor);
        } catch {
            if (!controller.signal.aborted) setError("loadFailed");
        } finally { if (!controller.signal.aborted) setLoading(false); }
    }, []);
    useEffect(() => {
        void load();
        const resume = () => { if (document.visibilityState !== "hidden" && !lock.current) void load(); };
        window.addEventListener("focus", resume);
        const timer = setInterval(() => { if (document.visibilityState !== "hidden") setNow(Date.now() + offset.current); }, 1000);
        return () => {
            request.current?.abort();
            action.current?.abort();
            clearInterval(timer);
            window.removeEventListener("focus", resume);
        };
    }, [load]);
    useEffect(() => {
        const pending = records?.filter(order => order.status === "PENDING" || (order.refund && !["SUCCEEDED", "FAILED"].includes(order.refund.status)));
        if (!pending?.length) return undefined;
        const controller = new AbortController();
        let syncing = false;
        const sync = async () => {
            if (syncing || lock.current || loading || document.visibilityState === "hidden") return;
            syncing = true;
            try {
                const updates = await Promise.allSettled(pending.map(async order => order.refund
                    ? { ...order, refund: await miniPaymentService.refundStatus(order.outTradeNo, { signal: controller.signal }) }
                    : { ...order, ...await miniPaymentService.reconcile(order.outTradeNo, { signal: controller.signal }) }));
                if (controller.signal.aborted) return;
                setRecords(previous => previous.map(order => {
                    const index = pending.indexOf(order);
                    const result = updates[index];
                    return result?.status === "fulfilled" ? result.value : order;
                }));
                if (updates.some(result => result.status === "rejected")) setError("checkFailed");
            } finally { syncing = false; }
        };
        const timer = setInterval(() => { void sync(); }, 15000);
        return () => { controller.abort(); clearInterval(timer); };
    }, [records, loading]);
    const onPaid = useCallback(async () => { await Promise.all([load(), refresh()]); }, [load, refresh]);
    const askRefund = async (order) => {
        if (lock.current) return;
        lock.current = true;
        const controller = new AbortController();
        action.current = controller;
        setBusy(order.outTradeNo);
        setNotice(null);
        try {
            const result = await miniPaymentService.refundQuote(order.outTradeNo, { signal: controller.signal });
            if (controller.signal.aborted) return;
            if (result.eligible) setQuote({ order, ...result });
            else setNotice(refundReasons[result.reason] || "review");
        } catch {
            if (!controller.signal.aborted) setError("actionFailed");
        } finally { lock.current = false; if (!controller.signal.aborted) setBusy(null); }
    };
    const confirmRefund = async () => {
        if (lock.current || !quote) return;
        lock.current = true;
        const controller = new AbortController();
        action.current = controller;
        setBusy(quote.order.outTradeNo);
        try {
            await miniPaymentService.refund(quote.order.outTradeNo, quote.amount, { signal: controller.signal });
            if (controller.signal.aborted) return;
            setQuote(null);
            setNotice("submitted");
            await onPaid();
        } catch (cause) {
            if (!controller.signal.aborted) setError(cause?.response?.data?.message || "actionFailed");
        } finally { lock.current = false; if (!controller.signal.aborted) setBusy(null); }
    };
    const date = (value) => Number.isFinite(utcTime(value)) ? new Date(utcTime(value)).toLocaleString(i18n.language) : "—";
    if (!records && !error) return <PageSkeleton variant="list" compact />;
    return (
        <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3"><div className="text-title text-ink">{t("webAccount.orders")}</div><Button variant="ghost" size="sm" loading={loading} disabled={Boolean(busy)} onClick={() => load()} className="rounded-full">{t("webAccount.refresh")}</Button></div>
            {error ? <div role="alert" className="space-y-2 text-caption text-danger-fg"><div>{["loadFailed", "checkFailed", "actionFailed"].includes(error) ? t(`webAccount.${error}`) : error}</div><Button variant="ghost" size="sm" loading={loading} onClick={() => load()}>{t("webAccount.retry")}</Button></div> : null}
            {notice ? <div role="status" className="rounded-control bg-surface-muted p-3 text-caption text-ink-secondary">{t(`webAccount.refundReason.${notice}`)}</div> : null}
            {records?.length === 0 ? <div className="rounded-card border border-dashed border-border bg-surface/40 py-10 text-center text-caption text-ink-muted">{t("webAccount.noOrders")}</div> : null}
            {records?.map(order => {
                const status = orderState(order, now);
                return <article key={order.outTradeNo} className="space-y-3 rounded-card border border-border bg-surface-elevated p-4 shadow-subtle">
                    <div className="flex flex-wrap items-center justify-between gap-2"><div className="text-body font-semibold text-ink">{order.kind === "points" ? t("webAccount.pointsQuantity", { points: order.points }) : t("webAccount.planName", { tier: order.tier })}</div><div className="rounded-full bg-surface-muted px-2.5 py-0.5 text-micro font-medium text-ink-secondary">{t(`webAccount.orderStatus.${status}`, { defaultValue: status })}</div></div>
                    <dl className="divide-y divide-border-subtle text-caption">
                        {[["amount", money(order.amount, i18n.language)], ["orderNo", order.outTradeNo], ["createdAt", date(order.createdAt)], ...(order.paidAt ? [["paidAt", date(order.paidAt)]] : []), ...(order.refund ? [["refundAmount", money(order.refund.refundFee, i18n.language)]] : [])].map(([key, value]) => <div key={key} className="flex flex-wrap justify-between gap-2 py-1.5 first:pt-0 last:pb-0"><dt className="text-ink-muted">{t(`webAccount.${key}`)}</dt><dd className="min-w-0 break-all font-mono text-micro tabular-nums text-ink">{value}</dd></div>)}
                    </dl>
                    <div className="flex flex-wrap items-center justify-end gap-2.5">
                        {status === "PENDING" ? <><span className="text-micro tabular-nums text-ink-muted">{t("webAccount.timeLeft", { time: countdown(order, now) })}</span><Button variant="ink" size="sm" disabled={Boolean(busy)} onClick={() => setTarget({ productId: order.productId, quantity: order.quantity, outTradeNo: order.outTradeNo })} className="rounded-full">{t("webAccount.scanPay")}</Button></> : null}
                        {order.status === "DELIVERED" && !order.refund ? <Button variant="outline" size="sm" loading={busy === order.outTradeNo} disabled={Boolean(busy)} onClick={() => askRefund(order)} className="rounded-full">{t("webAccount.refund")}</Button> : null}
                    </div>
                </article>;
            })}
            {cursor ? <Button block variant="ghost" loading={loading} disabled={Boolean(busy)} onClick={() => load(cursor)}>{t("webAccount.more")}</Button> : null}
            <div className="text-caption leading-relaxed text-ink-muted">{t("webAccount.orderRules")}</div>
            <ConfirmModal isOpen={Boolean(quote)} title={t("webAccount.refundTitle")} confirming={Boolean(busy)} onClose={() => { if (!lock.current) setQuote(null); }} onConfirm={confirmRefund}>
                {quote ? <div className="space-y-3 text-caption text-ink-secondary"><div>{t("webAccount.refundBody", { remaining: quote.remainingPoints ?? 0, original: quote.originalPoints ?? 0, amount: money(quote.amount, i18n.language) })}</div>{quote.terminatesSubscription ? <div>{t("webAccount.refundEndsPlan")}</div> : null}{error ? <div role="alert" className="text-danger-fg">{error === "actionFailed" ? t("webAccount.actionFailed") : error}</div> : null}</div> : null}
            </ConfirmModal>
            {target ? <MiniPaymentQrModal target={target} onClose={() => { setTarget(null); void load(); }} onPaid={onPaid} /> : null}
        </section>
    );
}
export default function MiniOrdersPanel() {
    const { userInfo, refresh } = useAuthSession();
    return <OrdersContent key={userInfo?.id} refresh={refresh} />;
}
