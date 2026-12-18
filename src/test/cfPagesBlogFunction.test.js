import test from "node:test";
import assert from "node:assert/strict";
import {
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
            "https://dinqorai-blog.pages.dev/blog/154/",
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
