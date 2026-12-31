import { afterEach, expect, it, vi } from "vitest";
import { get } from "@api";
import { cursorThemeService } from "./cursorThemeService";

vi.mock("@api", () => ({ get: vi.fn(), post: vi.fn(), put: vi.fn() }));
afterEach(() => vi.clearAllMocks());

it("downloads public package bytes through shared transport without platform credentials or auth recovery", async () => {
    const bytes = new Uint8Array([80, 75]).buffer;
    const signal = new AbortController().signal;
    vi.mocked(get).mockResolvedValue(bytes);
    expect(await cursorThemeService.downloadPackage("https://assets.example.test/cat.zip", { signal })).toBe(bytes);
    expect(get).toHaveBeenCalledWith("https://assets.example.test/cat.zip", undefined, expect.objectContaining({
        signal, responseType: "arraybuffer", baseURL: "", withToken: false, withCredentials: false, _skipAuthRecovery: true, _silent: true,
    }));
});

it("downloads saved theme packages through authenticated admin endpoint when themeId is provided", async () => {
    const bytes = new Uint8Array([80, 75]).buffer;
    const signal = new AbortController().signal;
    vi.mocked(get).mockResolvedValue(bytes);
    expect(await cursorThemeService.downloadPackage("https://assets.example.test/cat.zip", { signal, themeId: "cat" })).toBe(bytes);
    expect(get).toHaveBeenCalledWith("/api/admin/cursor-themes/cat/download", undefined, expect.objectContaining({
        signal, responseType: "arraybuffer", _silent: true, _sensitive: true,
    }));
});

it("forwards download cancellation for the page to handle silently", async () => {
    const cancelled = new Error("Request cancelled");
    vi.mocked(get).mockRejectedValue(cancelled);
    await expect(cursorThemeService.downloadPackage("https://assets.example.test/cat.zip")).rejects.toBe(cancelled);
});
