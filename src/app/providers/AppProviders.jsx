import { HelmetProvider } from "react-helmet-async";
import { useEffect } from "react";
import { ToastProvider } from "@app/providers/ToastProvider";
import { ToastContainer } from "@shared/ui/feedback/Toast";
import { useToast } from "@shared/hooks/useToast";
import ErrorBoundary from "@app/errors/ErrorBoundary";
import { AuthSessionProvider } from "@features/auth";
import { AppUpdateModal, useAppUpdate } from "@app/update";

/**
 * 全局 Toast 桥接
 * 将 React Toast 上下文暴露为 window.__toast，
 * 使 http.js 等纯 JS 模块也能直接调用 toast 提示。
 */
function ToastBridge() {
    const toast = useToast();

    useEffect(() => {
        window.__toast = (type, msg) => toast[type]?.(msg);
        return () => {
            delete window.__toast;
        };
    }, [toast]);

    return null;
}

export default function AppProviders({ children }) {
    const updateRequired = useAppUpdate();
    return (
        <HelmetProvider>
            <ErrorBoundary>
                <ToastProvider>
                    <ToastBridge />
                    <AuthSessionProvider>{children}</AuthSessionProvider>
                    <ToastContainer />
                    <AppUpdateModal isOpen={updateRequired} />
                </ToastProvider>
            </ErrorBoundary>
        </HelmetProvider>
    );
}
