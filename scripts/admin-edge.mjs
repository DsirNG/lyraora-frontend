// The only public API surface of the admin Pages build. No credentials or database bindings here.
export function adminEdge(site, upstream) {
    const failure = (code, message) => Response.json({ code, message, data: null }, {
        status: code, headers: { "Cache-Control": "no-store" },
    });
    return {
        async fetch(request, env) {
            const url = new URL(request.url);
            if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
            const origin = request.headers.get("origin");
            const method = request.method;
            const isAdminUpload = url.pathname === "/api/upload" && method === "POST";
            if (!isAdminUpload && !/^\/api\/(auth|admin)\//.test(url.pathname)) return failure(404, "Route not found");
            const safeRead = method === "GET" || method === "HEAD";
            const preview = url.origin !== site;
            // Preview domains may only check the public SMS availability flag, never send credentials.
            if (preview && (url.pathname !== "/api/auth/sms/config" || method !== "GET" || url.search ||
                request.headers.has("authorization") || request.headers.has("cookie"))) {
                return failure(403, "Use the production admin site");
            }
            if ((origin !== null && origin !== site) || (!safeRead && !origin) ||
                ["cross-site", "same-site"].includes(request.headers.get("sec-fetch-site"))) {
                return failure(403, "Origin is not allowed");
            }
            if (!["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"].includes(method)) {
                return failure(405, "Method not allowed");
            }
            const target = new URL(upstream);
            target.pathname = url.pathname;
            target.search = url.search;
            const headers = new Headers({ Origin: site });
            for (const key of ["accept", "accept-language", "authorization", "content-type", "idempotency-key", "range", "if-match"]) {
                const value = request.headers.get(key);
                if (value !== null) headers.set(key, value);
            }
            try {
                const response = await fetch(target, {
                    method, headers, body: safeRead ? undefined : request.body,
                    redirect: "manual", signal: AbortSignal.timeout(60000),
                });
                if (response.status >= 300 && response.status < 400) {
                    return failure(502, "Unexpected admin redirect");
                }
                const result = new Response(response.body, { status: response.status, headers: response.headers });
                for (const key of [...result.headers.keys()]) {
                    if (key.startsWith("access-control-") || key === "set-cookie") result.headers.delete(key);
                }
                result.headers.set("Cache-Control", "no-store");
                result.headers.set("X-Admin-Edge", "same-origin");
                return result;
            } catch {
                console.warn("admin.edge.upstream_unavailable");
                return failure(503, "Admin service unavailable");
            }
        },
    };
}
