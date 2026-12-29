import { Quote } from "lucide-react";
import { useTranslation } from "react-i18next";
import Button from "@shared/ui/primitives/Button";

export default function SlideQuoteActions({ slide, onQuote, selected, selection }) {
    const { t } = useTranslation();
    if (!onQuote) return null;
    const element = slide.elements?.[selected];
    const text = selection?.text;
    const kind = text ? "text" : element ? "element" : "page";
    return <div className="flex min-w-0 flex-wrap items-center gap-1">
        <Button size="sm" variant="ghost" onClick={() => onQuote({
            kind, slide, text, index: text ? selection.index : element ? selected : undefined,
        })}>
            <Quote size={14} aria-hidden="true" />
            {t(`slideQuote.${kind}`)}
        </Button>
        <Button size="sm" variant="ghost" disabled={!slide.title?.trim()}
            onClick={() => onQuote({ kind: "title", slide })}>
            {t("slideQuote.title")}
        </Button>
    </div>;
}
