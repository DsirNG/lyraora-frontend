import { accountIdFor, clientTarget } from "./pages-target.mjs";
import { spawn } from "node:child_process";
import { access, readFile } from "node:fs/promises";
import { resolve } from "node:path";

const frontendRoot = resolve(import.meta.dirname, "..");
const distDir = resolve(frontendRoot, "dist-client");
const envFilePath = resolve(frontendRoot, ".deploy.pages.env");

function parseEnvFile(content) {
    const result = {};
    for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith("#")) continue;
        const eq = line.indexOf("=");
        if (eq <= 0) continue;
        const key = line.slice(0, eq).trim();
        let value = line.slice(eq + 1).trim();
        if (
            (value.startsWith('"') && value.endsWith('"')) ||
            (value.startsWith("'") && value.endsWith("'"))
        ) {
            value = value.slice(1, -1);
        }
        result[key] = value;
    }
    return result;
}

async function fileExists(targetPath) {
    try {
        await access(targetPath);
        return true;
    } catch {
        return false;
    }
}

async function resolveWranglerCommand() {
    const candidates = [
        resolve(frontendRoot, "node_modules/wrangler/bin/wrangler.js"),
        resolve(
            frontendRoot,
            "../xander-lab-backend/workers/node_modules/wrangler/bin/wrangler.js",
        ),
    ];
    for (const scriptPath of candidates) {
        if (await fileExists(scriptPath)) {
            return { cmd: process.execPath, prefix: [scriptPath] };
        }
    }
    return { cmd: "npx", prefix: ["--yes", "wrangler@4.149.0"] };
}

function runCommand(
    command,
    args,
    { cwd = frontendRoot, env = process.env, captureStdout = false } = {},
) {
    return new Promise((resolvePromise, rejectPromise) => {
        const chunks = [];
        const child = spawn(command, args, {
            cwd,
            env: { ...env, CI: "1" },
            stdio: ["ignore", captureStdout ? "pipe" : "inherit", "inherit"],
            shell: process.platform === "win32" && !command.endsWith(".exe"),
        });
        child.once("error", rejectPromise);
        if (captureStdout && child.stdout) {
            child.stdout.on("data", (chunk) => chunks.push(chunk));
        }
        child.once("close", (code) => {
            if (code === 0) {
                resolvePromise(
                    captureStdout ? Buffer.concat(chunks).toString("utf8") : "",
                );
            } else {
                rejectPromise(
                    new Error(
                        `Command failed (${code ?? "unknown"}): ${command} ${args.join(" ")}`,
                    ),
                );
            }
        });
    });
}

async function main() {
    const args = new Set(process.argv.slice(2));
    const dryRun = args.has("--dry-run");
    const skipBuild = args.has("--skip-build");
    const buildOnly = args.has("--build-only");
    if (dryRun && buildOnly) {
        throw new Error("--dry-run cannot be combined with --build-only");
    }

    let fileVars = {};
    if (await fileExists(envFilePath)) {
        fileVars = parseEnvFile(await readFile(envFilePath, "utf8"));
    }
    const mergedEnv = { ...fileVars, ...process.env };
    const { projectName, branch, accountName } = clientTarget(mergedEnv);
    const wrangler = await resolveWranglerCommand();
    const query = async (args, env) =>
        JSON.parse(
            await runCommand(
                wrangler.cmd,
                [...wrangler.prefix, ...args, "--json"],
                { env, captureStdout: true },
            ),
        );
    const identity = await query(["whoami"], mergedEnv);
    const accountId = accountIdFor(identity.accounts, mergedEnv);
    const cfEnv = { ...mergedEnv, CLOUDFLARE_ACCOUNT_ID: accountId };
    const projects = await query(["pages", "project", "list"], cfEnv);
    if (
        !projects.some(
            (p) =>
                p["Project Name"] === projectName &&
                String(p["Project Domains"])
                    .split(/,\s*/)
                    .includes("lyraora-web.pages.dev"),
        )
    ) {
        throw new Error(
            "Expected lyraora-web.pages.dev in the selected account",
        );
    }
    mergedEnv.VITE_ADMIN_ORIGIN ||= "https://dinqor-admin.pages.dev";
    mergedEnv.VITE_API_BASE_URL ||= "https://api.xiaodongding.dpdns.org";
    mergedEnv.VITE_REQUEST_TIMEOUT ||= "30000";
    delete mergedEnv.CLOUDFLARE_API_TOKEN;

    if (dryRun && !args.has("--verify-build")) {
        console.log("[DRY RUN] Frontend Cloudflare Pages Deployment Plan:");
        console.log(`  Project: ${projectName}`);
        console.log(`  Branch:  ${branch}`);
        console.log(`  Account: ${accountName} (verified)`);
        console.log(`  Output:  ${distDir}`);
        return;
    }

    if (!skipBuild) {
        console.log("1/2 Building production frontend bundle...");
        const pnpmCmd = process.env.npm_execpath ? process.execPath : "pnpm";
        const pnpmArgs = process.env.npm_execpath
            ? [process.env.npm_execpath, "build:client"]
            : ["build:client"];
        await runCommand(pnpmCmd, pnpmArgs, { env: mergedEnv });
    }

    // SEO 预渲染：生成博客静态页与完整 sitemap（博客 URL 全量），
    // 否则 dist-client 里只有 public/sitemap.xml 的 5 条静态 URL。
    console.log("Generating SEO pages and sitemap into dist-client...");
    const seoEnv = {
        ...mergedEnv,
        SEO_DIST_DIR: distDir,
        SEO_PRERENDER_REQUIRED: "true",
    };
    await runCommand(
        process.execPath,
        [resolve(frontendRoot, "scripts/generate-meta.js")],
        { env: seoEnv },
    );
    await runCommand(
        process.execPath,
        [resolve(frontendRoot, "scripts/prerender-seo.js")],
        { env: seoEnv },
    );

    for (const file of [
        "index.html",
        "_headers",
        "_redirects",
        "version.json",
    ]) {
        await access(resolve(distDir, file));
    }
    const version = JSON.parse(
        await readFile(resolve(distDir, "version.json"), "utf8"),
    ).version;
    if (!version) throw new Error("Missing client build version");
    console.log("Verified client build", version, "for", projectName, branch);
    if (dryRun || buildOnly) return;

    console.log(
        `2/2 Deploying dist-client to Cloudflare Pages project '${projectName}' (${branch})...`,
    );
    await runCommand(
        wrangler.cmd,
        [
            ...wrangler.prefix,
            "pages",
            "deploy",
            distDir,
            "--project-name",
            projectName,
            "--branch",
            branch,
            "--commit-dirty=true",
        ],
        { env: cfEnv },
    );
}

await main();
