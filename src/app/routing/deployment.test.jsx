import { describe, it, expect, vi } from "vitest";
import { matchRoutes } from "react-router-dom";
import { adminRoutes } from "./adminEntry";
import { appRoutes } from "./index";
import { adminRoute } from "./adminRoute";
import { adminRoute as redirectOnly } from "./adminRedirect";

describe("deployment routes", () => {
    it("reuses the guarded admin tree and excludes customer conversations from the admin site", () => {
        for (const routes of [appRoutes, adminRoutes]) {
            const matches = matchRoutes(routes, "/admin/services");
            expect(matches.some(m => m.route === adminRoute)).toBe(true);
            expect(matches.at(-1).route.path).toBe("services");
        }
        expect(matchRoutes(adminRoutes, "/app/313").at(-1).route.path).toBe("*");
        expect(matchRoutes(adminRoutes, "/login").at(-1).route.path).toBe("/login");
        expect(matchRoutes(appRoutes, "/workspace/hot-topics").at(-1).route.element.props.view).toBe("hot-topics");
    });
    it("sends old admin links to the fixed independent site without query parameters", () => {
        vi.stubEnv("VITE_ADMIN_ORIGIN", "https://admin.example");
        try {
            const result = redirectOnly.loader({request: new Request("https://user.example/admin/users?search=private")});
            expect(result.headers.get("Location")).toBe("https://admin.example/admin");
            expect(result.headers.get("X-Remix-Reload-Document")).toBe("true");
        } finally {
            vi.unstubAllEnvs();
        }
    });
    it("does not serve the admin tree in client-only builds", () => {
        expect(redirectOnly.children).toBeUndefined();
        expect(redirectOnly.loader().headers.get("Location")).toBe("/404");
    });
});
