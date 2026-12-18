import { createPortal } from "react-dom";
import { RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { reloadApp } from "./appUpdate";

export default function AppUpdateModal({ isOpen }) {
    const { t } = useTranslation();

    if (!isOpen) return null;

    const modal = (
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="app-update-title"
            className="fixed inset-0 z-[1300] flex items-center justify-center bg-black/15 p-4 backdrop-blur-[1px]"
        >
            <div className="w-full max-w-[340px] rounded-2xl border border-border bg-surface-elevated p-5 shadow-float">
                <div className="flex items-start gap-3.5">
                    <img
                        src="/lyraora-logo.svg?v=lyraora2"
                        alt="Lyraora"
                        className="h-10 w-10 shrink-0 rounded-xl object-contain"
                    />
                    <div className="min-w-0 flex-1">
                        <h2
                            id="app-update-title"
                            className="text-body font-semibold text-ink"
                        >
                            {t("common.appUpdate.title")}
                        </h2>
                        <p className="mt-1 text-caption leading-5 text-ink-muted">
                            {t("common.appUpdate.description")}
                        </p>
                    </div>
                </div>
                <div className="mt-4 flex justify-end">
                    <button
                        type="button"
                        onClick={reloadApp}
                        className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 text-caption font-semibold text-brand-contrast transition-opacity hover:opacity-90"
                    >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        {t("common.appUpdate.refresh")}
                    </button>
                </div>
            </div>
        </div>
    );

    if (typeof document === "undefined") return modal;
    return createPortal(modal, document.body);
}
