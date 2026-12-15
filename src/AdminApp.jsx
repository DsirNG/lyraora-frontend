import { RouterProvider } from "react-router-dom";
import { createRouter } from "@app/routing/admin";
import AppProviders from "@app/providers/AppProviders";

const router = createRouter();

export default function AdminApp() {
    return (
        <AppProviders>
            <RouterProvider router={router} useTransitions={false} />
        </AppProviders>
    );
}
