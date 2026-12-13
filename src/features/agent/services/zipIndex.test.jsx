import { it, expect } from "vitest";
import JSZip from "jszip";
import { indexZip } from "./zipIndex";
async function build(files) {
    const zip = new JSZip();
    for (const path of files) zip.file(path, "<script>noop</script>");
    return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}
it("orders folders and page numbers, ignores Mac metadata and treats code as plain text", async () => {
    const archive = await indexZip(
        await build([
            "episode/10.png",
            "episode/2.png",
            "demo.html",
            "__MACOSX/file.png",
        ]),
    );
    expect(archive.files.map((f) => f.path)).toEqual([
        "demo.html",
        "episode/2.png",
        "episode/10.png",
    ]);
    expect((await archive.read("demo.html")).type).toBe("text/plain");
    expect((await archive.read("episode/2.png")).size).toBe(21);
});
it("rejects malformed archives, traversal names and excessive entry counts", async () => {
    await expect(indexZip(new Uint8Array(10))).rejects.toThrow();
    await expect(indexZip(await build(["../outside.png"]))).rejects.toThrow();
    await expect(
        indexZip(
            await build(Array.from({ length: 501 }, (_, i) => i + ".png")),
        ),
    ).rejects.toThrow();
});
