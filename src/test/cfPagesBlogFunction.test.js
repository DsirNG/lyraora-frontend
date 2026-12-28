import test from "node:test";
import assert from "node:assert/strict";
import {
    handleBlogMedia,
    onRequest,
    rewriteBlogHtml,
    rewriteBrand,
} from "../../functions/blog/[[path]].js";

const UPSTREAM_HTML = `<!doctype html><html><head>
<link rel="icon" href="/blog/favicon.ico" sizes="any" />
<link rel="icon" type="image/png" sizes="48x48" href="/blog/favicon-48x48.png" />
<title>某篇文章 · DinQorAI Blog</title>
<meta property="og:site_name" content="DinQorAI" />
</head><body><div id="root"></div></body></html>`;

function mockUpstream(handler) {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = handler;
    return () => {
        globalThis.fetch = originalFetch;
    };
}

test("rewriteBrand replaces display copy but keeps internal identifiers", () => {
    const input =
        'brand:{name:"DinQor"} badge:"DinQorAI 平台博客" ' +
        'key:"dinqor.workspace.theme" api:"https://api.dinqor.cn" ' +
        'app:"https://dinqor.cn/app"';
    const output = rewriteBrand(input);
    assert.match(output, /name:"Lyraora"/);
    assert.match(output, /Lyraora 平台博客/);
    assert.match(output, /dinqor\.workspace\.theme/);
    assert.match(output, /api\.dinqor\.cn/);
    assert.match(output, /https:\/\/www\.lyraora\.com\/app/);
    assert.doesNotMatch(output, /DinQor/);
});

