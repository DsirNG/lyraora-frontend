import { defineConfig, loadEnv } from "vite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import baseConfig from "./vite.config.js";

export default defineConfig(options => {
    const config = baseConfig(options);
    const env = loadEnv(options.mode, fileURLToPath(new URL(".", import.meta.url)), "VITE_");
    const workspace = new URL(env.VITE_WORKSPACE_ORIGIN || "https://dinqor.cn");
    if (workspace.protocol !== "https:" || workspace.href !== `${workspace.origin}/`) {
        throw new Error("VITE_WORKSPACE_ORIGIN must be a bare HTTPS origin");
    }
    const api = new URL(env.VITE_ADMIN_API_ORIGIN);
    const site = new URL(env.VITE_ADMIN_ORIGIN);
    for (const origin of [api, site]) {
        if (origin.protocol !== "https:" || origin.href !== `${origin.origin}/`) {
            throw new Error("Admin requires bare HTTPS site and API origins");
        }
    }
    if (site.origin === api.origin || site.origin === workspace.origin || api.origin === workspace.origin ||
        (env.VITE_API_BASE_URL && api.origin === new URL(env.VITE_API_BASE_URL, workspace).origin)) {
        throw new Error("Admin site and API must be isolated from the workspace and customer API");
    }
    config.define["import.meta.env.VITE_API_BASE_URL"] = JSON.stringify(site.origin);
    config.build.outDir = "dist-admin";
    config.publicDir = false;
    config.plugins.push({
        name: "admin-shell",
        transformIndexHtml: {
            order: "pre",
            handler: () => `<!doctype html><html><head><meta charset="utf-8">
                <meta name="referrer" content="no-referrer">
                <script>if (location.origin !== ${JSON.stringify(site.origin)}) location.replace(${JSON.stringify(site.origin + "/admin")});</script>
                <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
                <meta name="robots" content="noindex,nofollow"><title>Lyraora</title>
                <link rel="icon" href="/favicon.ico?v=lyraora2"><link rel="icon" type="image/svg+xml" sizes="any" href="/lyraora-logo.svg?v=lyraora2"><script src="/theme-bootstrap.js"></script>
                </head><body><div id="root"></div><script type="module" src="/src/main.jsx"></script></body></html>`,
        },
        generateBundle() {
            const worker = readFileSync(new URL("./scripts/admin-edge.mjs", import.meta.url), "utf8");
            this.emitFile({ type: "asset", fileName: "_worker.js", source:
                worker + "\nexport default adminEdge(" + JSON.stringify(site.origin) + "," + JSON.stringify(api.origin) + ");\n" });
            this.emitFile({ type: "asset", fileName: "_routes.json", source:
                JSON.stringify({ version: 1, include: ["/api/*"], exclude: [] }) });
            for (const fileName of ["favicon.ico", "lyraora-logo.svg", "theme-bootstrap.js", "logo-512.png"]) {
                this.emitFile({ type: "asset", fileName, source: readFileSync(new URL(`./public/${fileName}`, import.meta.url)) });
            }
            for (const fileName of ["_headers", "_redirects", "robots.txt"]) {
                this.emitFile({ type: "asset", fileName, source: readFileSync(new URL(`./public-admin/${fileName}`, import.meta.url)) });
            }
        },
    });
    config.define["import.meta.env.ADMIN_BUILD"] = "true";
    config.define["import.meta.env.VITE_WORKSPACE_ORIGIN"] = JSON.stringify(workspace.origin);
    config.resolve.alias = {
        "@app/routing": fileURLToPath(new URL("./src/app/routing/adminEntry.jsx", import.meta.url)),
        ...config.resolve.alias,
    };
    return config;
});
