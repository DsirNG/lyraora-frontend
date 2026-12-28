import { useState } from "react";
import { createPortal } from "react-dom";
import { RefreshCw, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { reloadApp } from "./appUpdate";

export default function AppUpdateModal({ isOpen }) {
    const { t } = useTranslation();
    const [dismissed, setDismissed] = useState(false);

    if (!isOpen || dismissed) return null;

    const card = (
        <div
            role="status"
            aria-live="polite"
            aria-labelledby="app-update-title"
            className="fixed bottom-4 right-4 z-[1300] w-[min(320px,calc(100vw-2rem))] rounded-card border border-border bg-surface-elevated p-3.5 shadow-float"
        >
            <div className="flex items-start gap-3">
                <img
                    src="/lyraora-logo.svg?v=lyraora2"
                    alt="Lyraora"
                    className="mt-0.5 h-8 w-8 shrink-0 rounded-lg object-contain"
                />
                <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                        <div
                            id="app-update-title"
                            className="text-body font-semibold text-ink"
                        >
                            {t("common.appUpdate.title")}
                        </div>
                        <button
                            type="button"
                            onClick={() => setDismissed(true)}
                            aria-label={t("common.aria.close")}
                            className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
                        >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                    </div>
                    <div className="mt-0.5 text-caption leading-5 text-ink-muted">
                        {t("common.appUpdate.description")}
                    </div>
                    <div className="mt-2.5 flex justify-end">
                        <button
                            type="button"
                            onClick={reloadApp}
                            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-brand px-3 text-caption font-semibold text-brand-contrast transition-opacity hover:opacity-90"
                        >
                            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                            {t("common.appUpdate.refresh")}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );

    if (typeof document === "undefined") return card;
    return createPortal(card, document.body);
}
