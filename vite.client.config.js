import { defineConfig, loadEnv } from "vite";
import { fileURLToPath } from "node:url";
import baseConfig from "./vite.config.js";

export default defineConfig(options => {
    const config = baseConfig(options);
    const env = loadEnv(options.mode, fileURLToPath(new URL(".", import.meta.url)), "VITE_");
    config.build.outDir = "dist-client";
    config.resolve.alias = {
        "@app/routing/adminRoute": fileURLToPath(new URL("./src/app/routing/adminRedirect.js", import.meta.url)),
        ...config.resolve.alias,
    };
    if (env.VITE_ADMIN_ORIGIN) {
        const origin = new URL(env.VITE_ADMIN_ORIGIN);
        if (origin.protocol !== "https:" || origin.href !== `${origin.origin}/`) {
            throw new Error("VITE_ADMIN_ORIGIN must be a bare HTTPS origin");
        }
        // Do not bootstrap user auth on direct visits to old admin bookmarks.
        config.plugins.push({
            name: "client-admin-entry",
            transformIndexHtml() {
                const site = JSON.stringify(origin.origin);
                return [{ tag: "script", injectTo: "head-prepend", children:
                    `if (/^\\/admin(?:\\/|$)/i.test(location.pathname) && location.origin !== ${site}) location.replace(${site} + "/admin");` }];
            },
        });
    }
    return config;
});
