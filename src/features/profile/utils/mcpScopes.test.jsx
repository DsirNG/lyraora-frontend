import { describe, expect, it } from "vitest";
import {
    accessOf,
    groupRequestedScopes,
    preselectScopes,
    scopeKey,
    summarizeSelection,
} from "./mcpScopes";

const ALL = [
    "workspace:read", "workspace:write", "mail:notify", "blog:read", "blog:write",
    "csdn:status", "csdn:publish", "juejin:status", "juejin:publish",
    "wechat_mp:status", "wechat_mp:publish", "publish:dual",
];

describe("mcpScopes", () => {
    it("never produces i18n keys containing the namespace separator", () => {
        for (const scope of ALL) expect(scopeKey(scope)).not.toContain(":");
        expect(scopeKey("wechat_mp:publish")).toBe("wechat_mp_publish");
    });

    it("classifies every supported scope", () => {
        expect(accessOf("blog:read")).toBe("read");
        expect(accessOf("csdn:status")).toBe("read");
        expect(accessOf("blog:write")).toBe("write");
        expect(accessOf("wechat_mp:publish")).toBe("publish");
        expect(accessOf("publish:dual")).toBe("publish");
    });

    it("groups requested scopes in a stable order and keeps unknown ones visible", () => {
        const groups = groupRequestedScopes(["csdn:publish", "blog:read", "mystery:scope"]);
        expect(groups.map((group) => group.id)).toEqual(["blog", "csdn", "other"]);
        expect(groups[2].scopes[0]).toEqual({ id: "mystery:scope", access: "write" });
        expect(groupRequestedScopes(undefined)).toEqual([]);
    });

    it("preselects prior grants, otherwise everything requested", () => {
        expect(preselectScopes(ALL, [])).toEqual(ALL);
        expect(preselectScopes(["blog:read", "blog:write"], ["blog:read", "csdn:publish"])).toEqual(["blog:read"]);
        expect(preselectScopes([], ["blog:read"])).toEqual([]);
    });

    it("summarizes the selection per access level", () => {
        expect(summarizeSelection(ALL)).toEqual({ read: 5, write: 2, publish: 5 });
        expect(summarizeSelection([])).toEqual({ read: 0, write: 0, publish: 0 });
    });
});
