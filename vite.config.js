import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { fileURLToPath } from "node:url";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));

// https://vite.dev/config/
export default defineConfig(({ mode, command }) => {
    const env = loadEnv(mode, projectRoot, "VITE_");
    const admin = mode === "admin";
    const adminApi = env.VITE_ADMIN_API_BASE_URL?.trim();
    if (admin && command === "build" && (!adminApi || !adminApi.startsWith("https://") ||
        new URL(adminApi).origin !== adminApi || adminApi === env.VITE_API_BASE_URL)) {
        throw new Error("VITE_ADMIN_API_BASE_URL must be a dedicated HTTPS origin without a trailing slash");
    }
    const apiProxyTarget = admin
        ? env.VITE_ADMIN_API_PROXY_TARGET?.trim() || "http://127.0.0.1:8795"
        : env.VITE_API_PROXY_TARGET?.trim() || "https://api.xiaodongding.dpdns.org";
    const appVersion = `${Date.now()}`;

    const versionManifestPlugin = {
        name: "version-manifest",
        configureServer(server) {
            server.middlewares.use((req, res, next) => {
                if (req.url && req.url.split("?")[0] === "/version.json") {
                    res.statusCode = 200;
                    res.setHeader("Content-Type", "application/json");
                    res.setHeader("Cache-Control", "no-store");
                    res.end(JSON.stringify({ version: appVersion }));
                    return;
                }
                next();
            });
        },
        generateBundle() {
            this.emitFile({
                type: "asset",
                fileName: "version.json",
                source: JSON.stringify({ version: appVersion }),
            });
        },
    };

    return {
        publicDir: admin ? "public-admin" : "public",
        plugins: [react(), versionManifestPlugin, admin && {
            name: "admin-html",
            transformIndexHtml: {
                order: "pre",
                handler: () => `<!doctype html><html lang="zh-CN"><head>
                    <meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
                    <meta name="robots" content="noindex,nofollow"><title>DinQorAI Admin</title>
                    </head><body><div id="root"></div><script type="module" src="/src/main.jsx"></script></body></html>`,
            },
        }],
        define: {
            "import.meta.env.VITE_APP_VERSION": JSON.stringify(appVersion),
        },
        test: {
            environment: "jsdom",
            setupFiles: "./src/test/setup.js",
            include: ["src/**/*.test.{jsx,tsx}"],
            css: false,
        },
        resolve: {
            alias: {
                "@site-app": path.resolve(projectRoot, admin ? "src/AdminApp.jsx" : "src/App.jsx"),
                "@": path.resolve(projectRoot, "./src"),
                "@app": path.resolve(projectRoot, "./src/app"),
                "@shared": path.resolve(projectRoot, "./src/shared"),
                "@features": path.resolve(projectRoot, "./src/features"),
                "@config": path.resolve(projectRoot, "./src/config"),
                "@api": path.resolve(projectRoot, "./src/api"),
                "@locales": path.resolve(projectRoot, "./src/locales"),
                "@styles": path.resolve(projectRoot, "./src/styles"),
            },
        },
        build: {
            outDir: admin ? "dist-admin" : "dist",
            // Docker/CI only needs the emitted assets. Calculating compressed
            // sizes walks every generated chunk after bundling and can leave a
            // small deployment host silent long enough for SSH to time out.
            reportCompressedSize: false,
            rollupOptions: {
                output: {
                    manualChunks(id) {
                        if (id.includes("node_modules")) {
                            if (id.includes("react-syntax-highlighter"))
                                return "vendor-highlight";
                            if (
                                id.includes("react-markdown") ||
                                id.includes("remark-gfm")
                            )
                                return "vendor-markdown";
                            if (id.includes("framer-motion"))
                                return "vendor-motion";
                            if (
                                id.includes("react-dom") ||
                                id.includes("react-router") ||
                                id.includes("react-i18next") ||
                                id.includes("i18next")
                            )
                                return "vendor-react";
                            if (id.includes("lucide-react"))
                                return "vendor-icons";
                            if (id.includes("axios")) return "vendor-http";
                        }
                    },
                },
            },
        },
        server: {
            host: "0.0.0.0",
            port: admin ? 3001 : 3000,
            strictPort: admin,
            proxy: {
                "/api": {
                    target: apiProxyTarget,
                    changeOrigin: true,
                    // rewrite: (path) => path.replace(/^\/api/, ''),
                },
            },
        },
    };
});
