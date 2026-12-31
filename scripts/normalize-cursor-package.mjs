import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { normalizeCursorPackage } from "../src/features/admin/utils/cursorPackage.js";

const [input, output] = process.argv.slice(2);
if (!input || !output) {
    console.error("Usage: node scripts/normalize-cursor-package.mjs <input.zip> <output.zip>");
    process.exitCode = 1;
} else {
    const result = await normalizeCursorPackage(await readFile(input), { filename: path.basename(input) });
    await mkdir(path.dirname(path.resolve(output)), { recursive: true });
    await writeFile(output, result.bytes);
    console.log(JSON.stringify({ output: path.resolve(output), sha256: result.sha256, byteSize: result.bytes.length, manifest: result.manifest }, null, 2));
}
