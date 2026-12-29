// References travel in the existing message / steering text contract. Keep the
// quotation readable on clients that don't render chips. Never include signed URLs,
// asset payloads, or speaker notes unless the user explicitly selected that text.
const prefix = "\n\n> PPT[";
const header = /^([a-f0-9]{32})\] v(\d{1,9}) p([1-9]\d{0,5}) (page|title|text|element)(?: #([1-9]\d{0,2}))?( draft)?$/;
const compact = value => String(value ?? "").replace(/\s+/g, " ").trim();
const limit = (value, size) => value.length > size ? value.slice(0, size - 1) + "…" : value;

function describeElement(element) {
    if (!element) return "";
    if (element.type === "text") return compact(element.text);
    const geometry = [element.x, element.y, element.width, element.height].map(Math.round).join(",");
    return [element.type, element.shape, element.alt, element.fill, "(" + geometry + ")"].filter(Boolean).join(" ");
}

export function presentationReference(data, page, draft, { kind, slide, text, index }) {
    const source = slide || data.deck.slides[page];
    let excerpt;
    if (kind === "title") excerpt = source.title;
    else if (kind === "text") excerpt = text;
    else if (kind === "element") excerpt = describeElement(source.elements?.[index]);
    else {
        const lines = source.layout === "canvas"
            ? source.elements?.map(element => element.text || element.alt)
            : source.bullets;
        excerpt = [...new Set([source.title, ...(lines || [])].map(compact).filter(Boolean))].join(" · ");
    }
    const content = String(excerpt ?? "").replace(/\r\n?/g, "\n").trim();
    if (!content) return null;
    return {
        id: data.id, version: data.version ?? data.currentVersion, page: page + 1,
        deck: limit(compact(data.deck.title), 160), kind, draft,
        element: Number.isInteger(index) ? index + 1 : undefined,
        text: kind === "page" ? limit(content, 1200) : content,
    };
}

export function referenceKey(ref) {
    return [ref.id, ref.page, ref.kind, ref.element || "", ref.kind === "text" ? ref.text : ""].join("/");
}

export function withPresentationReferences(message, references) {
    let body = message.trim();
    for (const ref of references) {
        body += prefix + ref.id + "] v" + ref.version + " p" + ref.page + " " + ref.kind;
        if (ref.element) body += " #" + ref.element;
        if (ref.draft) body += " draft";
        body += "\n> " + ref.deck + "\n> " + ref.text.replaceAll("\n", "\n> ");
    }
    return body;
}

export function readPresentationReferences(message) {
    const references = [];
    let text = message || "";
    if (typeof text !== "string" || !text.includes(prefix)) return { text, references };
    // Only complete trailing blocks are ours. Never strip an arbitrary quoted message.
    while (text) {
        const offset = text.lastIndexOf(prefix);
        if (offset < 1) break;
        const [line, deck, ...lines] = text.slice(offset + prefix.length).split("\n");
        const match = header.exec(line);
        if (!match || !deck?.startsWith("> ") || !lines.length || lines.some(value => !value.startsWith("> "))) break;
        const [, id, version, page, kind, element, draft] = match;
        references.unshift({
            id, version: Number(version), page: Number(page), kind, draft: Boolean(draft),
            element: element ? Number(element) : undefined, deck: deck.slice(2),
            text: lines.map(value => value.slice(2)).join("\n"),
        });
        text = text.slice(0, offset);
    }
    return { text, references };
}
