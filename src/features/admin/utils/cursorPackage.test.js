import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { test } from "node:test";
import JSZip from "jszip";
import { cursorPackageSha256, inspectCursorPackage, normalizeCursorPackage, readCursorPackage } from "./cursorPackage.js";
import { extractCursorPreviewsFromZip, revokeCursorPreviews } from "./cursorParser.js";

function cur() {
    const frames = [32, 128].map((size) => {
        const bitmap = Buffer.alloc(40 + size * size * 4 + Math.ceil(size / 32) * 4 * size);
        bitmap.writeUInt32LE(40); bitmap.writeInt32LE(size, 4); bitmap.writeInt32LE(size * 2, 8);
        bitmap.writeUInt16LE(1, 12); bitmap.writeUInt16LE(32, 14);
        return { size, bitmap };
    });
    const header = Buffer.alloc(6 + frames.length * 16);
    header.writeUInt16LE(2, 2); header.writeUInt16LE(frames.length, 4);
    let start = header.length;
    frames.forEach(({ size, bitmap }, i) => {
        const offset = 6 + i * 16;
        header[offset] = size; header[offset + 1] = size;
        header.writeUInt16LE(3, offset + 4); header.writeUInt16LE(5, offset + 6);
        header.writeUInt32LE(bitmap.length, offset + 8); header.writeUInt32LE(start, offset + 12); start += bitmap.length;
    });
    return Buffer.concat([header, ...frames.map((frame) => frame.bitmap)]);
}
function chunk(tag, body) {
    const header = Buffer.alloc(8); header.write(tag); header.writeUInt32LE(body.length, 4);
    return Buffer.concat([header, body, Buffer.alloc(body.length % 2)]);
}
function ani() {
    const header = Buffer.alloc(36);
    [36, 2, 3, 0, 0, 32, 1, 6, 3].forEach((value, i) => header.writeUInt32LE(value, i * 4));
    const body = Buffer.concat([Buffer.from("ACON"), chunk("anih", header), chunk("rate", Buffer.from([6, 0, 0, 0, 9, 0, 0, 0, 12, 0, 0, 0])), chunk("seq ", Buffer.from([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0])), chunk("LIST", Buffer.concat([Buffer.from("fram"), chunk("icon", cur()), chunk("icon", cur())]))]);
    return chunk("RIFF", body);
}
const pack = (zip) => zip.generateAsync({ type: "uint8array" });

test("ordinary Chinese folder ZIP detects all 15 roles, prioritizes ANI and preserves complete payloads", async () => {
    const zip = new JSZip();
    const source = ani();
    const names = ["arrow", "help", "working", "busy", "precision", "text", "handwriting", "unavailable", "size_ns", "size_we", "size_nwse", "size_nesw", "move", "alternate", "link"];
    for (const name of names) { zip.file(`草莓奶团猫-专属动作版/${name}.cur`, cur()); zip.file(`草莓奶团猫-专属动作版/${name}.ani`, source); }
    for (const name of ["install.ps1", "restore.ps1", "一键安装.bat", "恢复默认.bat", "安装说明.txt"]) zip.file(`草莓奶团猫-专属动作版/${name}`, "ignored");
    const original = await pack(zip);
    const result = await normalizeCursorPackage(original, { filename: "strawberry-cat-animated (3).zip" });
    assert.equal(result.manifest.title, "草莓奶团猫-专属动作版");
    assert.equal(result.manifest.animated, true);
    assert.equal(Object.keys(result.manifest.cursors).length, 15);
    assert.match(result.manifest.id, /^[a-z0-9_-]{1,64}$/);
    const published = await JSZip.loadAsync(result.bytes);
    assert.equal(Object.keys(published.files).length, 16);
    assert.equal(result.sha256, await cursorPackageSha256(result.bytes));
    for (const path of Object.values(result.manifest.cursors)) {
        assert.match(path, /[.]ani$/);
        assert.deepEqual(await published.file(path).async("uint8array"), new Uint8Array(source));
    }
    const previews = await extractCursorPreviewsFromZip(published, result.manifest);
    try { assert.equal(previews.length, 15); assert.equal(previews[0].width, 128); assert.equal(previews[0].defaultX, 3 / 127); }
    finally { revokeCursorPreviews(previews); }
    assert.deepEqual(await zip.file("草莓奶团猫-专属动作版/arrow.ani").async("uint8array"), new Uint8Array(source));
});

