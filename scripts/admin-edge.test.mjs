import test from "node:test";
import assert from "node:assert/strict";
import { adminEdge } from "./admin-edge.mjs";
const site = "https://admin.example";
const edge = adminEdge(site, "https://api.example");
const run = (path, opts = {}, host = site) => edge.fetch(new Request(host + path, opts), {});

test("only forwards same-origin admin/auth to a fixed service, with no ambient identity or cookies", async t => {
    const remote = t.mock.method(globalThis, "fetch", async (url, options) => {
        assert.equal(url.href, "https://api.example/api/admin/users?page=2");
        assert.equal(options.headers.get("origin"), site);
        assert.equal(options.headers.get("authorization"), "Bearer test");
        assert.equal(options.headers.has("cookie"), false);
        assert.equal(options.headers.has("x-user-role"), false);
        assert.equal(options.redirect, "manual");
        return Response.json({ code: 401 }, { status: 401, headers: { "access-control-allow-origin": site, "set-cookie": "test=1" } });
    });
    const response = await run("/api/admin/users?page=2", { headers: { authorization: "Bearer test", cookie: "test", "x-user-role": "ADMIN" } });
    assert.equal(response.status, 401);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(response.headers.has("access-control-allow-origin"), false);
    assert.equal(response.headers.has("set-cookie"), false);
    assert.equal((await run("/api/chat")).status, 404);
    assert.equal((await run("/api/upload")).status, 404);
    assert.equal((await run("/api/admin/users", { headers: { origin: "https://other.example" } })).status, 403);
    assert.equal((await run("/api/auth/login", { method: "POST" })).status, 403);
    assert.equal((await run("/api/admin/users", {}, "https://preview.example")).status, 403);
    assert.equal((await run("/api/auth/sms/config", {headers:{authorization:"Bearer test"}}, "https://preview.example")).status, 403);
    assert.equal(remote.mock.callCount(), 1);
});

test("forwards same-origin POST /api/upload for admin asset uploads", async t => {
    const remote = t.mock.method(globalThis, "fetch", async (url, options) => {
        assert.equal(url.href, "https://api.example/api/upload");
        assert.equal(options.method, "POST");
        assert.equal(options.headers.get("authorization"), "Bearer test");
        return Response.json({ code: 200, data: { url: "https://example.test/a.zip" } });
    });
    const response = await run("/api/upload", { method: "POST", headers: { origin: site, authorization: "Bearer test" }, body: "zip" });
    assert.equal(response.status, 200);
    assert.equal((await run("/api/upload", { method: "POST", body: "zip" })).status, 403);
    assert.equal(remote.mock.callCount(), 1);
});

test("login body and 503 remain intact; never follow redirects", async t => {
    const remote = t.mock.method(globalThis, "fetch", async (_, options) => {
        assert.equal(await new Response(options.body).text(), "{}");
        return Response.json({ code: 503 }, { status: 503 });
    });
    const response = await run("/api/auth/login", { method: "POST", headers: { origin: site }, body: "{}" });
    assert.deepEqual(await response.json(), {code:503});
    assert.equal(response.status, 503);
    remote.mock.mockImplementation(async () => Response.redirect("https://other.example"));
    assert.equal((await run("/api/admin/users")).status, 502);
});
