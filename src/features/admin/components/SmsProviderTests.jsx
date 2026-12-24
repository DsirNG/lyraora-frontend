import { useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import { useTranslation } from "react-i18next";
import Button from "@shared/ui/primitives/Button";
import { adminService } from "../services/adminService";

const toBool = (value) => value === true || value === "true";

export default function SmsProviderTests({ disabled = false, fields = [] }) {
    const { t } = useTranslation();
    const [pending, setPending] = useState(null);
    const [results, setResults] = useState({});
    const lock = useRef(false);
    const lifetime = useRef(null);

    useEffect(() => {
        const controller = new AbortController();
        lifetime.current = controller;
        return () => controller.abort();
    }, []);

    const fieldValue = (key) => fields.find((item) => item.key === key)?.value;

    const runProbe = async (provider) => {
        if (disabled || lock.current) return;
        lock.current = true;
        setPending(provider);
        const signal = lifetime.current.signal;
        try {
            const res = await adminService.testSmsProvider(provider, { signal, _silent: true });
            if (signal.aborted) return;
            const data = res?.data ?? res;
            setResults((prev) => ({ ...prev, [provider]: data }));
        } catch (error) {
            if (!signal.aborted) {
                setResults((prev) => ({
                    ...prev,
                    [provider]: {
                        ok: false,
                        message: error?.response?.data?.message || error?.message || "",
                    },
                }));
            }
        } finally {
            lock.current = false;
            if (!signal.aborted) setPending(null);
        }
    };

    const cards = [
        {
            id: "herosms",
            title: "HeroSMS",
            enabled: toBool(fieldValue("HERO_SMS_ENABLED")),
            note: t("smsProviderTests.heroNote"),
        },
        {
            id: "bee",
            title: "Bee-SMS",
            enabled: toBool(fieldValue("BEE_SMS_ENABLED")),
            note: t("smsProviderTests.beeNote"),
        },
    ];

    return (
        <section className="space-y-3 rounded-card border border-border bg-surface p-4">
            <div>
                <h2 className="text-title text-ink">{t("smsProviderTests.title")}</h2>
                <p className="mt-1 text-caption text-ink-muted">{t("smsProviderTests.description")}</p>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
                {cards.map((card) => {
                    const result = results[card.id];
                    return (
                        <div
                            key={card.id}
                            className="space-y-3 rounded-control border border-border-subtle bg-canvas p-3.5"
                        >
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-body font-medium text-ink">{card.title}</span>
                                <span
                                    className={`rounded-full px-2 py-0.5 text-micro ${
                                        card.enabled
                                            ? "bg-success-soft text-success-fg"
                                            : "bg-surface-muted text-ink-muted"
                                    }`}
                                >
                                    {card.enabled ? t("smsProviderTests.enabled") : t("smsProviderTests.disabled")}
                                </span>
                            </div>
                            <p className="text-caption text-ink-muted">{card.note}</p>
                            <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                loading={pending === card.id}
                                disabled={disabled || Boolean(pending)}
                                onClick={() => runProbe(card.id)}
                            >
                                {t("smsProviderTests.testButton")}
                            </Button>
                            {result ? (
                                result.ok ? (
                                    <p role="status" className="text-caption text-success-fg">
                                        {t("smsProviderTests.success", {
                                            balance: Number(result.balanceUsd).toFixed(2),
                                        })}
                                    </p>
                                ) : (
                                    <p role="alert" className="text-caption text-danger-fg">
                                        {t("smsProviderTests.failed", {
                                            message: result.message || "",
                                        })}
                                    </p>
                                )
                            ) : null}
                        </div>
                    );
                })}
            </div>
        </section>
    );
}

SmsProviderTests.propTypes = {
    disabled: PropTypes.bool,
    fields: PropTypes.arrayOf(
        PropTypes.shape({
            key: PropTypes.string.isRequired,
            value: PropTypes.any,
        }),
    ),
};
