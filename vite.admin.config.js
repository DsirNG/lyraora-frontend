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
    if (!env.VITE_API_BASE_URL || new URL(env.VITE_API_BASE_URL).protocol !== "https:") {
        throw new Error("Admin requires an HTTPS VITE_API_BASE_URL");
    }
    config.build.outDir = "dist-admin";
    config.publicDir = false;
    config.plugins.push({
        name: "admin-shell",
        transformIndexHtml: {
            order: "pre",
            handler: () => `<!doctype html><html><head><meta charset="utf-8">
                <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
                <meta name="robots" content="noindex,nofollow"><title>DinQorAI</title>
                <link rel="icon" href="/favicon.ico"><script src="/theme-bootstrap.js"></script>
                </head><body><div id="root"></div><script type="module" src="/src/main.jsx"></script></body></html>`,
        },
        generateBundle() {
            for (const fileName of ["favicon.ico", "theme-bootstrap.js", "_redirects", "_headers", "logo-512.png"]) {
                this.emitFile({ type: "asset", fileName, source: readFileSync(new URL(`./public/${fileName}`, import.meta.url)) });
            }
            this.emitFile({ type: "asset", fileName: "robots.txt", source: "User-agent: *\nDisallow: /\n" });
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
