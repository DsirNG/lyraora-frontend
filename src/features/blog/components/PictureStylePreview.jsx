import { useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight, ImagePlus, Images } from "lucide-react";
import { useTranslation } from "react-i18next";
import Button from "@shared/ui/primitives/Button";

const MARKDOWN_IMAGE_RE =
    /!\[[^\]]*\]\(\s*(?:<([^>]+)>|([^\s)]+))(?:\s+"[^"]*")?\s*\)/g;
const HTML_IMAGE_RE = /<img\b[^>]*?\bsrc=["']([^"']+)["'][^>]*>/gi;

export function extractMarkdownImages(content = "") {
    if (!content) return [];
    const seen = new Set();
    const list = [];
    const push = (raw) => {
        const cleaned = String(raw || "").trim();
        if (!/^https?:\/\/|^\//i.test(cleaned) || seen.has(cleaned)) return;
        seen.add(cleaned);
        list.push(cleaned);
    };
    for (const m of content.matchAll(MARKDOWN_IMAGE_RE)) push(m[1] || m[2]);
    for (const m of content.matchAll(HTML_IMAGE_RE)) push(m[1]);
    return list;
}

export function extractPictureCaption(content = "") {
    if (!content) return "";
    return content
        .replace(/<!--[\s\S]*?-->/g, "")
        .replace(MARKDOWN_IMAGE_RE, "")
        .replace(HTML_IMAGE_RE, "")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}

const PictureStylePreview = ({
    title = "",
    content = "",
    images: propImages,
    coverImage = "",
    caption: propCaption,
    onSetCover,
    settingCover = false,
}) => {
    const { t } = useTranslation();
    const [activeIndex, setActiveIndex] = useState(0);

    const images = useMemo(() => {
        if (Array.isArray(propImages) && propImages.length > 0) return propImages;
        const extracted = extractMarkdownImages(content);
        if (extracted.length > 0) return extracted;
        return coverImage ? [coverImage] : [];
    }, [content, coverImage, propImages]);

    const caption = useMemo(
        () =>
            (typeof propCaption === "string" && propCaption.trim()) ||
            extractPictureCaption(content),
        [content, propCaption],
    );

    if (images.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-border-subtle bg-surface py-16 text-center text-ink-muted">
                <Images className="h-8 w-8 opacity-50" />
                <p className="text-body">{t("blog.picturePreview.empty")}</p>
            </div>
        );
    }

    const total = images.length;
    const clampedIndex = Math.min(activeIndex, total - 1);
    const currentUrl = images[clampedIndex];
    const isCurrentCover = Boolean(coverImage && coverImage === currentUrl);

    const goPrev = () => setActiveIndex((prev) => (prev - 1 + total) % total);
    const goNext = () => setActiveIndex((prev) => (prev + 1) % total);

    return (
        <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-elevated">
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(280px,0.75fr)]">
                {/* Left image stage + thumbnails */}
                <div className="flex flex-col border-b border-border-subtle bg-surface lg:border-b-0 lg:border-r">
                    <div className="relative flex aspect-[4/4.2] max-h-[520px] w-full items-center justify-center overflow-hidden bg-surface-muted/40">
                        <img
                            key={currentUrl}
                            src={currentUrl}
                            alt={title || ""}
                            className="h-full w-full object-contain"
                        />

                        <span className="absolute right-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-micro font-medium tabular-nums text-white backdrop-blur-sm">
                            {clampedIndex + 1} / {total}
                        </span>

                        {onSetCover ? (
                            <div className="absolute left-3 top-3">
                                <Button
                                    size="sm"
                                    variant={isCurrentCover ? "ink" : "outline"}
                                    icon={isCurrentCover ? Check : ImagePlus}
                                    loading={settingCover}
                                    disabled={isCurrentCover || settingCover}
                                    onClick={() => onSetCover(currentUrl)}
                                    className="bg-surface-elevated/90 backdrop-blur-sm"
                                >
                                    {isCurrentCover
                                        ? t("blog.picturePreview.isCover")
                                        : t("blog.picturePreview.setAsCover")}
                                </Button>
                            </div>
                        ) : null}

                        {total > 1 ? (
                            <>
                                <button
                                    type="button"
                                    onClick={goPrev}
                                    aria-label={t("blog.picturePreview.prev")}
                                    className="absolute left-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white backdrop-blur-sm transition-colors hover:bg-black/70"
                                >
                                    <ChevronLeft className="h-4 w-4" />
                                </button>
                                <button
                                    type="button"
                                    onClick={goNext}
                                    aria-label={t("blog.picturePreview.next")}
                                    className="absolute right-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white backdrop-blur-sm transition-colors hover:bg-black/70"
                                >
                                    <ChevronRight className="h-4 w-4" />
                                </button>
                            </>
                        ) : null}
                    </div>

                    {total > 1 ? (
                        <div className="flex items-center gap-2 overflow-x-auto border-t border-border-subtle bg-surface-elevated px-3 py-2.5">
                            {images.map((url, idx) => {
                                const active = idx === clampedIndex;
                                return (
                                    <button
                                        key={`${url}-${idx}`}
                                        type="button"
                                        onClick={() => setActiveIndex(idx)}
                                        className={`h-12 w-12 shrink-0 overflow-hidden rounded-lg border-2 transition-all ${
                                            active
                                                ? "border-brand shadow-sm"
                                                : "border-transparent opacity-65 hover:opacity-100"
                                        }`}
                                    >
                                        <img
                                            src={url}
                                            alt=""
                                            loading="lazy"
                                            className="h-full w-full object-cover"
                                        />
                                    </button>
                                );
                            })}
                        </div>
                    ) : null}
                </div>

                {/* Right caption column */}
                <div className="flex max-h-[580px] flex-col p-5">
                    <h3 className="text-title font-bold leading-snug text-ink">
                        {title}
                    </h3>
                    <div className="mt-3 flex-1 overflow-y-auto whitespace-pre-line pr-1 text-body leading-[1.78] text-ink-secondary">
                        {caption || "—"}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default PictureStylePreview;
