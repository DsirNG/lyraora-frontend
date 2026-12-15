import React, { useState, useEffect, useCallback } from "react";
import { useTranslation } from "react-i18next";
import Drawer from "@shared/ui/overlays/Drawer";
import ConfirmModal from "@shared/ui/overlays/ConfirmModal";
import Button from "@shared/ui/primitives/Button";
import { useToast } from "@shared/hooks/useToast";
import { adminService } from "../services/adminService";
const show = (a, scale = 1) =>
    a.map((v) => (v === null ? "—" : v / scale)).join(" / ");
export default function OfficialPrices({ onClose, reload, prices }) {
    const { t } = useTranslation();
    const toast = useToast();
    const [state, set] = useState(null),
        [busy, setBusy] = useState(false),
        [pending, confirm] = useState(null),
        [onlyNew, filter] = useState(false);
    const run = useCallback(
        async (payload) => {
            setBusy(true);
            try {
                const result = await adminService.officialPrices(payload);
                set(result);
                if (payload) await reload();
            } catch (e) {
                toast.error(e.message || t("admin.pricing.loadFailed"));
            } finally {
                setBusy(false);
                confirm(null);
            }
        },
        [reload, t, toast],
    );
    useEffect(() => {
        run();
    }, [run]);
    const label = (k) => t("admin.pricing." + k);
    const unknown = prices.filter(
        (p) =>
            p.billingMode === "TOKEN" &&
            !state?.rows.some((r) => r.model === p.model),
    );
    return (
        <Drawer
            isOpen
            onClose={onClose}
            title={label("official")}
            width="max-w-4xl"
        >
            <div className="space-y-3 text-caption text-ink-secondary">
                <div className="flex flex-wrap gap-2">
                    <Button
                        size="sm"
                        disabled={busy}
                        onClick={() => run({ action: "sync" })}
                    >
                        {label("syncNow")}
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => filter(!onlyNew)}
                    >
                        {label(onlyNew ? "showAll" : "discover")}
                    </Button>
                </div>
                <p>{label("syncHint")}</p>
                {busy && <p role="status">{label("syncBusy")}</p>}
                {state && (
                    <>
                        <form
                            key={JSON.stringify(state.config)}
                            className="flex flex-wrap items-end gap-3"
                            onSubmit={(e) => {
                                e.preventDefault();
                                const f = new FormData(e.currentTarget);
                                confirm({
                                    action: "config",
                                    factor: Number(f.get("factor")),
                                    fx: f.get("fx")
                                        ? Number(f.get("fx"))
                                        : null,
                                });
                            }}
                        >
                            <label>
                                {label("factor")}
                                <input
                                    className="block w-24 rounded-control border border-border bg-surface p-2"
                                    name="factor"
                                    type="number"
                                    min="0.01"
                                    max="100"
                                    step="0.01"
                                    required
                                    defaultValue={state.config.factor}
                                />
                            </label>
                            <label>
                                {label("exchange")}
                                <input
                                    className="block w-36 rounded-control border border-border bg-surface p-2"
                                    type="number"
                                    name="fx"
                                    min="4"
                                    max="12"
                                    step="any"
                                    placeholder={
                                        state.config.last_fx?.toFixed(4) ||
                                        "ECB"
                                    }
                                    defaultValue={state.config.fx ?? ""}
                                />
                            </label>
                            <Button type="submit" disabled={busy} size="sm">
                                {t("common.save")}
                            </Button>
                        </form>
                        {state.logs[0] && (
                            <p>
                                {state.logs[0].created} UTC ·{" "}
                                {Object.entries(
                                    JSON.parse(state.logs[0].detail),
                                )
                                    .map(
                                        ([key, v]) =>
                                            `${key}: ${v === "unavailable" ? label("unavailable") : v}`,
                                    )
                                    .join(" · ")}
                            </p>
                        )}
                        <p>{label("order")}</p>
                        {state.rows
                            .filter((r) => !onlyNew || !r.billing_mode)
                            .map((r) => (
                                <section
                                    key={r.model}
                                    className="space-y-1 border-t border-border py-2"
                                >
                                    <div className="flex flex-wrap items-center gap-2">
                                        <strong className="text-ink">
                                            {r.model}
                                        </strong>
                                        <a
                                            className="underline"
                                            href={state.feeds[r.provider]}
                                            target="_blank"
                                            rel="noreferrer"
                                        >
                                            {r.provider} · {r.quote.tier}
                                        </a>
                                        <span>
                                            {label(
                                                r.missing
                                                    ? "missing"
                                                    : !r.billing_mode
                                                      ? "discover"
                                                      : r.following
                                                        ? "following"
                                                        : "locked",
                                            )}
                                        </span>
                                        {r.review && (
                                            <strong>
                                                {label("alertPrice")}
                                            </strong>
                                        )}
                                        <time>
                                            {new Date(r.seen).toLocaleString()}
                                        </time>
                                    </div>
                                    <div>
                                        {r.quote.currency} {show(r.quote.rates)}{" "}
                                        · {label("currentPrice")} ¥
                                        {show(r.current, 10)} →{" "}
                                        {r.blocked
                                            ? "—"
                                            : "¥" + show(r.proposed, 10)}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <form
                                            onSubmit={(e) => {
                                                e.preventDefault();
                                                const value = new FormData(
                                                    e.currentTarget,
                                                ).get("value");
                                                run({
                                                    action: "factor",
                                                    model: r.model,
                                                    factor: value
                                                        ? Number(value)
                                                        : null,
                                                });
                                            }}
                                        >
                                            <input
                                                aria-label={label("factor")}
                                                name="value"
                                                type="number"
                                                min="0.01"
                                                max="100"
                                                step="0.01"
                                                className="w-20 rounded-control border border-border bg-surface p-1"
                                                placeholder={String(
                                                    state.config.factor,
                                                )}
                                                defaultValue={r.factor ?? ""}
                                            />
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                disabled={busy}
                                                type="submit"
                                            >
                                                {label("saveFactor")}
                                            </Button>
                                        </form>
                                        <Button
                                            size="sm"
                                            disabled={busy || r.blocked}
                                            onClick={() =>
                                                confirm({
                                                    action: "apply",
                                                    model: r.model,
                                                    current: r.current,
                                                    proposed: r.proposed,
                                                })
                                            }
                                        >
                                            {label("apply")}
                                        </Button>
                                        {!!r.following && (
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                disabled={busy}
                                                onClick={() =>
                                                    run({
                                                        action: "lock",
                                                        model: r.model,
                                                    })
                                                }
                                            >
                                                {label("lock")}
                                            </Button>
                                        )}
                                    </div>
                                </section>
                            ))}
                        {unknown.length > 0 && (
                            <p>
                                {label("unmatched")}:{" "}
                                {unknown.map((p) => p.model).join(", ")}
                            </p>
                        )}
                        <details>
                            <summary>{label("history")}</summary>
                            {state.logs.map((l) => (
                                <p key={l.id}>
                                    {l.created} UTC · {l.detail}
                                </p>
                            ))}
                            {state.history.map((h) => (
                                <div key={h.id}>
                                    {h.created} UTC · {h.model} · ¥
                                    {show(JSON.parse(h.previous), 10)} → ¥
                                    {show(JSON.parse(h.replacement), 10)}{" "}
                                    <Button
                                        size="sm"
                                        disabled={busy}
                                        onClick={() =>
                                            confirm({
                                                action: "rollback",
                                                model: h.model,
                                                id: h.id,
                                                proposed: JSON.parse(
                                                    h.previous,
                                                ),
                                            })
                                        }
                                    >
                                        {label("rollback")}
                                    </Button>
                                </div>
                            ))}
                        </details>
                    </>
                )}
            </div>
            <ConfirmModal
                isOpen={!!pending}
                title={label("confirmRate")}
                message={
                    pending?.proposed
                        ? `${pending.model} · ¥${show(pending.proposed, 10)} / 1M`
                        : label("configWarning")
                }
                confirming={busy}
                onClose={() => confirm(null)}
                onConfirm={() => run(pending)}
            />
        </Drawer>
    );
}
