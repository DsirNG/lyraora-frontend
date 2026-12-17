const CONNECTOR_CHANNEL = "dinqorai-platform-connector";

const escapeHtml = (value = "") =>
    String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

const formatInlineMarkdown = (text = "") =>
    escapeHtml(text)
        .replace(
            /!\[([^\]]*)\]\((https?:\/\/[^)\s]+|data:image\/[^)\s]+)(?:\s+(?:&quot;[^&]*&quot;|'[^']*'))?\)/g,
            '<img src="$2" alt="$1" />',
        )
        .replace(
            /\[([^\]]+)\]\((https?:\/\/[^)\s]+)(?:\s+(?:&quot;[^&]*&quot;|'[^']*'))?\)/g,
            '<a href="$2">$1</a>',
        )
        .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
        .replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, "$1<em>$2</em>")
        .replace(/`([^`]+)`/g, "<code>$1</code>");

/** Full GFM-compatible Markdown-to-HTML converter for HTML-based creator platforms. */
export const markdownToBasicHtml = (markdown = "") => {
    if (!markdown) return "";
    const lines = String(markdown).replace(/\r\n/g, "\n").split("\n");
    const out = [];
    let i = 0;

    while (i < lines.length) {
        const line = lines[i];
        const trimmed = line.trim();
        if (!trimmed) {
            i += 1;
            continue;
        }
        if (trimmed.startsWith("```")) {
            const lang = trimmed.slice(3).trim().split(/\s+/)[0] || "";
            const codeLines = [];
            i += 1;
            while (i < lines.length && !lines[i].trim().startsWith("```")) {
                codeLines.push(lines[i]);
                i += 1;
            }
            if (i < lines.length) i += 1;
            const cls = lang ? ` class="language-${escapeHtml(lang)}"` : "";
            out.push(
                `<pre><code${cls}>${escapeHtml(codeLines.join("\n"))}</code></pre>`,
            );
            continue;
        }
        const heading = trimmed.match(/^(#{1,6})\s+(.+)$/);
        if (heading) {
            const lvl = heading[1].length;
            out.push(`<h${lvl}>${formatInlineMarkdown(heading[2])}</h${lvl}>`);
            i += 1;
            continue;
        }
        if (/^[-*_]{3,}$/.test(trimmed)) {
            out.push("<hr />");
            i += 1;
            continue;
        }
        if (
            trimmed.startsWith("|") &&
            i + 1 < lines.length &&
            /^\|\s*:?-+/.test(lines[i + 1].trim())
        ) {
            const parseRow = (r) =>
                r
                    .trim()
                    .replace(/^\|/, "")
                    .replace(/\|$/, "")
                    .split("|")
                    .map((c) => formatInlineMarkdown(c.trim()));
            const headers = parseRow(trimmed);
            i += 2;
            const bodyRows = [];
            while (i < lines.length && lines[i].trim().startsWith("|")) {
                bodyRows.push(parseRow(lines[i]));
                i += 1;
            }
            const thead = `<thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead>`;
            const tbody = `<tbody>${bodyRows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody>`;
            out.push(`<table>${thead}${tbody}</table>`);
            continue;
        }
        if (trimmed.startsWith(">")) {
            const quoteLines = [];
            while (i < lines.length && lines[i].trim().startsWith(">")) {
                quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
                i += 1;
            }
            out.push(
                `<blockquote><p>${quoteLines.map(formatInlineMarkdown).join("<br />")}</p></blockquote>`,
            );
            continue;
        }
        if (/^[-*+]\s+/.test(trimmed)) {
            const items = [];
            while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
                items.push(
                    `<li>${formatInlineMarkdown(lines[i].trim().replace(/^[-*+]\s+/, ""))}</li>`,
                );
                i += 1;
            }
            out.push(`<ul>${items.join("")}</ul>`);
            continue;
        }
        if (/^\d+\.\s+/.test(trimmed)) {
            const items = [];
            while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
                items.push(
                    `<li>${formatInlineMarkdown(lines[i].trim().replace(/^\d+\.\s+/, ""))}</li>`,
                );
                i += 1;
            }
            out.push(`<ol>${items.join("")}</ol>`);
            continue;
        }
        const paraLines = [];
        while (
            i < lines.length &&
            lines[i].trim() !== "" &&
            !lines[i].trim().startsWith("```") &&
            !/^(#{1,6}\s+|[-*+]\s+|\d+\.\s+|>\s?|[-*_]{3,}$)/.test(
                lines[i].trim(),
            )
        ) {
            paraLines.push(formatInlineMarkdown(lines[i].trim()));
            i += 1;
        }
        if (paraLines.length) {
            out.push(`<p>${paraLines.join("<br />")}</p>`);
        }
    }
    return out.join("\n");
};

