import { useRef, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ShieldCheck } from "lucide-react";
import { isRequestCancelled } from "@api";
import { useToast } from "@shared/hooks/useToast";
import LoadingSpinner from "@shared/ui/feedback/LoadingSpinner";
import FormField from "@shared/ui/forms/FormField";
import PasswordInput from "@shared/ui/forms/PasswordInput";
import { formInputCls } from "@shared/ui/forms/formStyles";
import Button from "@shared/ui/primitives/Button";
import { useAuthSession } from "../context/authSessionContextValue";
import { authService } from "../services/authService";

export default function AdminLoginPage() {
    const { t } = useTranslation();
    const { state } = useLocation();
    const { sessionStatus, userInfo } = useAuthSession();
    const toast = useToast();
    const [account, setAccount] = useState("");
    const [password, setPassword] = useState("");
    const [pending, setPending] = useState(false);
    const submitting = useRef(false);

    if (sessionStatus === "checking") return <LoadingSpinner fullScreen />;
    if (sessionStatus === "authenticated" && userInfo?.role === "ADMIN") {
        const from = state?.from;
        const target = from?.pathname?.startsWith("/admin/")
            ? { pathname: from.pathname, search: from.search, hash: from.hash }
            : "/admin";
        return <Navigate to={target} replace />;
    }

    const submit = async (event) => {
        event.preventDefault();
        if (submitting.current || !account.trim() || !password) return;
        submitting.current = true;
        setPending(true);
        try {
            await authService.login({ type: "password", account: account.trim(), password });
        } catch (error) {
            if (!isRequestCancelled(error)) toast.error(error.message || t("admin.loginFailed"));
        } finally {
            submitting.current = false;
            setPending(false);
        }
    };

    return (
        <main className="grid min-h-dvh place-items-center bg-canvas px-5 py-10 text-ink">
            <section className="w-full max-w-sm rounded-2xl border border-border-subtle bg-surface p-6 shadow-sm sm:p-8">
                <div className="flex items-center gap-2 text-caption font-semibold text-ink-muted">
                    <ShieldCheck className="size-5 text-accent" aria-hidden="true" /> DinQorAI
                </div>
                <h1 className="mt-6 text-2xl font-semibold tracking-tight">{t("admin.loginTitle")}</h1>
                <p className="mt-2 text-sm text-ink-muted">{t("admin.loginHint")}</p>
                <form className="mt-6 space-y-5" onSubmit={submit}>
                    <FormField htmlFor="account" label={t("auth.login.accountLabel")}>
                        <input id="account" name="account" autoComplete="username" required maxLength={254}
                            className={formInputCls} placeholder={t("auth.login.accountPlaceholder")}
                            disabled={pending} value={account} onChange={(event) => setAccount(event.target.value)} />
                    </FormField>
                    <FormField htmlFor="password" label={t("auth.login.passwordLabel")}>
                        <PasswordInput id="password" name="password" autoComplete="current-password" required
                            maxLength={256} disabled={pending} value={password}
                            onChange={(event) => setPassword(event.target.value)} />
                    </FormField>
                    <Button type="submit" loading={pending} disabled={!account.trim() || !password} className="w-full">
                        {t("auth.login.login")}
                    </Button>
                </form>
            </section>
        </main>
    );
}
