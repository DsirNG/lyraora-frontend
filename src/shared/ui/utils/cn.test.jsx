import { describe, expect, it } from "vitest";
import { cn, twMerge } from "./cn";

describe("shared cn / twMerge custom tokens", () => {
    it("preserves custom font-size tokens when combined with text color classes", () => {
        expect(twMerge("text-caption text-ink-muted")).toBe(
            "text-caption text-ink-muted",
        );
        expect(twMerge("text-micro text-danger")).toBe(
            "text-micro text-danger",
        );
        expect(twMerge("text-body text-ink")).toBe("text-body text-ink");
        expect(cn("text-caption", "text-body")).toBe("text-body");
    });

    it("resolves custom border-radius token conflicts cleanly", () => {
        expect(twMerge("rounded-lg rounded-menu-item")).toBe(
            "rounded-menu-item",
        );
        expect(twMerge("rounded-menu rounded-xl")).toBe("rounded-xl");
    });
});
