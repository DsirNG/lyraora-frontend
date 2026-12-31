import { useState } from "react";
import { useTranslation } from "react-i18next";
import FormField from "@shared/ui/forms/FormField";
import { formInputCls } from "@shared/ui/forms/formStyles";
import { CURSOR_ROLES } from "../utils/cursorParser";

function defaults(theme) {
    return Object.fromEntries(Object.entries(theme.roles).map(([role, paths]) => [role, paths.length === 1 ? paths[0] : ""]));
}

// This is one step inside the existing editor, so cancellation preserves the saved package and draft.
export default function CursorPackageSelector({ themes, filename, busy, onConfirm }) {
    const { t } = useTranslation();
    const [themeId, setThemeId] = useState(themes[0].id);
    const theme = themes.find((item) => item.id === themeId);
    const [files, setFiles] = useState(() => defaults(themes[0]));
    const ready = Object.values(files).every((path) => path !== "");
    return <form id="cursor-package-selection" className="grid min-w-0 gap-4" onSubmit={(event) => { event.preventDefault(); if (ready && !busy) onConfirm({ themeId, cursorFiles: files }); }}>
        <p className="break-words text-caption text-ink-muted">{t("cursorThemes.selectionHint", { filename })}</p>
        <FormField label={t("cursorThemes.selectionTheme", { count: themes.length })} htmlFor="cursor-package-theme">
            <select id="cursor-package-theme" className={formInputCls} disabled={busy} value={themeId} onChange={(event) => { const next = themes.find((item) => item.id === event.target.value); setThemeId(next.id); setFiles(defaults(next)); }}>
                {themes.map((item) => <option key={item.id} value={item.id}>{item.title || t("cursorThemes.selectionRoot")}</option>)}
            </select>
        </FormField>
        {theme.manifestPath ? <p className="break-all text-caption text-ink-muted">{t("cursorThemes.selectionManifest", { file: theme.manifestPath })}</p> : <>
            <p className="text-caption text-ink-muted">{t("cursorThemes.selectionRolesHint")}</p>
            <div className="grid min-w-0 gap-3 sm:grid-cols-2">{CURSOR_ROLES.filter((role) => theme.roles[role]).map((role) => <FormField key={role} label={t(`cursorThemes.role_${role}`)} htmlFor={`cursor-package-${role}`}>
                <select id={`cursor-package-${role}`} className={formInputCls} required disabled={busy} value={files[role] === null ? "__skip__" : files[role]} onChange={(event) => setFiles((current) => ({ ...current, [role]: event.target.value === "__skip__" ? null : event.target.value }))}>
                    {theme.roles[role].length > 1 && <option value="" disabled>{t("cursorThemes.selectionVariant")}</option>}
                    {theme.roles[role].map((path) => <option key={path} value={path}>{path}</option>)}
                    {role !== "Arrow" && <option value="__skip__">{t("cursorThemes.selectionSkipRole")}</option>}
                </select>
            </FormField>)}</div>
        </>}
    </form>;
}
