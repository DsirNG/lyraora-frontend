import { File as NativeFile } from "node:buffer";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { generateCursorCover, prepareCursorCover } from "./cursorCover";

const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 1, 2, 3]);
let imageSize;
let images;
let failDecode;
let canvas;
let drawImage;

beforeEach(() => {
    imageSize = { width: 1600, height: 1200 }; images = []; failDecode = false;
    vi.stubGlobal("File", NativeFile);
    vi.stubGlobal("Image", class {
        constructor() { images.push(this); }
        set src(value) {
            this.url = value;
            if (!value) return;
            this.naturalWidth = imageSize.width; this.naturalHeight = imageSize.height;
            queueMicrotask(() => { if (failDecode) this.onerror?.(); else this.onload?.(); });
        }
    });
    const BrowserURL = URL;
    vi.stubGlobal("URL", class extends BrowserURL { static createObjectURL = vi.fn(() => "blob:local-image"); static revokeObjectURL = vi.fn(); });
    drawImage = vi.fn();
    const nativeCreate = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation((tag, ...args) => {
        if (tag !== "canvas") return nativeCreate(tag, ...args);
        canvas = { getContext: () => ({ drawImage }), toBlob: (callback) => callback(new Blob([png], { type: "image/png" })) };
        return canvas;
    });
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("keeps PNG and JPEG original bytes instead of recompressing or downscaling", async () => {
    for (const [bytes, type] of [[png, "image/png"], [new Uint8Array([255, 216, 255, 224, 1, 2, 3]), "image/jpeg"]]) {
        const result = await prepareCursorCover(new File([bytes], "custom-picture.bin"));
        expect(new Uint8Array(await result.arrayBuffer())).toEqual(bytes);
        expect(result.type).toBe(type);
        expect(drawImage).not.toHaveBeenCalled();
        expect(canvas).toBeUndefined();
    }
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2);
});

it("converts WebP to a server-supported PNG at the full source resolution", async () => {
    const file = new File([new TextEncoder().encode("RIFFxxxxWEBPpayload")], "art.webp");
    const result = await prepareCursorCover(file);
    expect(result.name).toBe("art.png"); expect(result.type).toBe("image/png");
    expect(canvas.width).toBe(1600); expect(canvas.height).toBe(1200);
    expect(drawImage).toHaveBeenCalledWith(images[0], 0, 0);
});

it("generates a cover from the native Arrow preview without resizing or discarding transparency", async () => {
    imageSize = { width: 128, height: 128 };
    const result = await generateCursorCover([{ role: "Arrow", previewUrl: "blob:highest-arrow" }]);
    expect(images[0].url).toBe("blob:highest-arrow");
    expect(canvas.width).toBe(128); expect(canvas.height).toBe(128);
    expect(drawImage).toHaveBeenCalledWith(images[0], 0, 0);
    expect(result.type).toBe("image/png");
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
});

it("rejects unsupported or unreadable images and revokes temporary URLs on decode failure", async () => {
    await expect(prepareCursorCover(new File(["<svg/>"], "file.png"))).rejects.toMatchObject({ code: "coverUnsupported" });
    failDecode = true;
    await expect(prepareCursorCover(new File([png], "broken.png"))).rejects.toMatchObject({ code: "coverInvalidImage" });
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:local-image");
    await expect(generateCursorCover([])).rejects.toMatchObject({ code: "coverNoCursor" });
});

it("composes the same four roles as the desktop without enlarging native frames", async () => {
    imageSize = { width: 128, height: 128 };
    const result = await generateCursorCover(["Arrow", "Hand", "Wait", "IBeam", "Help"].map((role) => ({ role, previewUrl: `blob:${role}` })));
    expect(images.map((image) => image.url)).toEqual(["blob:Arrow", "blob:Hand", "blob:Wait", "blob:IBeam"]);
    expect(canvas.width).toBe(436); expect(canvas.height).toBe(288);
    expect(drawImage).toHaveBeenCalledTimes(4);
    for (const [image, x, y, width, height] of drawImage.mock.calls) {
        expect(width).toBeLessThanOrEqual(image.naturalWidth); expect(height).toBeLessThanOrEqual(image.naturalHeight);
        expect(x).toBeGreaterThanOrEqual(0); expect(y).toBeGreaterThanOrEqual(0);
    }
    expect(result.type).toBe("image/png");
});

it("honors cancellation while an image is loading and releases handlers and temporary URLs", async () => {
    vi.stubGlobal("Image", class {
        constructor() { images.push(this); }
        set src(value) { this.url = value; }
    });
    const controller = new AbortController();
    const operation = prepareCursorCover(new File([png], "cover.png"), { signal: controller.signal });
    await vi.waitFor(() => expect(images).toHaveLength(1));
    controller.abort();
    await expect(operation).rejects.toMatchObject({ name: "AbortError" });
    expect(images[0].onload).toBeNull(); expect(images[0].onerror).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:local-image");
});
