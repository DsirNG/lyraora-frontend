import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("brand icons are binary images and both sites declare the SVG favicon", () => {
    const read = name => readFileSync(new URL("../" + name, import.meta.url));
    const { icons } = JSON.parse(read("public/manifest.json"));
    const files = icons.map(icon => icon.src.split("?")[0].slice(1));
    for (const name of [...files, "apple-touch-icon.png", "favicon.png", "og-image.png", "twitter-image.png"]) {
        assert.equal(read("public/" + name).subarray(0, 8).toString("hex"), "89504e470d0a1a0a", name);
    }
    assert.equal(read("public/favicon.ico").readUInt32LE(), 65536);
    for (const file of ["index.html", "vite.admin.config.js"]) {
        assert.match(read(file).toString(), /rel="icon"[^>]+href="\/lyraora-logo\.svg\?v=/);
    }
});