export function requestConnector(payload, { onProgress, signal } = {}) {
    const requestId = window.crypto.randomUUID();
    const timeoutMs =
        payload.type === "LOCAL_SYNC_ARTICLE"
            ? null
            : payload.type === "READ_PROFILE"
              ? 30000
              : payload.type === "START" ||
                  payload.type === "CHECK_LOCAL_AUTH" ||
                  payload.type === "TAVILY_AUTHORIZE_CONSOLE"
                ? 15000
                : payload.type === "PING"
                  ? 600
                  : 2500;
    const expectedReplies = new Set([
        "PONG",
        "START_RESULT",
        "PROFILE_RESULT",
        "LOCAL_AUTH_RESULT",
        "OPEN_LOCAL_LOGIN_RESULT",
        "LOCAL_SYNC_RESULT",
        "TAVILY_AUTHORIZE_CONSOLE_RESULT",
    ]);
    return new Promise((resolve, reject) => {
        if (signal?.aborted) {
            const err = new Error("LOCAL_SYNC_CANCELLED");
            err.code = "LOCAL_SYNC_CANCELLED";
            reject(err);
            return;
        }
        const cleanup = () => {
            if (timeout !== null) window.clearTimeout(timeout);
            window.removeEventListener("message", onMessage);
            if (signal) signal.removeEventListener("abort", onAbort);
        };
        const onAbort = () => {
            cleanup();
            if (payload.type === "LOCAL_SYNC_ARTICLE") {
                window.postMessage(
                    {
                        channel: CONNECTOR_CHANNEL,
                        type: "CANCEL_LOCAL_SYNC",
                        requestId,
                    },
                    window.location.origin,
                );
            }
            const err = new Error("LOCAL_SYNC_CANCELLED");
            err.code = "LOCAL_SYNC_CANCELLED";
            reject(err);
        };
        const timeout =
            timeoutMs == null
                ? null
                : window.setTimeout(() => {
                      cleanup();
                      reject(new Error("Browser connector is not available"));
                  }, timeoutMs);
        const onMessage = (event) => {
            if (
                event.source !== window ||
                event.origin !== window.location.origin ||
                event.data?.channel !== CONNECTOR_CHANNEL ||
                event.data.requestId !== requestId
            )
                return;

            if (event.data.type === "LOCAL_SYNC_PROGRESS") {
                onProgress?.(event.data);
                return;
            }
            if (!expectedReplies.has(event.data.type)) return;
            cleanup();
            if (event.data.type === "PONG") {
                resolve({
                    available: event.data.available === true,
                    version: event.data.version || null,
                    localSyncSupported: event.data.localSyncSupported === true,
                    tavilyConsoleSupported:
                        event.data.tavilyConsoleSupported === true,
                });
            } else if (
                event.data.type === "TAVILY_AUTHORIZE_CONSOLE_RESULT"
            ) {
                resolve({
                    ok: event.data.ok === true,
                    loggedIn: event.data.loggedIn === true,
                    appSession: event.data.appSession || null,
                    account: event.data.account || null,
                    errorCode: event.data.errorCode || null,
                });
            } else if (event.data.type === "PROFILE_RESULT" && event.data.ok) {
                resolve({ profile: event.data.profile });
            } else if (event.data.type === "PROFILE_RESULT") {
                reject(
                    new Error(
                        event.data.errorCode || "WECHAT_PROFILE_NOT_FOUND",
                    ),
                );
            } else if (event.data.type === "LOCAL_AUTH_RESULT") {
                if (event.data.ok)
                    resolve({ platforms: event.data.platforms || {} });
                else reject(new Error("LOCAL_AUTH_CHECK_FAILED"));
            } else if (event.data.type === "OPEN_LOCAL_LOGIN_RESULT") {
                if (event.data.ok) resolve({ ok: true });
                else reject(new Error("OPEN_LOCAL_LOGIN_FAILED"));
            } else if (event.data.type === "LOCAL_SYNC_RESULT") {
                if (event.data.ok) {
                    resolve({
                        ok: true,
                        platform: event.data.platform,
                        deliveryMode:
                            event.data.deliveryMode || "api_draft",
                        draftOnly: event.data.draftOnly !== false,
                        url: event.data.url || null,
                    });
                } else {
                    const err = new Error(
                        event.data.message ||
                            event.data.errorCode ||
                            "LOCAL_SYNC_FAILED",
                    );
                    err.code = event.data.errorCode || "LOCAL_SYNC_FAILED";
                    reject(err);
                }
            } else if (event.data.ok) {
                resolve({ ok: true });
            } else {
                reject(
                    new Error(
                        "Browser connector could not open the platform page",
                    ),
                );
            }
        };
        window.addEventListener("message", onMessage);
        if (signal) signal.addEventListener("abort", onAbort, { once: true });
        window.postMessage(
            { channel: CONNECTOR_CHANNEL, ...payload, requestId },
            window.location.origin,
        );
    });
}

