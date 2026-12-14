/**
 * Application routes
 */

import React from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";

import RouteSEOLayout from "@app/seo/RouteSEOLayout";
import { RouteErrorPage } from "@app/update";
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
const WorkspaceAgentChat = React.lazy(
    () => import("@features/agent/pages/WorkspaceAgentChat"),
);
const AdminLayout = React.lazy(
    () => import("@features/admin/layout/AdminLayout"),
);
const RequireAdmin = React.lazy(
    () => import("@features/admin/components/RequireAdmin"),
);

const AdminOverviewPage = React.lazy(
    () => import("@features/admin/pages/AdminOverviewPage"),
);
const AdminOperationsPage = React.lazy(
    () => import("@features/admin/pages/AdminOperationsPage"),
);
const AdminGenerationTasksPage = React.lazy(
    () => import("@features/admin/pages/AdminGenerationTasksPage"),
);
const AdminConversationDiagnosticsPage = React.lazy(
    () => import("@features/admin/pages/AdminConversationDiagnosticsPage"),
);
const AdminUserDetailPage = React.lazy(
    () => import("@features/admin/pages/AdminUserDetailPage"),
);
const AdminCloudCredentialsPage = React.lazy(() => import("@features/admin/pages/AdminCloudCredentialsPage"));
const AdminStoragePage = React.lazy(() => import("@features/admin/pages/AdminStoragePage"));
const AdminDomainsPage = React.lazy(() => import("@features/admin/pages/AdminDomainsPage"));
const AdminServicesPage = React.lazy(
    () => import("@features/admin/pages/AdminServicesPage"),
);
const AdminSystemLogsPage = React.lazy(
    () => import("@features/admin/pages/AdminSystemLogsPage"),
);
const AdminBusinessSettingsPage = React.lazy(() => import("@features/admin/pages/AdminBusinessSettingsPage"));
const AdminRuntimeSettingsPage = React.lazy(
    () => import("@features/admin/pages/AdminRuntimeSettingsPage"),
);
const AdminMailPage = React.lazy(
    () => import("@features/admin/pages/AdminMailPage"),
);
const AdminUsersPage = React.lazy(
    () => import("@features/admin/pages/AdminUsersPage"),
);
const AdminModelProvidersPage = React.lazy(
    () => import("@features/admin/pages/AdminModelProvidersPage"),
);
const AdminModelPlaygroundPage = React.lazy(
    () => import("@features/admin/pages/AdminModelPlaygroundPage"),
);
const AdminModelPricingPage = React.lazy(
    () => import("@features/admin/pages/AdminModelPricingPage"),
);
const AdminFeatureModelConfigsPage = React.lazy(
    () => import("@features/admin/pages/AdminFeatureModelConfigsPage"),
);
const AdminWechatCredentialPage = React.lazy(
    () => import("@features/admin/pages/AdminWechatCredentialPage"),
);
const AdminMiniprogramReleasePage = React.lazy(
    () => import("@features/admin/pages/AdminMiniprogramReleasePage"),
);
const AdminPluginsPage = React.lazy(
    () => import("@features/admin/pages/AdminPluginsPage"),
);
const AdminMcpServersPage = React.lazy(
    () => import("@features/admin/pages/AdminMcpServersPage"),
);
const AdminAgentWebSearchPage = React.lazy(
    () => import("@features/admin/pages/AdminAgentWebSearchPage"),
);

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
                    path: "/creator",
                    element: (
                        <LazyPage variant="workspace">
                            <CreatorCenterPage />
                        </LazyPage>
                    ),
                },
                {
                    path: "/app/:conversationId?",
                    element: (
                        <LazyPage variant="workspace">
                            <WorkspaceLayout />
                        </LazyPage>
                    ),
                    children: [
                        {
                            index: true,
                            element: <WorkspaceAgentChat />,
                        },
                    ],
                },
                {
                    path: "/admin",
                    element: (
                        <LazyPage variant="dashboard">
                            <RequireAdmin>
                                <AdminLayout />
                            </RequireAdmin>
                        </LazyPage>
                    ),
                    children: [
                        {
                            index: true,
                            element: <Navigate to="overview" replace />,
                        },
                        {
                            path: "overview",
                            element: (
                                <LazyPage variant="dashboard">
                                    <AdminOverviewPage />
                                </LazyPage>
                            ),
                        },
                        {
                            path: "logs",
                            element: (
                                <LazyPage variant="table">
                                    <AdminSystemLogsPage />
                                </LazyPage>
                            ),
                        },
                        {
                            path: "usage",
                            element: (
                                <LazyPage variant="table">
                                    <AdminOperationsPage
                                        key="usage"
                                        kind="usage"
                                    />
                                </LazyPage>
                            ),
                        },
                        {
                            path: "orders",
                            element: (
                                <LazyPage variant="table">
                                    <AdminOperationsPage
                                        key="orders"
                                        kind="orders"
                                    />
                                </LazyPage>
                            ),
                        },
                        {
                            path: "tasks",
                            element: (
                                <LazyPage variant="table">
                                    <AdminOperationsPage
                                        key="tasks"
                                        kind="tasks"
                                    />
                                </LazyPage>
                            ),
                        },
                        {
                            path: "generation-tasks",
                            element: (
                                <LazyPage variant="table">
                                    <AdminGenerationTasksPage />
                                </LazyPage>
                            ),
                        },
                        {
                            path: "agent-conversations",
                            element: <LazyPage variant="detail"><AdminConversationDiagnosticsPage /></LazyPage>,
                        },
                        {
                            path: "users/:id",
                            element: (
                                <LazyPage variant="detail">
                                    <AdminUserDetailPage />
                                </LazyPage>
                            ),
                        },
                        {
                            path: "services",
                            element: (
                                <LazyPage variant="dashboard">
                                    <AdminServicesPage />
                                </LazyPage>
                            ),
                        },
                        {
                            path: "storage",
                            element: <LazyPage variant="dashboard"><AdminStoragePage /></LazyPage>,
                        },
                        {
                            path: "domains",
                            element: <LazyPage variant="table"><AdminDomainsPage /></LazyPage>,
                        },
                        { path: "billing-rules", element: <LazyPage variant="form"><AdminBusinessSettingsPage key="billing-rules" page="billing-rules" /></LazyPage> },
                        { path: "payment-settings", element: <LazyPage variant="form"><AdminBusinessSettingsPage key="payment-settings" page="payment-settings" /></LazyPage> },
                        { path: "wechat-settings", element: <LazyPage variant="form"><AdminBusinessSettingsPage key="wechat-settings" page="wechat-settings" /></LazyPage> },
                        { path: "mail-settings", element: <LazyPage variant="form"><AdminBusinessSettingsPage key="mail-settings" page="mail-settings" /></LazyPage> },
                        { path: "model-defaults", element: <LazyPage variant="form"><AdminBusinessSettingsPage key="model-defaults" page="model-defaults" /></LazyPage> },
                        { path: "search-defaults", element: <LazyPage variant="form"><AdminBusinessSettingsPage key="search-defaults" page="search-defaults" /></LazyPage> },
                        { path: "platform-settings", element: <LazyPage variant="form"><AdminBusinessSettingsPage key="platform-settings" page="platform-settings" /></LazyPage> },
                        { path: "publishing-settings", element: <LazyPage variant="form"><AdminBusinessSettingsPage key="publishing-settings" page="publishing-settings" /></LazyPage> },
                        { path: "cloud-credentials", element: <LazyPage><AdminCloudCredentialsPage /></LazyPage> },
                        { path: "storage-compatibility", element: <LazyPage variant="form"><AdminBusinessSettingsPage key="storage-compatibility" page="storage-compatibility" /></LazyPage> },
                        {
                            path: "runtime-settings",
                            element: (
                                <LazyPage variant="form">
                                    <AdminRuntimeSettingsPage />
                                </LazyPage>
                            ),
                        },
                        {
                            path: "mail",
                            element: (
                                <LazyPage variant="form">
                                    <AdminMailPage />
                                </LazyPage>
                            ),
                        },
                        {
                            path: "agent-web-search",
                            element: (
                                <LazyPage variant="form">
                                    <AdminAgentWebSearchPage />
                                </LazyPage>
                            ),
                        },
                        {
                            path: "users",
                            element: <AdminUsersPage />,
                        },
                        {
                            path: "model-providers",
                            element: <AdminModelProvidersPage />,
                        },
                        {
                            path: "model-playground",
                            element: (
                                <LazyPage variant="split">
                                    <AdminModelPlaygroundPage />
                                </LazyPage>
                            ),
                        },
                        {
                            path: "model-pricing",
                            element: <AdminModelPricingPage />,
                        },
                        {
                            path: "feature-model-configs",
                            element: <AdminFeatureModelConfigsPage />,
                        },
                        {
                            path: "wechat-credential",
                            element: <AdminWechatCredentialPage />,
                        },
                        {
                            path: "miniprogram-release",
                            element: (
                                <LazyPage variant="form">
                                    <AdminMiniprogramReleasePage />
                                </LazyPage>
                            ),
                        },
                        {
                            path: "plugins",
                            element: (
                                <LazyPage variant="form">
                                    <AdminPluginsPage />
                                </LazyPage>
                            ),
                        },
                        {
                            path: "mcp-servers",
                            element: <AdminMcpServersPage />,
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
                    path: "/workspace/agent",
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

/** 空闲时预取主要页面的代码块，使首次点击跳转无需等待网络。 */
export const prefetchCoreRoutes = () => {
    [
        () => import("@features/workspace/WorkspaceLayout"),
        () => import("@features/agent/pages/WorkspaceAgentChat"),
        () => import("@features/workspace/pages/CreatorCenterPage"),
        () => import("@features/auth/pages/LoginPage"),
        () => import("@features/admin/layout/AdminLayout"),
        () => import("@features/admin/components/RequireAdmin"),
    ].forEach(load => load().catch(() => {}));
};

export const createRouter = () => createBrowserRouter(appRoutes);

export default createRouter;
