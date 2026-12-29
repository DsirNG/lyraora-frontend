import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Button from "@shared/ui/primitives/Button";
import { ArrowUpRight, Download } from "lucide-react";
import useAgentPresentation from "../hooks/useAgentPresentation";
import { presentationResult, safePresentationUrl } from "./presentation";
import FileArtifactIcon from "./FileArtifactIcon";

function LivePresentationCard({ initial, onOpen }) {
    const { t } = useTranslation();
    const [params, setSearchParams] = useSearchParams();
    const { data, error, reload } = useAgentPresentation(initial.id);
    const current = data || initial;
    const download = data?.status === "completed" && safePresentationUrl(data.files?.pptx?.url);
    const open = () => {
        onOpen?.(initial.id);
        if (params.get("presentation") === initial.id) return;
        setSearchParams(previous => {
            const next = new URLSearchParams(previous);
            next.set("presentation", initial.id);
            return next;
        });
    };
    return <section className="min-w-0 max-w-xl overflow-hidden rounded-card border border-border bg-canvas text-ink">
        <button type="button" aria-label={t("presentation.open")} onClick={open} className="group block w-full text-left hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink">
            <div className="flex items-center gap-3 p-4">
                <FileArtifactIcon format="pptx" />
                <div className="min-w-0 flex-1"><div className="break-words text-title">{current.deck.title}</div><div className="mt-1 text-caption text-ink-muted">{t("presentation.editable")}</div></div>
                <ArrowUpRight size={18} className="shrink-0 text-ink-muted" />
            </div>
        </button>
        <div className="space-y-3 border-t border-border px-4 py-3">
        <div role="status" aria-live="polite" className="text-caption text-ink-secondary">
            {data ? t(`presentation.status.${data.status}`) : t("presentation.loading")}
            {data ? ` · ${t("presentation.saved", { count: data.deck.slides.length, version: data.version })}` : null}
        </div>
        {data?.status === "completed" ? <div className="text-caption text-ink-secondary">{t("presentation.ready")}</div> : null}
        {data?.status === "failed" ? <div role="alert" className="space-y-1 text-caption text-danger"><div>{t("presentation.failed")}</div>{data.error ? <div className="break-words text-danger/80">{data.error}</div> : null}</div> : null}
        {error ? <div role="alert" className="space-y-2 text-caption text-danger">
            <div>{t("presentation.syncFailed")}</div>
            <Button size="sm" variant="ghost" onClick={reload}>{t("presentation.refresh")}</Button>
        </div> : null}
            {download ? <a href={download} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-caption text-accent underline underline-offset-4"><Download size={16} />{t("presentation.download")}</a> : null}
        </div>
    </section>;
}

export default function PresentationResultCard({ result, onOpen }) {
    const { t } = useTranslation();
    const data = presentationResult(result);
    if (data) return <LivePresentationCard key={data.id} initial={data} onOpen={onOpen} />;
    const reason =
        typeof result?.result?.error === "string" && result.result.error.trim()
            ? result.result.error.trim()
            : typeof result?.error === "string" && result.error.trim()
              ? result.error.trim()
              : "";
    return (
        <div role="alert" className="space-y-1 text-caption text-danger">
            <div>{t("presentation.failed")}</div>
            {reason ? (
                <div className="break-words text-danger/80">{reason}</div>
            ) : null}
        </div>
    );
}
