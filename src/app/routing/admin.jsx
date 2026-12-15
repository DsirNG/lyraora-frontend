import React from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";
import { RouteErrorPage } from "@app/update";
import { LazyPage } from "./RouteElements";

const AdminLoginPage = React.lazy(() => import("@features/auth/pages/AdminLoginPage"));
const NotFoundPage = React.lazy(() => import("@app/errors/NotFoundPage"));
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

export const adminRoutes = [
    { path: "/", element: <Navigate to="/admin" replace /> },
    {
        path: "/login",
        element: <LazyPage variant="auth"><AdminLoginPage /></LazyPage>,
        errorElement: <RouteErrorPage />,
    },
    {
        path: "/admin",
        errorElement: <RouteErrorPage />,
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
                element: <Navigate to="users" replace />,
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
    { path: "*", element: <Navigate to="/admin" replace /> },
];

export const createRouter = () => createBrowserRouter(adminRoutes);
