import { useMemo } from "react";
import { Navigate, useLocation } from "react-router-dom";
import LoadingSpinner from "@shared/ui/feedback/LoadingSpinner";
import { useAuthSession } from "../context/authSessionContextValue";
import LoginPage from "./LoginPage";

function managementTarget(from) {
    const path = from?.pathname;
    if (typeof path !== "string" || !/^\/admin(?:\/[\w-]+)*\/?$/.test(path)) return "/admin";
    return { pathname: path, search: from.search || "", hash: from.hash || "" };
}

export default function AdminLoginPage() {
    const { state } = useLocation();
    const { sessionStatus, userInfo } = useAuthSession();
    const target = useMemo(() => managementTarget(state?.from), [state]);
    if (sessionStatus === "checking") return <LoadingSpinner fullScreen />;
    if (sessionStatus === "authenticated" && userInfo?.role === "ADMIN") {
        return <Navigate to={target} replace />;
    }
    return <LoginPage adminTarget={target} />;
}
