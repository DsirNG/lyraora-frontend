import { describe, expect, it } from "vitest";
import { resolveApiBaseUrl } from "./env";

const CONFIGURED = "https://api.xiaodongding.dpdns.org";

describe("resolveApiBaseUrl", () => {
    it("uses the domestic API entry on dinqor.cn and app.dsircity.top", () => {
        expect(resolveApiBaseUrl(CONFIGURED, "dinqor.cn")).toBe(
            "https://api.dinqor.cn",
        );
        expect(resolveApiBaseUrl(CONFIGURED, "WWW.dinqor.cn")).toBe(
            "https://api.dinqor.cn",
        );
        expect(resolveApiBaseUrl(CONFIGURED, "app.dsircity.top")).toBe(
            "https://app.dsircity.top",
        );
        expect(resolveApiBaseUrl(CONFIGURED, "APP.DSIRCITY.TOP")).toBe(
            "https://app.dsircity.top",
        );
    });

    it("keeps the configured API for overseas and local hosts", () => {
        expect(resolveApiBaseUrl(CONFIGURED, "lyraora.com")).toBe(CONFIGURED);
        expect(resolveApiBaseUrl(CONFIGURED, "www.lyraora.com")).toBe(
            CONFIGURED,
        );
        expect(resolveApiBaseUrl(CONFIGURED, "xiaod.dpdns.org")).toBe(
            CONFIGURED,
        );
        expect(resolveApiBaseUrl(CONFIGURED, "localhost")).toBe(CONFIGURED);
        expect(resolveApiBaseUrl(CONFIGURED, undefined)).toBe(CONFIGURED);
    });

    it("does not treat lookalike or sub domains as the domestic entry", () => {
        expect(resolveApiBaseUrl(CONFIGURED, "evildinqor.cn")).toBe(CONFIGURED);
        expect(resolveApiBaseUrl(CONFIGURED, "dinqor.cn.evil.com")).toBe(
            CONFIGURED,
        );
        expect(resolveApiBaseUrl(CONFIGURED, "x.bloghtml.dinqor.cn")).toBe(
            CONFIGURED,
        );
    });
});