/** Probes extension availability, version, and local-sync support. */
export const getPlatformConnectorInfo = () =>
    requestConnector({ type: "PING" })
        .then((reply) => ({
            available: reply?.available === true,
            version: reply?.version || null,
            localSyncSupported: reply?.localSyncSupported === true,
            tavilyConsoleSupported: reply?.tavilyConsoleSupported === true,
        }))
        .catch(() => ({
            available: false,
            version: null,
            localSyncSupported: false,
            tavilyConsoleSupported: false,
        }));

/** Checks Tavily browser login via the connector extension and returns appSession for backend quota sync. */
export const authorizeTavilyConsoleSession = ({
    openLoginIfMissing = true,
} = {}) =>
    requestConnector({
        type: "TAVILY_AUTHORIZE_CONSOLE",
        openLoginIfMissing,
    });

/** Checks whether the installed browser extension injected its page bridge. */
export const isPlatformConnectorAvailable = () =>
    getPlatformConnectorInfo().then((info) => info.available);

/** Probes local browser login states across high-risk platforms without sending cookies to servers. */
export const checkLocalPlatformAuthStatuses = async (
    platforms,
    { forceRefresh = false } = {},
) => {
    const reply = await requestConnector({
        type: "CHECK_LOCAL_AUTH",
        platforms,
        forceRefresh,
    });
    return reply?.platforms || {};
};

/** Opens the target platform's creator/login page directly in a new local browser tab. */
export const openLocalPlatformLogin = (platform) =>
    requestConnector({ type: "OPEN_LOCAL_LOGIN", platform });

/** Dispatches an article to the browser extension for full image-rehosting + real draft/publish sync. */
export const syncArticleViaLocalConnector = (
    platform,
    article,
    { mode = "draft", format, onProgress, signal } = {},
) => {
    const markdown = article?.markdown ?? article?.content ?? "";
    const html = article?.html || markdownToBasicHtml(markdown);
    const rawTags = Array.isArray(article?.tags)
        ? article.tags.map((item) =>
              typeof item === "string" ? item : item?.name || "",
          )
        : [];
    return requestConnector(
        {
            type: "LOCAL_SYNC_ARTICLE",
            platform,
            mode,
            format,
            article: {
                title: article?.title || "",
                markdown,
                html,
                summary: article?.summary || "",
                cover: article?.coverImage || article?.cover || "",
                tags: rawTags.filter(Boolean),
            },
        },
        { onProgress, signal },
    );
};
