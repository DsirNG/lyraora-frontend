import { test } from "node:test";
import assert from "node:assert/strict";
import { presentationReference, readPresentationReferences, referenceKey, withPresentationReferences } from "./presentationReferences.js";
import { runtimeMentions } from "./runtimeMentions.js";

const data = {
    id: "a".repeat(32), version: 3, currentVersion: 3,
    files: { pptx: { url: "https://files.test/private?signature=secret" } },
    deck: { title: "A\n short talk", slides: [{
        title: "Opening", bullets: ["Opening", "An idea", "Another idea"], notes: "Private speaker notes",
        layout: "bullets", sources: [{ url: "https://source.test" }],
    }] },
};
const quote = (options = {}, draft = false) => presentationReference(data, 0, draft, { kind: "page", ...options });

test("page quotes carry readable visible text, location and version without notes or signed links", () => {
    const ref = quote();
    assert.equal(ref.text, "Opening · An idea · Another idea");
    assert.equal(ref.page, 1);
    assert.equal(ref.version, 3);
    assert.equal(ref.deck, "A short talk");
    const serialized = withPresentationReferences("Please revise", [ref]);
    assert.doesNotMatch(serialized, /Private|signature|https:/);
    assert.deepEqual(readPresentationReferences(serialized), { text: "Please revise", references: [ref] });
});

test("multiple references retain their order, multiline selections, element and draft flags", () => {
    const refs = [quote({ kind: "text", text: "One\r\ntwo", index: 2 }, true), quote({ kind: "title" })];
    const serialized = withPresentationReferences("  A question\nwith context  ", refs);
    assert.deepEqual(readPresentationReferences(serialized), { text: "A question\nwith context", references: refs });
});

test("explicit text selections may include notes while whole-page quotes omit them", () => {
    assert.equal(quote({ kind: "text", text: data.deck.slides[0].notes }).text, "Private speaker notes");
    assert.doesNotMatch(quote().text, /Private/);
    assert.equal(quote({ kind: "text", text: " \n " }), null);
});

test("canvas page quotes omit asset payloads and use current draft text", () => {
    const slide = { title: "Canvas", layout: "canvas", elements: [
        { type: "text", text: "Revised title" },
        { type: "image", alt: "A landscape", url: "data:image/png;base64,secret" },
    ] };
    const ref = quote({ slide }, true);
    assert.equal(ref.text, "Canvas · Revised title · A landscape");
    assert.equal(ref.draft, true);
    assert.doesNotMatch(withPresentationReferences("Revise", [ref]), /base64/);
    assert.equal(quote({ slide, kind: "element", index: 0 }).text, "Revised title");
});

test("long page quotes are bounded and empty titles do not create blank references", () => {
    assert.equal(quote({ slide: { title: "x".repeat(1800), bullets: [] } }).text.length, 1200);
    assert.equal(quote({ kind: "title", slide: { title: " " } }), null);
});

test("malformed or non-trailing blocks remain ordinary user text", () => {
    const serialized = withPresentationReferences("User question", [quote()]);
    for (const text of [serialized + "\nUnquoted follow-up", serialized.replace(" v3 p1", " vNaN p1"), "A normal\n> quotation"]) {
        assert.deepEqual(readPresentationReferences(text), { text, references: [] });
    }
});

test("quoted tool mentions do not affect routing while user-authored mentions still work", () => {
    const serialized = withPresentationReferences("@image_edit Please explain", [quote({ kind: "text", text: "@create_storybook @pack_modeling" })]);
    assert.deepEqual(runtimeMentions(serialized), { requestedTools: ["image_edit"] });
});

test("locations deduplicate replacements but separate independent selected passages", () => {
    const ref = quote();
    assert.equal(referenceKey(ref), referenceKey({ ...ref, version: 4, text: "New text" }));
    assert.notEqual(referenceKey(quote({ kind: "text", text: "One" })), referenceKey(quote({ kind: "text", text: "Two" })));
    assert.notEqual(referenceKey(ref), referenceKey({ ...ref, page: 2 }));
});
