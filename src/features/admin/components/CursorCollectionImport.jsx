import { useTranslation } from "react-i18next";
import FormField from "@shared/ui/forms/FormField";
import { formInputCls } from "@shared/ui/forms/formStyles";
import { CURSOR_ROLES } from "../utils/cursorParser";

export default function CursorCollectionImport({ state, ready, onChoose, onImport }) {
    const { t } = useTranslation();
    const done = state.items.filter((item) => item.status === "done").length;
    return <form id="cursor-collection-import" className="grid min-w-0 gap-4" onSubmit={(event) => { event.preventDefault(); if (ready && !state.running) onImport(); }}>
        <p className="break-words text-caption text-ink-muted">{t("cursorThemes.collectionHint", { filename: state.filename, count: state.items.length })}</p>
        <p className="text-body font-medium text-ink" aria-live="polite">{t("cursorThemes.collectionProgress", { done, total: state.items.length })}</p>
        <ol className="grid min-w-0 gap-3">{state.items.map((item) => <li key={item.theme.id} className="min-w-0 rounded-xl border border-border p-4">
            <div className="flex min-w-0 flex-wrap items-center gap-3">
                {item.previewUrl && <img src={item.previewUrl} alt="" className="h-16 w-24 shrink-0 rounded-lg bg-surface-muted object-contain" />}
                <div className="min-w-0 flex-1"><h3 className="break-words text-body font-semibold text-ink">{item.title || t("cursorThemes.selectionRoot")}</h3><p className="text-caption text-ink-muted">{t(item.skipped ? "cursorThemes.collectionSkipped" : `cursorThemes.collectionStatus_${item.status}`, { percent: item.percent })}</p></div>
            </div>
            {item.error && <p className="mt-2 break-words text-caption text-ink-muted">{item.error}</p>}
            {CURSOR_ROLES.filter((role) => item.theme.roles[role]?.length > 1).map((role) => <FormField key={role} className="mt-3" label={t(`cursorThemes.role_${role}`)} htmlFor={`collection-${item.theme.id}-${role}`}>
                <select id={`collection-${item.theme.id}-${role}`} className={formInputCls} required disabled={state.running || item.status === "done"} value={item.cursorFiles[role] === null ? "__skip__" : item.cursorFiles[role] || ""} onChange={(event) => onChoose(item.theme.id, role, event.target.value === "__skip__" ? null : event.target.value)}>
                    <option value="" disabled>{t("cursorThemes.selectionVariant")}</option>
                    {item.theme.roles[role].map((path) => <option key={path} value={path}>{path}</option>)}
                    {role !== "Arrow" && <option value="__skip__">{t("cursorThemes.selectionSkipRole")}</option>}
                </select>
            </FormField>)}
        </li>)}</ol>
    </form>;
}
