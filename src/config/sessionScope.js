// Bound to the build, never to a URL parameter or a client-supplied role.
export const isAdminSite = import.meta.env?.MODE === "admin";
export const authBase = isAdminSite ? "/api/admin/auth" : "/api/auth";
export const sessionPrefix = isAdminSite ? "admin:" : "";
export const userInfoKey = sessionPrefix + "user_info";
