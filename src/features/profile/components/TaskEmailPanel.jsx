import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { isRequestCancelled } from "@api";
import { useToast } from "@shared/hooks/useToast";
import { taskEmail } from "../services/taskEmail";

const inputStyle = "min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink";
const buttonStyle = "rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:bg-surface-muted disabled:opacity-50";

export default function TaskEmailPanel() {
    const { t } = useTranslation();
    const toast = useToast();
    const [saved, setSaved] = useState(null);
    const [form, setForm] = useState(null);
    const [code, setCode] = useState("");
    const [busy, setBusy] = useState("load");
    const [reload, setReload] = useState(0);

    useEffect(() => {
        let active = true;
        taskEmail.load().then(data => {
            if (active) {
                setSaved(data);
                setForm(data);
            }
        }).catch(error => {
            if (active && !isRequestCancelled(error)) toast.error(t("profile.taskEmail.failedRequest"));
        }).finally(() => { if (active) setBusy(""); });
        return () => { active = false; };
    }, [reload, t, toast]);

    if (!form) return busy ? (
        <div className="space-y-5 animate-pulse" aria-busy="true" aria-label={t("profile.taskEmail.title")}>
            <div className="space-y-2">
                <div className="h-6 w-36 rounded-md bg-surface-muted" />
                <div className="h-4 w-full max-w-md rounded-md bg-surface-muted" />
            </div>
            <div className="divide-y divide-border rounded-xl border border-border bg-surface">
                <div className="flex items-center justify-between gap-3 p-4">
                    <div className="h-4 w-32 rounded-md bg-surface-muted" />
                    <div className="h-5 w-5 rounded bg-surface-muted" />
                </div>
                <div className="flex items-center justify-between gap-3 p-4">
                    <div className="h-4 w-32 rounded-md bg-surface-muted" />
                    <div className="h-5 w-5 rounded bg-surface-muted" />
                </div>
            </div>
            <div className="space-y-3">
                <div className="h-4 w-20 rounded-md bg-surface-muted" />
                <div className="h-4 w-56 rounded-md bg-surface-muted" />
                <div className="h-4 w-36 rounded-md bg-surface-muted" />
            </div>
            <div className="flex gap-3">
                <div className="h-9 w-24 rounded-lg bg-surface-muted" />
                <div className="h-9 w-28 rounded-lg bg-surface-muted" />
            </div>
        </div>
    ) : (
        <button className={buttonStyle} onClick={() => { setBusy("load"); setReload(n => n + 1); }}>
            {t("profile.taskEmail.retry")}
        </button>
    );

    const custom = form.customEmail !== null;
    const email = custom ? form.customEmail.trim().toLowerCase() : null;
    const verify = custom && email !== saved.customEmail;
    const dirty = email !== saved.customEmail || form.completed !== saved.completed || form.failed !== saved.failed;
    const select = value => {
        setForm({ ...form, customEmail: value });
        setCode("");
    };

    async function submit(action) {
        if (busy) return;
        if (custom && !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) {
            toast.warning(t("profile.taskEmail.invalid"));
            return;
        }
        setBusy(action);
        try {
            const payload = action === "save"
                ? { completed: form.completed, failed: form.failed, customEmail: email, code }
                : action === "code" ? { customEmail: email } : {};
            const data = await taskEmail.send(action, payload);
            if (action === "save") {
                setSaved(data);
                setForm(data);
                setCode("");
                toast.success(t("profile.taskEmail.saved"));
            } else {
                toast.success(action === "code" ? t("profile.taskEmail.sent") : t("profile.taskEmail.tested"));
            }
        } catch (error) {
            if (isRequestCancelled(error)) return;
            toast.error(error.status === 422 ? t("profile.taskEmail.expired")
                : error.status === 429 ? t("profile.taskEmail.limit") : t("profile.taskEmail.failedRequest"));
        } finally {
            setBusy("");
        }
    }

    return (
        <fieldset disabled={!!busy} className="min-w-0 space-y-5 text-sm text-ink" aria-busy={!!busy}>
            <legend className="text-lg font-semibold">{t("profile.taskEmail.title")}</legend>
            <p className="text-sm leading-6 text-ink-muted">{t("profile.taskEmail.hint")}</p>
            <div className="divide-y divide-border rounded-xl border border-border bg-surface">
                {["completed", "failed"].map(key => (
                    <label key={key} className="flex cursor-pointer items-center justify-between gap-3 p-4">
                        {t("profile.taskEmail." + key)}
                        <input type="checkbox" role="switch" checked={form[key]}
                            className="h-5 w-5 cursor-pointer accent-current"
                            onChange={e => setForm({ ...form, [key]: e.target.checked })} />
                    </label>
                ))}
            </div>
            <fieldset className="min-w-0 space-y-3">
                <legend className="font-semibold">{t("profile.taskEmail.recipient")}</legend>
                <label className="flex items-center gap-2">
                    <input type="radio" name="taskMail" checked={!custom} onChange={() => select(null)} />
                    <span className="break-all">{t("profile.taskEmail.account")} · {form.accountEmail || t("profile.taskEmail.missing")}</span>
                </label>
                <label className="flex items-center gap-2">
                    <input type="radio" name="taskMail" checked={custom} onChange={() => select(saved.customEmail ?? "")} />
                    {t("profile.taskEmail.custom")}
                </label>
                {custom && <input type="email" className={inputStyle + " w-full"} value={form.customEmail}
                    maxLength={254} placeholder={t("profile.taskEmail.address")} aria-label={t("profile.taskEmail.address")}
                    onChange={e => select(e.target.value)} />}
                {verify && <div className="flex gap-2">
                    <input className={inputStyle} inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                        value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ""))}
                        placeholder={t("profile.taskEmail.code")} aria-label={t("profile.taskEmail.code")} />
                    <button type="button" className={buttonStyle} disabled={!email} onClick={() => submit("code")}>
                        {t("profile.taskEmail.send")}
                    </button>
                </div>}
            </fieldset>
            <div className="flex flex-wrap gap-3">
                <button type="button" className="rounded-lg bg-ink px-4 py-2 font-semibold text-surface disabled:opacity-50"
                    disabled={!dirty || (verify && code.length !== 6) || (!custom && !form.accountEmail && (form.completed || form.failed))}
                    onClick={() => submit("save")}>{t("profile.taskEmail.save")}</button>
                <button type="button" className={buttonStyle} disabled={dirty || !(saved.customEmail || saved.accountEmail)}
                    onClick={() => submit("test")}>{t("profile.taskEmail.test")}</button>
            </div>
            <p className="text-xs text-ink-muted">{t("profile.taskEmail.testHint")}</p>
        </fieldset>
    );
}
