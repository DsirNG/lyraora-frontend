import { redirect, redirectDocument } from "react-router-dom";

// Only a fixed destination crosses origins, never session data or URL parameters.
export const adminRoute = {
    path: "/admin/*",
    loader: () => {
        const target = import.meta.env.VITE_ADMIN_ORIGIN;
        if (!target || new URL(target).origin === window.location.origin) return redirect("/404");
        return redirectDocument(new URL("/admin", target).href);
    },
};
