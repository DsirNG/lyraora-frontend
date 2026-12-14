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
    return { cmd: "npx", prefix: ["--yes", "wrangler"] };
}

function runCommand(command, args, { cwd = frontendRoot, env = process.env, captureStdout = false } = {}) {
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
        child.once("exit", (code) => {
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

function extractAccountIdByName(whoamiOutput, targetAccountName) {
    const lines = whoamiOutput.split(/\r?\n/);
    for (const line of lines) {
        const match = line.match(/│\s*([^│]+?)\s*│\s*([a-f0-9]{32})\s*│/i);
        if (match && match[1].trim() === targetAccountName) {
            return match[2].trim();
        }
    }
    const allMatches = [...whoamiOutput.matchAll(/│\s*([^│]+?)\s*│\s*([a-f0-9]{32})\s*│/gi)];
    if (allMatches.length === 1) return allMatches[0][2].trim();
    return null;
}

async function resolveCloudflareEnv(wrangler, baseEnv, targetAccountName) {
    if (baseEnv.CLOUDFLARE_ACCOUNT_ID) {
        return { ...baseEnv };
    }
    const candidateConfigs = [baseEnv.XDG_CONFIG_HOME].filter(Boolean);
    const sharedCliConfig = resolve(frontendRoot, "../.wrangler-cli-config");
    if (await fileExists(sharedCliConfig)) {
        candidateConfigs.push(sharedCliConfig);
    }
    candidateConfigs.push("");

    for (const xdg of candidateConfigs) {
        const probeEnv = { ...baseEnv };
        if (xdg) probeEnv.XDG_CONFIG_HOME = xdg;
        try {
            const out = await runCommand(
                wrangler.cmd,
                [...wrangler.prefix, "whoami"],
                { env: probeEnv, captureStdout: true },
            );
            const accountId = extractAccountIdByName(out, targetAccountName);
            if (accountId) {
                return { ...probeEnv, CLOUDFLARE_ACCOUNT_ID: accountId };
            }
        } catch {
            // Try next candidate auth store.
        }
    }
    return { ...baseEnv };
}

async function main() {
    const args = new Set(process.argv.slice(2));
    const dryRun = args.has("--dry-run");
    const skipBuild = args.has("--skip-build");

    let fileVars = {};
    if (await fileExists(envFilePath)) {
        fileVars = parseEnvFile(await readFile(envFilePath, "utf8"));
    }
    const mergedEnv = { ...fileVars, ...process.env };
    const projectName = mergedEnv.CF_PAGES_PROJECT || "xiaod";
    const branch = mergedEnv.CF_PAGES_BRANCH || "refactor/frontend-architecture";
    const accountName = mergedEnv.CF_PAGES_ACCOUNT_NAME || "dinqor-web";

    const wrangler = await resolveWranglerCommand();
    const cfEnv = await resolveCloudflareEnv(wrangler, mergedEnv, accountName);

    if (dryRun) {
        console.log("[DRY RUN] Frontend Cloudflare Pages Deployment Plan:");
        console.log(`  Project: ${projectName}`);
        console.log(`  Branch:  ${branch}`);
        console.log(`  Account: ${accountName} (${cfEnv.CLOUDFLARE_ACCOUNT_ID ? "resolved" : "will use active Wrangler login"})`);
        console.log(`  Output:  ${distDir}`);
        return;
    }

    if (!mergedEnv.VITE_ADMIN_ORIGIN) throw new Error("Set VITE_ADMIN_ORIGIN for the client release");
    if (!skipBuild) {
        console.log("1/2 Building production frontend bundle...");
        const pnpmCmd = process.env.npm_execpath ? process.execPath : "pnpm";
        const pnpmArgs = process.env.npm_execpath
            ? [process.env.npm_execpath, "build:client"]
            : ["build:client"];
        await runCommand(pnpmCmd, pnpmArgs, { env: mergedEnv });
    }

    console.log(`2/2 Deploying dist-client to Cloudflare Pages project '${projectName}' (${branch})...`);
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