test("root and nested manifests keep metadata and rebase cursor and cover paths", async () => {
    for (const root of ["", "中文主题/"]) {
        const zip = new JSZip(); const original = cur();
        zip.file(`${root}素材/正常选择.cur`, original); zip.file(`${root}封面.png`, new Uint8Array([137, 80, 78, 71]));
        zip.file(`${root}manifest.json`, JSON.stringify({ schemaVersion: 1, id: "cat", title: "Cat", version: "2.1.0", author: "Artist", description: "Details", preview: "封面.png", cursors: { Arrow: "素材/正常选择.cur" } }));
        const { zip: output, manifest } = await readCursorPackage(await pack(zip), { id: "existing-cat" });
        assert.equal(manifest.id, "existing-cat"); assert.equal(manifest.version, "2.1.0"); assert.equal(manifest.author, "Artist");
        assert.equal(manifest.preview, "preview.png"); assert.equal(manifest.animated, false);
        assert.deepEqual(await output.file(manifest.cursors.Arrow).async("uint8array"), new Uint8Array(original));
        assert.ok(output.file(manifest.preview));
    }
});

test("static Chinese roles and a single unnamed cursor are supported without manifests", async () => {
    const zip = new JSZip().file("素材/正常选择.cur", cur()).file("素材/文本选择.cur", cur());
    const { manifest } = await readCursorPackage(await pack(zip));
    assert.deepEqual(Object.keys(manifest.cursors), ["Arrow", "IBeam"]); assert.equal(manifest.animated, false);
    const single = await readCursorPackage(await pack(new JSZip().file("我的猫咪.cur", cur())));
    assert.ok(single.manifest.cursors.Arrow);
});

test("file size and entry counts have no old product quotas", async () => {
    const large = Buffer.concat([cur(), Buffer.alloc(9 * 1024 * 1024)]);
    const zip = new JSZip().file("arrow.cur", large);
    for (let i = 0; i < 70; i += 1) zip.file(`extra${i}.cur`, cur());
    const { zip: output } = await readCursorPackage(await pack(zip));
    assert.equal((await output.file("cursors/Arrow.cur").async("uint8array")).length, large.length);
});

test("actionable errors distinguish ZIP, cursor, manifest, missing-role and mixed-theme failures", async () => {
    await assert.rejects(readCursorPackage(new Uint8Array([1, 2, 3])), { code: "packageZipUnreadable" });
    for (const [files, code] of [
        [{ "notes.txt": "only notes" }, "packageNoCursors"],
        [{ "arrow.cur": new Uint8Array([1, 2]) }, "packageCursorInvalid"],
        [{ "help.cur": cur(), "busy.ani": ani() }, "packageArrowMissing"],
        [{ "a/arrow.cur": cur(), "b/arrow.cur": cur() }, "packageMultipleThemes"],
        [{ "arrow.cur": cur(), "manifest.json": "{broken" }, "packageManifestInvalid"],
        [{ "arrow.cur": cur(), "manifest.json": JSON.stringify({ schemaVersion: 1, cursors: { Arrow: "missing.cur" } }) }, "packageFileMissing"],
        [{ "arrow.cur": cur(), "ARROW.CUR": cur() }, "packageDuplicateFile"],
        [{ "../arrow.cur": cur() }, "packageUnsafePath"],
        [{ "C:/arrow.cur": cur() }, "packageUnsafePath"],
    ]) {
        const zip = new JSZip(); for (const [name, bytes] of Object.entries(files)) zip.file(name, bytes);
        await assert.rejects(readCursorPackage(await pack(zip)), { code });
    }
});

test("out-of-bounds hotspots, corrupt secondary resolutions and corrupt ANI frames are rejected", async () => {
    const invalidHotspot = cur(); invalidHotspot.writeUInt16LE(99, 10);
    const invalidResolution = cur(); invalidResolution.writeUInt32LE(0xffffffff, 6 + 16 + 12);
    const invalidAnimation = ani(); invalidAnimation.writeUInt32LE(0, 4);
    for (const [name, bytes] of [["arrow.cur", invalidHotspot], ["arrow.cur", invalidResolution], ["arrow.ani", invalidAnimation]]) {
        await assert.rejects(readCursorPackage(await pack(new JSZip().file(name, bytes))), { code: "packageCursorInvalid" });
    }
});

async function themesIn(bytes) {
    try { await readCursorPackage(bytes); assert.fail("Expected theme selection"); }
    catch (error) { assert.equal(error.code, "packageMultipleThemes"); return error.themes; }
}

