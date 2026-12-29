import { Presentation, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAgentImagePreview } from "./AgentImagePreview";
import { referenceKey } from "../utils/presentationReferences";

export default function PresentationReferences({ references, onRemove }) {
    const { t } = useTranslation();
    const workspace = useAgentImagePreview();
    if (!references?.length) return null;
    return <div className="flex max-h-[16dvh] min-w-0 max-w-full flex-wrap gap-1.5 overflow-auto pb-2">
        {references.map((ref, i) => {
            const location = t("presentation.page", { page: ref.page });
            const part = ref.kind === "element" ? t("presentation.element", { index: ref.element })
                : ref.kind === "title" ? t("presentation.slideTitle") : null;
            const label = [location, part, ref.text].filter(Boolean).join(" · ");
            const title = [ref.deck, t("presentation.version", { version: ref.version }),
                ref.draft && t("workspaceTabs.unsaved"), label].filter(Boolean).join(" · ");
            return <div key={referenceKey(ref) + i} className="flex min-w-0 max-w-full items-center rounded-control border border-border bg-surface text-caption text-ink-secondary">
                <button type="button" title={title} aria-label={t("slideQuote.revisit", { title })}
                    disabled={!workspace?.openReference} onClick={() => workspace.openReference(ref)}
                    className="flex min-w-0 max-w-72 items-center gap-1.5 rounded-control px-2 py-1.5 text-left enabled:hover:bg-surface-hover enabled:hover:text-ink">
                    <Presentation className="shrink-0" size={15} aria-hidden="true" />
                    <span className="truncate">{label}</span>
                </button>
                {onRemove && <button type="button" aria-label={t("slideQuote.remove", { label })}
                    className="grid size-7 shrink-0 place-items-center rounded-control hover:bg-surface-hover hover:text-ink"
                    onClick={() => onRemove(ref)}><X size={14} aria-hidden="true" /></button>}
            </div>;
        })}
    </div>;
}