test("rewriteBlogHtml swaps favicons and adds canonical", () => {
    const output = rewriteBlogHtml(UPSTREAM_HTML, "/blog/154/");
    assert.match(output, /<title>某篇文章 · Lyraora Blog<\/title>/);
    assert.match(output, /og:site_name" content="Lyraora"/);
    assert.match(output, /href="\/favicon\.ico"/);
    assert.match(output, /href="\/favicon-48x48\.png"/);
    assert.match(
        output,
        /rel="canonical" href="https:\/\/www\.lyraora\.com\/blog\/154\/"/,
    );
    assert.doesNotMatch(output, /DinQor/);
});

test("rewriteBlogHtml keeps an existing canonical", () => {
    const html = UPSTREAM_HTML.replace(
        "</head>",
        '<link rel="canonical" href="https://www.lyraora.com/blog/" /></head>',
    );
    const output = rewriteBlogHtml(html, "/blog/");
    assert.equal(output.match(/rel="canonical"/g).length, 1);
});

test("proxies and rewrites blog HTML, dropping stale validators", async () => {
    const restore = mockUpstream(async (targetUrl, init) => {
        assert.equal(
            targetUrl,
            "https://lyraora-blog.pages.dev/blog/154/",
        );
        assert.equal(init.headers.get("accept-encoding"), "identity");
        return new Response(UPSTREAM_HTML, {
            status: 200,
            headers: {
                "Content-Type": "text/html; charset=utf-8",
                ETag: '"stale"',
                "Content-Length": "999",
            },
        });
    });
    try {
        const res = await onRequest({
            request: new Request("https://www.lyraora.com/blog/154/"),
            env: {},
        });
        assert.equal(res.status, 200);
        assert.equal(res.headers.get("etag"), null);
        assert.equal(res.headers.get("content-length"), null);
        const body = await res.text();
        assert.match(body, /Lyraora Blog/);
        assert.doesNotMatch(body, /DinQor/);
    } finally {
        restore();
    }
});

test("rewrites blog JS bundle brand copy", async () => {
    const restore = mockUpstream(
        async () =>
            new Response('const b={name:"DinQor",badge:"DinQorAI 平台博客"}', {
                status: 200,
                headers: { "Content-Type": "application/javascript" },
            }),
    );
    try {
        const res = await onRequest({
            request: new Request(
                "https://www.lyraora.com/blog/assets/index-abc.js",
            ),
            env: {},
        });
        const body = await res.text();
        assert.match(body, /name:"Lyraora"/);
        assert.doesNotMatch(body, /DinQor/);
    } finally {
        restore();
    }
});

test("renames stored author in blog API JSON, keeps content", async () => {
    const payload = JSON.stringify({
        data: {
            title: "DinQorAI 使用心得",
            content: "正文提到 DinQorAI 不改",
            author: "DinQorAI",
        },
    });
    const restore = mockUpstream(
        async () =>
            new Response(payload, {
                status: 200,
                headers: { "Content-Type": "application/json" },
            }),
    );
    try {
        const res = await onRequest({
            request: new Request(
                "https://www.lyraora.com/blog/api/blog/posts/154",
            ),
            env: {},
        });
        const data = (await res.json()).data;
        assert.equal(data.author, "Lyraora");
        assert.equal(data.title, "DinQorAI 使用心得");
        assert.equal(data.content, "正文提到 DinQorAI 不改");
    } finally {
        restore();
    }
});

test("rewrites gateway media URLs in blog API JSON to same-origin", async () => {
    const payload = JSON.stringify({
        data: {
            author: "DinQorAI",
            coverImage:
                "https://api.xiaodongding.dpdns.org/api/public/blog/media/1/2026/12/cover.jpg",
            content:
                "![图](http://api.xiaodongding.dpdns.org/api/public/blog/media/1/2026/12/body.png) " +
                "外链 https://api.xiaodongding.dpdns.org/other 保持不变",
        },
    });
    const restore = mockUpstream(
        async () =>
            new Response(payload, {
                status: 200,
                headers: { "Content-Type": "application/json" },
            }),
    );
    try {
        const res = await onRequest({
            request: new Request(
                "https://www.lyraora.com/blog/api/blog/posts",
            ),
            env: {},
        });
        const data = (await res.json()).data;
        assert.equal(data.author, "Lyraora");
        assert.equal(data.coverImage, "/blog/media/1/2026/12/cover.jpg");
        assert.match(data.content, /!\[图\]\(\/blog\/media\/1\/2026\/12\/body\.png\)/);
        assert.match(
            data.content,
            /https:\/\/api\.xiaodongding\.dpdns\.org\/other/,
        );
    } finally {
        restore();
    }
});

test("proxies /blog/media with long public cache, hiding signed URL", async () => {
    const restore = mockUpstream(async (targetUrl, init) => {
        assert.equal(
            targetUrl,
            "https://api.xiaodongding.dpdns.org/api/public/blog/media/1/2026/12/cover.jpg",
        );
        assert.equal(init.redirect, "follow");
        return new Response("jpeg-bytes", {
            status: 200,
            headers: {
                "Content-Type": "image/jpeg",
                "Content-Length": "10",
                "Cache-Control": "private, max-age=600",
            },
        });
    });
    try {
        const res = await onRequest({
            request: new Request(
                "https://www.lyraora.com/blog/media/1/2026/12/cover.jpg",
            ),
            env: {},
        });
        assert.equal(res.status, 200);
        assert.equal(res.headers.get("content-type"), "image/jpeg");
        assert.equal(
            res.headers.get("cache-control"),
            "public, max-age=2592000, immutable",
        );
        assert.equal(await res.text(), "jpeg-bytes");
    } finally {
        restore();
    }
});

test("passes through media upstream failure uncached", async () => {
    const restore = mockUpstream(
        async () =>
            new Response("not found", {
                status: 404,
                headers: { "Content-Type": "text/plain" },
            }),
    );
    try {
        const res = await onRequest({
            request: new Request(
                "https://www.lyraora.com/blog/media/1/missing.jpg",
            ),
            env: {},
        });
        assert.equal(res.status, 404);
        assert.equal(res.headers.get("cache-control"), "no-store");
    } finally {
        restore();
    }
});

test("rejects illegal media paths without calling upstream", async () => {
    let called = false;
    const restore = mockUpstream(async () => {
        called = true;
        return new Response("x", { status: 200 });
    });
    try {
        // Direct calls: URL parsing would normalize dot segments away
        // before onRequest ever sees them.
        for (const path of [
            "/blog/media/../secret",
            "/blog/media/%2e%2e/secret",
            "/blog/media//double.jpg",
            "/blog/media/",
            "/blog/media/has space.jpg",
        ]) {
            const res = await handleBlogMedia(path);
            assert.equal(res.status, 400, path);
            assert.equal(res.headers.get("cache-control"), "no-store");
        }
        assert.equal(called, false);
    } finally {
        restore();
    }
});

test("serves Lyraora brand assets from local deployment", async () => {
    let fetchedPath = null;
    const res = await onRequest({
        request: new Request(
            "https://www.lyraora.com/blog/assets/workspace-logo.png",
        ),
        env: {
            ASSETS: {
                async fetch(url) {
                    fetchedPath = new URL(url).pathname;
                    return new Response("png", {
                        status: 200,
                        headers: { "Content-Type": "image/png" },
                    });
                },
            },
        },
    });
    assert.equal(res.status, 200);
    assert.equal(fetchedPath, "/logo-512.png");
});
