import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ImagePlus, MousePointer2, RotateCcw, Upload, X } from "lucide-react";
import Button from "@shared/ui/primitives/Button";

export default function CursorCoverEditor({ previewUrl, disabled, action, canGenerate, onUpload, onGenerate, onRemove }) {
    const { t } = useTranslation();
    const input = useRef(null);
    const [failedUrl, setFailedUrl] = useState(null);
    const imageVisible = previewUrl && failedUrl !== previewUrl;
    return <section aria-label={t("cursorThemes.coverTitle")} className="min-w-0 rounded-xl border border-border p-4 sm:col-span-2">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="flex h-40 w-full shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border-subtle bg-surface-muted sm:w-56">
                {imageVisible ? <img src={previewUrl} alt={t("cursorThemes.coverPreview")} className="h-full w-full object-contain p-2" onError={() => setFailedUrl(previewUrl)} />
                    : <div className="flex flex-col items-center gap-2 px-3 text-center text-caption text-ink-muted"><MousePointer2 className="h-7 w-7" aria-hidden="true" /><span>{t(previewUrl ? "cursorThemes.coverImageFailed" : "cursorThemes.coverEmpty")}</span></div>}
            </div>
            <div className="min-w-0 flex-1 space-y-2">
                <h3 className="text-body font-semibold text-ink">{t("cursorThemes.coverTitle")}</h3>
                <p className="text-caption text-ink-muted">{t("cursorThemes.coverHint")}</p>
                <input ref={input} aria-label={t("cursorThemes.coverPickFile")} type="file" accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp" className="hidden" disabled={disabled} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) onUpload(file); }} />
                <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" size="sm" icon={previewUrl ? Upload : ImagePlus} disabled={disabled} loading={action === "cover-upload"} onClick={() => input.current?.click()}>{t(previewUrl ? "cursorThemes.coverReplace" : "cursorThemes.coverUpload")}</Button>
                    <Button type="button" variant="outline" size="sm" icon={RotateCcw} disabled={disabled || !canGenerate} loading={action === "cover-generate"} onClick={onGenerate}>{t("cursorThemes.coverGenerate")}</Button>
                    {previewUrl && <Button type="button" variant="ghost" size="sm" icon={X} disabled={disabled} onClick={onRemove}>{t("cursorThemes.coverRemove")}</Button>}
                </div>
                <p className="text-caption text-ink-muted">{t("cursorThemes.coverFormats")}</p>
            </div>
        </div>
    </section>;
}
