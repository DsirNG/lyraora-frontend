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
    if (env.VITE_ASSET_BASE_URL) {
        const assetOrigin = new URL(env.VITE_ASSET_BASE_URL);
        if (
            assetOrigin.protocol !== "https:" ||
            assetOrigin.href !== `${assetOrigin.origin}/`
        ) {
            throw new Error("VITE_ASSET_BASE_URL must be a bare HTTPS origin");
        }
        const siteOrigin = new URL(
            env.VITE_SITE_ORIGIN || "https://www.lyraora.com",
        );
        if (
            siteOrigin.protocol !== "https:" ||
            siteOrigin.href !== `${siteOrigin.origin}/`
        ) {
            throw new Error("VITE_SITE_ORIGIN must be a bare HTTPS origin");
        }
        const cdnOrigin = assetOrigin.origin;
        const pageOrigin = siteOrigin.origin;
        config.experimental = {
            ...config.experimental,
            renderBuiltUrl(filename, { hostType, type }) {
                if (type === "asset" && filename.startsWith("assets/")) {
                    // Web Workers must stay same-origin; cross-origin Worker URLs throw SecurityError.
                    if (
                        hostType === "js" &&
                        /\.worker-[^/]+\.js$/.test(filename)
                    ) {
                        return {
                            runtime: `new URL("/${filename}", self.location.origin).href`,
                        };
                    }
                    return `${cdnOrigin}/${filename}`;
                }
                if (type === "public" && hostType === "css") {
                    // CSS url() resolves relative to the stylesheet origin (cdnOrigin), not the document.
                    return `${pageOrigin}/${filename}`;
                }
                if (hostType === "html") {
                    return `/${filename}`;
                }
                return { relative: true };
            },
        };
    }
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