test("collections select an isolated theme, cover and identity without changing cursor bytes", async () => {
    const zip = new JSZip();
    const original = { cat: cur(), dog: ani() };
    for (const [name, payload] of Object.entries(original)) {
        const ext = name === "cat" ? "cur" : "ani";
        zip.file(`合集/${name}/arrow.${ext}`, payload);
        zip.file(`合集/${name}/roles/help.${ext}`, payload);
        zip.file(`合集/${name}/cover.png`, name);
        zip.file(`合集/${name}/install.ps1`, "never execute");
    }
    const bytes = await pack(zip); const themes = await themesIn(bytes);
    assert.equal(themes.length, 2);
    const ids = new Set();
    for (const theme of themes) {
        const name = theme.title.split("/").pop();
        const result = await normalizeCursorPackage(bytes, { themeId: theme.id });
        ids.add(result.manifest.id);
        assert.equal(result.manifest.title, theme.title);
        assert.equal(result.manifest.animated, name === "dog");
        assert.deepEqual(Object.keys(result.manifest.cursors), ["Arrow", "Help"]);
        assert.equal(await result.zip.file(result.manifest.preview).async("string"), name);
        for (const path of Object.values(result.manifest.cursors)) assert.deepEqual(await result.zip.file(path).async("uint8array"), new Uint8Array(original[name]));
        assert.equal(Object.keys(result.zip.files).length, 4);
        assert.equal(result.sha256, await cursorPackageSha256(result.bytes));
    }
    assert.equal(ids.size, 2);
});

test("multiple manifests are selected independently with their own relative paths and metadata", async () => {
    const zip = new JSZip();
    for (const name of ["猫咪", "小狗"]) {
        zip.file(`${name}/arrow.cur`, cur());
        zip.file(`${name}/manifest.json`, JSON.stringify({ schemaVersion: 1, id: name === "猫咪" ? "cat" : "dog", title: name, version: "1.0.0", cursors: { Arrow: "arrow.cur" } }));
    }
    const bytes = await pack(zip); const themes = await themesIn(bytes);
    assert.equal(themes.length, 2);
    for (const theme of themes) {
        const { manifest } = await readCursorPackage(bytes, { themeId: theme.id });
        assert.equal(manifest.title, theme.title);
    }
});

test("ambiguous role variants require explicit choices and cannot reference other themes or omit Arrow", async () => {
    const zip = new JSZip().file("cat/arrow-red.cur", cur()).file("cat/arrow-blue.cur", cur())
        .file("cat/help-red.cur", cur()).file("cat/help-blue.cur", cur()).file("dog/arrow.cur", cur());
    const bytes = await pack(zip); const themes = await themesIn(bytes);
    const theme = themes.find((item) => item.title === "cat");
    assert.equal(theme.roles.Arrow.length, 2);
    const options = { themeId: theme.id, cursorFiles: { Arrow: "cat/arrow-blue.cur", Help: null } };
    const { manifest } = await readCursorPackage(bytes, options);
    assert.deepEqual(Object.keys(manifest.cursors), ["Arrow"]);
    const other = await readCursorPackage(bytes, { ...options, cursorFiles: { Arrow: "cat/arrow-red.cur", Help: null } });
    assert.notEqual(other.manifest.id, manifest.id);
    await assert.rejects(readCursorPackage(bytes, { ...options, cursorFiles: { Arrow: "dog/arrow.cur" } }), { code: "packageManifestInvalid" });
    await assert.rejects(readCursorPackage(bytes, { ...options, cursorFiles: { Arrow: null } }), { code: "packageManifestInvalid" });
    await assert.rejects(readCursorPackage(bytes, { ...options, cursorFiles: { ...options.cursorFiles, Unknown: "cat/arrow-red.cur" } }), { code: "packageManifestInvalid" });
});

test("one inspected archive imports all manifests with stable independent identities even if their source IDs match", async () => {
    const zip = new JSZip();
    for (const name of ["cat", "dog"]) {
        zip.file(`${name}/arrow.cur`, cur());
        zip.file(`${name}/manifest.json`, JSON.stringify({ schemaVersion: 1, id: "shared-source-id", title: name, version: "1.0.0", cursors: { Arrow: "arrow.cur" } }));
    }
    const bytes = await pack(zip); const archive = await inspectCursorPackage(bytes);
    const ids = new Set();
    for (const theme of archive.themes) {
        const result = await normalizeCursorPackage(bytes, { archive, themeId: theme.id, collection: true });
        const again = await normalizeCursorPackage(bytes, { archive, themeId: theme.id, collection: true });
        ids.add(result.manifest.id);
        assert.notEqual(result.manifest.id, "shared-source-id"); assert.equal(result.sha256, again.sha256);
        assert.deepEqual(await result.zip.file(result.manifest.cursors.Arrow).async("uint8array"), new Uint8Array(cur()));
    }
    assert.equal(ids.size, 2);
});
