/**
 * Cloudflare Pages Function for `/blog` and `/blog/*`.
 *
 * Proxies the platform blog subpath to the standalone `dinqorai-blog`
 * Cloudflare Pages deployment while preserving path, query string,
 * status codes, and edge SEO headers.
 *
 * The standalone blog deployment still carries the pre-rebrand
 * DinQorAI name, so HTML/JS/CSS responses are rewritten to the
 * Lyraora brand on the way through. Serving the local prerendered
 * HTML instead is not an option: the main SPA has no public blog
 * routes (it would render NotFound), and the blog UI, its assets
 * and its `/blog/api/*` calls all live in the standalone deployment.
 * Article content comes from the API as JSON and is left untouched;
 * only stored author fields that still say DinQorAI are renamed.
 */

const DEFAULT_BLOG_ORIGIN = "https://dinqorai-blog.pages.dev";
const SITE_ORIGIN = "https://www.lyraora.com";

// Brand assets served from this deployment (new Lyraora logo)
// instead of the standalone blog's old-brand copies.
const LOCAL_BRAND_ASSETS = new Map([
    ["/blog/favicon.ico", "/favicon.ico"],
    ["/blog/favicon-48x48.png", "/favicon-48x48.png"],
    ["/blog/assets/workspace-logo.png", "/logo-512.png"],
]);

const REWRITABLE_CONTENT_TYPES = [
    "text/html",
    "text/javascript",
    "application/javascript",
    "text/css",
];

/**
 * Replace pre-rebrand display copy. Case-sensitive on purpose:
 * lowercase `dinqor.*` identifiers (localStorage keys, API hosts)
 * are internal and must keep working.
 */
export function rewriteBrand(text) {
    return text
        .replaceAll("https://dinqor.cn/app", `${SITE_ORIGIN}/app`)
        .replaceAll("DinQorAI", "Lyraora")
        .replaceAll("DinQor", "Lyraora");
}

/**
 * Point favicon links at this deployment's Lyraora icons and add a
 * canonical URL when the standalone blog page does not declare one.
 */
export function rewriteBlogHtml(html, pathname) {
    let result = rewriteBrand(html)
        .replaceAll('href="/blog/favicon.ico"', 'href="/favicon.ico"')
        .replaceAll(
            'href="/blog/favicon-48x48.png"',
            'href="/favicon-48x48.png"',
        );

    if (!/rel=["']canonical["']/i.test(result)) {
        const canonicalPath = pathname.endsWith("/")
            ? pathname
            : `${pathname}/`;
        result = result.replace(
            /<\/head>/i,
            `    <link rel="canonical" href="${SITE_ORIGIN}${canonicalPath}" />\n    </head>`,
        );
    }
    return result;
}

const AUTHOR_FIELDS = new Set(["author", "authorName", "nickname"]);

/**
 * Rename stored author fields that still carry the old brand.
 * Titles and article content are never touched.
 */
export function rewriteAuthorFields(value) {
    if (Array.isArray(value)) {
        value.forEach(rewriteAuthorFields);
    } else if (value && typeof value === "object") {
        for (const [key, entry] of Object.entries(value)) {
            if (
                AUTHOR_FIELDS.has(key) &&
                (entry === "DinQorAI" || entry === "DinQor")
            ) {
                value[key] = "Lyraora";
            } else {
                rewriteAuthorFields(entry);
            }
        }
    }
    return value;
}

export async function onRequest(context) {
    const { request, env } = context;
    const url = new URL(request.url);

    const localAsset = LOCAL_BRAND_ASSETS.get(url.pathname);
    if (localAsset && env.ASSETS) {
        return env.ASSETS.fetch(new URL(localAsset, url.origin));
    }

    const blogOrigin = (env.BLOG_ORIGIN || DEFAULT_BLOG_ORIGIN).replace(
        /\/+$/,
        "",
    );
    const targetUrl = `${blogOrigin}${url.pathname}${url.search}`;

    const headers = new Headers(request.headers);
    headers.delete("host");
    headers.set("x-forwarded-host", url.host);
    // The body may be rewritten below; ask upstream for identity
    // encoding so text replacement sees plain text.
    headers.set("accept-encoding", "identity");

    const upstream = await fetch(targetUrl, {
        method: request.method,
        headers,
        body:
            request.method === "GET" || request.method === "HEAD"
                ? undefined
                : request.body,
        redirect: "manual",
    });

    const responseHeaders = new Headers(upstream.headers);
    const location = responseHeaders.get("location");
    if (location && location.startsWith(blogOrigin)) {
        responseHeaders.set(
            "location",
            `${url.origin}${location.slice(blogOrigin.length)}`,
        );
    }

    const contentType = (
        responseHeaders.get("content-type") || ""
    ).toLowerCase();
    const isBlogApiJson =
        url.pathname.startsWith("/blog/api/") &&
        contentType.includes("application/json");
    const rewritable =
        request.method === "GET" &&
        (upstream.status === 200 ||
            (upstream.status === 404 && contentType.includes("text/html"))) &&
        (isBlogApiJson ||
            REWRITABLE_CONTENT_TYPES.some((type) =>
                contentType.includes(type),
            ));

    if (!rewritable) {
        return new Response(upstream.body, {
            status: upstream.status,
            statusText: upstream.statusText,
            headers: responseHeaders,
        });
    }

    const text = await upstream.text();
    let rewritten;
    if (isBlogApiJson) {
        try {
            rewritten = JSON.stringify(
                rewriteAuthorFields(JSON.parse(text)),
            );
        } catch {
            rewritten = text;
        }
    } else if (contentType.includes("text/html")) {
        rewritten = rewriteBlogHtml(text, url.pathname);
    } else {
        rewritten = rewriteBrand(text);
    }

    // Body changed: validators and length from upstream no longer apply.
    responseHeaders.delete("content-length");
    responseHeaders.delete("content-encoding");
    responseHeaders.delete("etag");

    return new Response(rewritten, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: responseHeaders,
    });
}
