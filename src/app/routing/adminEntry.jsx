import { lazy } from "react";
import { createBrowserRouter, Navigate, redirectDocument } from "react-router-dom";
import { RouteErrorPage } from "@app/update";
import { LazyPage } from "./RouteElements";
import { adminRoute } from "./adminRoute";

const Login = lazy(() => import("@features/auth/pages/AdminLoginPage"));
const Legal = lazy(() => import("@features/auth/pages/LegalDocumentPage"));
const NotFound = lazy(() => import("@app/errors/NotFoundPage"));

export const adminRoutes = [{
    errorElement: <RouteErrorPage />,
    children: [
        { path: "/", element: <Navigate to="/admin" replace /> },
        { path: "/login", element: <LazyPage variant="auth"><Login /></LazyPage> },
        ...["terms", "privacy"].map(kind => ({
            path: `/legal/${kind}`,
            element: <LazyPage variant="auth"><Legal kind={kind} /></LazyPage>,
        })),
        adminRoute,
        // Never forward the admin URL, query string or session to the workspace.
        { path: "/app", loader: () => redirectDocument(new URL("/app", import.meta.env.VITE_WORKSPACE_ORIGIN).href) },
        { path: "*", element: <LazyPage><NotFound /></LazyPage> },
    ],
}];

export const createRouter = () => createBrowserRouter(adminRoutes);
export const prefetchCoreRoutes = () => import("@features/admin/layout/AdminLayout").catch(() => {});
