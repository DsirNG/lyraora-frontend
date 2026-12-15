import { useEffect } from "react";
import { RouterProvider } from "react-router-dom";
import { createRouter, prefetchCoreRoutes } from "./app/routing";
import AppProviders from "@app/providers/AppProviders";
import { NotificationProvider } from "@features/blog";
import { prefetchAgentConfig } from "@features/agent";
import DomainRedirectModal from "@app/bootstrap/DomainRedirectModal";

const router = createRouter();

export default function App() {
    useEffect(() => {
        prefetchAgentConfig();
        const idle = window.requestIdleCallback || (cb => setTimeout(cb, 1500));
        idle(prefetchCoreRoutes);
    }, []);

    return (
        <AppProviders>
            <NotificationProvider>
                <RouterProvider router={router} useTransitions={false} />
            </NotificationProvider>
            <DomainRedirectModal />
        </AppProviders>
    );
}
