import assert from "node:assert/strict";
import test from "node:test";
import { accountIdFor, clientTarget } from "./pages-target.mjs";

const account = { name: "lyraora-web", id: "client" };
const old = { name: "dinqor-web", id: "backend" };
test("client release targets the exact production account and project", () => {
    assert.deepEqual(clientTarget({}), {
        accountName: "lyraora-web",
        projectName: "lyraora-web",
        branch: "main",
    });
    assert.equal(accountIdFor([old, account], {}), "client");
});
test("never fall back to a different or ambiguous account", () => {
    for (const accounts of [[], [old], [account, account]]) {
        assert.throws(() => accountIdFor(accounts, {}), /exactly one/);
    }
    for (const key of ["CLOUDFLARE_ACCOUNT_ID", "CF_ACCOUNT_ID"]) {
        assert.throws(
            () => accountIdFor([account], { [key]: old.id }),
            /Conflicting/,
        );
    }
});
test("reject old release settings", () => {
    for (const env of [
        { CF_PAGES_ACCOUNT_NAME: old.name },
        { CF_PAGES_PROJECT: "xiaod" },
        { CF_PAGES_BRANCH: "refactor/frontend-architecture" },
    ]) {
        assert.throws(() => clientTarget(env), /Conflicting/);
    }
});
