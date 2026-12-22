import { build, defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { fileURLToPath } from "node:url";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, projectRoot, "VITE_");
    const apiProxyTarget =
        env.VITE_API_PROXY_TARGET?.trim() || "https://api.xiaodongding.dpdns.org";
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
        plugins: [react(), versionManifestPlugin, {
            name: "lyraform-offline",
            resolveId(id) {
                if (id === "virtual:lyraform-offline") return "\0" + id;
            },
            async load(id) {
                if (id !== "\0virtual:lyraform-offline") return;
                const result = await build({
                    configFile: false, publicDir: false, logLevel: "error",
                    build: {
                        write: false, minify: "esbuild",
                        lib: {
                            entry: path.join(projectRoot, "src/features/agent/components/offlineModel.js"),
                            formats: ["iife"], name: "LyraForm",
                        },
                    },
                });
                const chunk = [result].flat()[0].output.find(item => item.type === "chunk");
                return "export default " + JSON.stringify(chunk.code);
            },
        }],
        define: {
            "import.meta.env.ADMIN_BUILD": "false",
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
            port: 3000,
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
