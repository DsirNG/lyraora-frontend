/**
 * 应用根组件
 * @module App
 * @author Lyraora Team
 * @created 2026-02-05
 */

import { RouterProvider } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { useEffect } from "react";
import { createRouter, prefetchCoreRoutes } from "@app/routing";
import { ToastProvider } from "@app/providers/ToastProvider";
import { ToastContainer } from "@shared/ui/feedback/Toast";
import { useToast } from "@shared/hooks/useToast";
import ErrorBoundary from "@app/errors/ErrorBoundary";
import { AuthSessionProvider } from "@features/auth";
import { AppUpdateModal, useAppUpdate } from "@app/update";
import DomainRedirectModal from "@app/bootstrap/DomainRedirectModal";

// createBrowserRouter registers browser listeners; keep one instance even when
// React StrictMode re-runs component initialization in development.
const router = createRouter();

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

/**
 * App - 应用根组件
 * 负责初始化路由和应用级配置
 *
 * @returns {JSX.Element} 应用根组件
 */
function App() {
    const updateRequired = useAppUpdate();

    useEffect(() => {
        if (!updateRequired) return undefined;
        const initialUrl = `${router.state.location.pathname}${router.state.location.search}`;
        let navigating = false;
        return router.subscribe((state) => {
            if (navigating) return;
            const nextUrl = `${state.location.pathname}${state.location.search}`;
            if (nextUrl !== initialUrl) {
                navigating = true;
                window.location.assign(`${nextUrl}${state.location.hash || ""}`);
            }
        });
    }, [updateRequired]);

    useEffect(() => {
        // /api/agent/config is only needed by the workspace; the landing, login and legal pages never read it.
        if (
            !import.meta.env.ADMIN_BUILD &&
            /^\/app(\/|$)/.test(window.location.pathname)
        ) {
            import("@features/agent")
                .then(({ prefetchAgentConfig }) => prefetchAgentConfig())
                .catch(() => {});
        }
        const idle = window.requestIdleCallback || (cb => setTimeout(cb, 1500));
        idle(prefetchCoreRoutes);
    }, []);

    return (
        <HelmetProvider>
            <ErrorBoundary>
                <ToastProvider>
                    <ToastBridge />
                    {/* 认证会话状态由 Provider 持有：挂载校验 + 周期复检 + 事件同步 */}
                    <AuthSessionProvider>
                            {/* 关闭 startTransition：点击后立即切换路由，懒加载期间直接显示骨架屏，而非停留在旧页面 */}
                            <RouterProvider router={router} useTransitions={false} />
                    </AuthSessionProvider>
                    <ToastContainer />
                    <AppUpdateModal isOpen={updateRequired} />
                    {!import.meta.env.ADMIN_BUILD && <DomainRedirectModal />}
                </ToastProvider>
            </ErrorBoundary>
        </HelmetProvider>
    );
}

export default App;
