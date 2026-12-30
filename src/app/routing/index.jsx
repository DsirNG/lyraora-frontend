/**
 * Application routes
 */

import React from "react";
import { createBrowserRouter } from "react-router-dom";

import RouteSEOLayout from "@app/seo/RouteSEOLayout";
import { RouteErrorPage } from "@app/update";
import { adminRoute } from "@app/routing/adminRoute";
import { ProtectedRoute } from "@features/auth";
import LegacyContentRedirect from "./LegacyContentRedirect";
import { LazyPage } from "./RouteElements";

const HomePage = React.lazy(() => import("@features/home/pages/HomePage"));
const LoginPage = React.lazy(() => import("@features/auth/pages/LoginPage"));
const LegalDocumentPage = React.lazy(
    () => import("@features/auth/pages/LegalDocumentPage"),
);
const NotFoundPage = React.lazy(() => import("@app/errors/NotFoundPage"));
const AlipayReturnPage = React.lazy(
    () => import("@features/account/pages/AlipayReturnPage"),
);
const WorkspaceLayout = React.lazy(
    () => import("@features/workspace/WorkspaceLayout"),
);
const CreatorCenterPage = React.lazy(
    () => import("@features/workspace/pages/CreatorCenterPage"),
);
const McpOAuthAuthorizePage = React.lazy(
    () => import("@features/profile/pages/McpOAuthAuthorizePage"),
);
const WorkspaceAgentChat = React.lazy(
    () => import("@features/agent/pages/WorkspaceAgentChat"),
);
const SharedAgentConversation = React.lazy(
    () => import("@features/agent/pages/SharedAgentConversation"),
);
const LazyNotificationProvider = React.lazy(() =>
    import("@features/blog").then((module) => ({
        default: module.NotificationProvider,
    })),
);
// Plan-run notifications (SSE) only matter inside the workspace, not on the landing, login or legal pages.
const WorkspaceNotifications = import.meta.env.ADMIN_BUILD
    ? ({ children }) => children
    : LazyNotificationProvider;

export const appRoutes = [
    {
        element: <RouteSEOLayout />,
        errorElement: <RouteErrorPage />,
        children: [
                {
                    path: "/payment/alipay/return",
                    element: (
                        <LazyPage variant="auth">
                            <AlipayReturnPage />
                        </LazyPage>
                    ),
                },
                {
                    path: "/",
                    element: (
                        <LazyPage variant="dashboard">
                            <HomePage />
                        </LazyPage>
                    ),
                },
                {
                    path: "/login",
                    element: (
                        <LazyPage variant="auth">
                            <LoginPage />
                        </LazyPage>
                    ),
                },
                {
                    path: "/legal/privacy",
                    element: (
                        <LazyPage variant="auth">
                            <LegalDocumentPage kind="privacy" />
                        </LazyPage>
                    ),
                },
                {
                    path: "/legal/terms",
                    element: (
                        <LazyPage variant="auth">
                            <LegalDocumentPage kind="terms" />
                        </LazyPage>
                    ),
                },
                {
                    path: "/oauth/authorize",
                    element: (
                        <LazyPage variant="auth">
                            <ProtectedRoute>
                                <McpOAuthAuthorizePage />
                            </ProtectedRoute>
                        </LazyPage>
                    ),
                },
                {
                    path: "/creator",
                    element: (
                        <LazyPage variant="workspace">
                            <WorkspaceNotifications>
                                <CreatorCenterPage />
                            </WorkspaceNotifications>
                        </LazyPage>
                    ),
                },
                {
                    path: "/app/:conversationId?",
                    element: (
                        <LazyPage variant="workspace">
                            <WorkspaceNotifications>
                                <WorkspaceLayout />
                            </WorkspaceNotifications>
                        </LazyPage>
                    ),
                    children: [
                        {
                            index: true,
                            element: <WorkspaceAgentChat />,
                        },
                    ],
                },
                adminRoute,
                {
                    path: "/share/:shareToken",
                    element: <LazyPage><SharedAgentConversation /></LazyPage>,
                },
                {
                    path: "/workspace/blog-manage",
                    element: <LegacyContentRedirect view="articles" />,
                },
                {
                    path: "/workspace/plans",
                    element: <LegacyContentRedirect view="plans" />,
                },
                {
                    path: "/workspace/plans/:id",
                    element: <LegacyContentRedirect view="plans" />,
                },
                {
                    path: "/workspace/publish",
                    element: <LegacyContentRedirect view="publish" />,
                },
                {
                    path: "/workspace/authenticator",
                    element: <LegacyContentRedirect view="authenticator" />,
                },
                {
                    path: "/workspace/hot-topics",
                    element: <LegacyContentRedirect view="hot-topics" />,
                },
                {
                    path: "/workspace/ppt-cases",
                    element: <LegacyContentRedirect view="ppt-cases" />,
                },
                {
                    path: "/workspace/sms",
                    element: <LegacyContentRedirect view="sms" />,
                },
                {
                    path: "/workspace/bill-studio",
                    element: <LegacyContentRedirect view="bill-studio" />,
                },
                {
                    path: "/workspace/quick-links",
                    element: <LegacyContentRedirect view="quick-links" />,
                },
                {
                    path: "/workspace/agent",
                    element: <LegacyContentRedirect />,
                },
                {
                    path: "/profile",
                    element: <LegacyContentRedirect />,
                },
                {
                    path: "/404",
                    element: (
                        <LazyPage>
                            <NotFoundPage />
                        </LazyPage>
                    ),
                },
                {
                    path: "*",
                    element: (
                        <LazyPage>
                            <NotFoundPage />
                        </LazyPage>
                    ),
                },
            ],
        },
    ];

/** 空闲时按当前区域预取高频路由代码块，避免官网首页抢占带宽加载工作台重包。 */
export const prefetchCoreRoutes = () => {
    const pathname =
        typeof window !== "undefined" ? window.location.pathname : "/";
    const isWorkspaceRoute = /^\/(?:app|creator)(?:\/|$)/.test(pathname);
    const loaders = isWorkspaceRoute
        ? [
              () => import("@features/workspace/WorkspaceLayout"),
              () => import("@features/agent/pages/WorkspaceAgentChat"),
              () => import("@features/workspace/pages/CreatorCenterPage"),
          ]
        : [() => import("@features/auth/pages/LoginPage")];
    loaders.forEach((load) => load().catch(() => {}));
};

export const createRouter = () => createBrowserRouter(appRoutes);

export default createRouter;
