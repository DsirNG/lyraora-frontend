import { describe, expect, it } from "vitest";
import {
    extractActiveMentionQuery,
    filterMentionPlugins,
    formatMentionMessage,
    insertPluginMention,
    tokenizePluginMentions,
} from "./pluginMention";

describe("pluginMention", () => {
    it("extracts active @query at start or after whitespace and ignores emails", () => {
        expect(extractActiveMentionQuery("@gmail")).toEqual({
            query: "gmail",
            start: 0,
            end: 6,
        });
        expect(extractActiveMentionQuery("请帮我查 @git")).toEqual({
            query: "git",
            start: 5,
            end: 9,
        });
        expect(extractActiveMentionQuery("alice@gmail.com")).toBeNull();
    });

    it("inserts @PluginName in place at the active mention span", () => {
        const match = extractActiveMentionQuery("@GitHub safdsds @gm");
        const next = insertPluginMention(
            "@GitHub safdsds @gm",
            { key: "gmail", name: "Gmail" },
            match,
        );
        expect(next.text).toBe("@GitHub safdsds @Gmail ");
    });

    it("filters plugins by key, name or description", () => {
        const list = [
            { key: "github", name: "GitHub", description: "Code repos" },
            { key: "gmail", name: "Gmail", description: "Read emails" },
        ];
        expect(filterMentionPlugins(list, "gm").map((p) => p.key)).toEqual([
            "gmail",
        ]);
        expect(filterMentionPlugins(list, "").length).toBe(2);
    });

    it("tokenizes multiple inline mentions anywhere in a message", () => {
        const tokens = tokenizePluginMentions(
            "@GitHub safdsds @Gmail 最新邮件是什么?",
        );
        expect(tokens).toEqual([
            {
                type: "mention",
                pluginKey: "github",
                pluginType: "catalog",
                label: "GitHub",
                raw: "@GitHub",
            },
            { type: "text", value: " safdsds " },
            {
                type: "mention",
                pluginKey: "gmail",
                pluginType: "catalog",
                label: "Gmail",
                raw: "@Gmail",
            },
            { type: "text", value: " 最新邮件是什么?" },
        ]);
        expect(
            tokenizePluginMentions("contact alice@gmail.com now"),
        ).toEqual([{ type: "text", value: "contact alice@gmail.com now" }]);
        expect(
            formatMentionMessage({ key: "github", name: "GitHub" }, "hello"),
        ).toBe("@GitHub hello");
    });
});
