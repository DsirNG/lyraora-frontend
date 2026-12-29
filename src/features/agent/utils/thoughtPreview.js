// A heading without a body is optional. Keep the language of the public
// update when a provider writes its short labels in the other UI language.
export function matchesNarration(title, update) {
    if (!title || !update) return true;
    const han = /\p{Script=Han}/u;
    const latin = /[A-Za-z]{3,}/;
    if (han.test(update)) return han.test(title) || !latin.test(title);
    return !latin.test(update) || !han.test(title);
}

function repeatsUpdate(text, update) {
    const normalize = (value) => value.normalize("NFKC").replace(/[\s\p{P}]/gu, "").toLowerCase();
    const heading = normalize(text);
    if (heading.length < 8) return false;
    // Keep changed figures and negations even if most words are the same.
    const facts = (value) => (value.match(/\d+(?:\.\d+)?|未|无|没|不|否|\b(?:not|no|never)\b/gi) ?? []).join("|");
    const opening = update.split(/[，,。！？!?]/, 1)[0];
    if (facts(text) !== facts(opening)) return false;
    const intro = normalize(opening);
    if (heading.length < intro.length * 0.55) return false;
    let cursor = 0;
    for (const ch of heading) {
        cursor = intro.indexOf(ch, cursor);
        if (cursor === -1) return false;
        cursor += ch.length;
    }
    return true;
}

export function visibleThought(content, update) {
    if (!update || !hasOnlyThoughtHeadings(content)) return content;
    return content.split(/\r?\n/)
        .filter((line) => line.trim() && matchesNarration(line, update) && !repeatsUpdate(line, update))
        .join("\n");
}

const stripInlineMarkdown = (line) =>
    String(line || "")
        .replace(/^#{1,6}\s+/, "")
        .replace(/^>\s+/, "")
        .replace(/^[-*+]\s+/, "")
        .replace(/^\d+\.\s+/, "")
        .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/(\*\*|__)(.*?)\1/g, "$2")
        .replace(/(\*|_)(.*?)\1/g, "$2")
        .replace(/`([^`]+)`/g, "$1")
        .replace(/\s+/g, " ")
        .trim();

export const hasOnlyThoughtHeadings = (content) => {
    if (typeof content !== "string") return false;
    const lines = content.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    return lines.length > 0 && lines.every((line) =>
        /^(?:#{1,6}\s+\S.*|\*\*[^*]+\*\*|__[^_]+__)$/.test(line),
    );
};

/** 从推理正文中提取单行可读摘要，移除常见 Markdown 标记以便在折叠标题栏展示。 */
export const extractThoughtPreview = (content) => {
    if (typeof content !== "string") return "";
    const lines = content.split(/\r?\n/);
    for (const rawLine of lines) {
        const cleaned = stripInlineMarkdown(rawLine);
        if (!cleaned) continue;
        return cleaned.length > 72 ? `${cleaned.slice(0, 72)}…` : cleaned;
    }
    return "";
};
