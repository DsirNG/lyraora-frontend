import { objectPayload } from "../components/resultCardModel";

const STORAGE_PREFIX = "dinqor.agent.turnBookmarks.";
const MAX_BOOKMARKS = 200;
const MAX_TITLE_CHARS = 80;
const MAX_SNIPPET_CHARS = 180;

function extractUserTitle(content, t) {
    const value = objectPayload(content);
    const raw =
        value.type === "submit_quiz" && Array.isArray(value.answers)
            ? t("agentCards.submitted")
            : String(content || "");
    const collapsed = raw.replace(/\s+/g, " ").trim();
    if (!collapsed) return "";
    return collapsed.length > MAX_TITLE_CHARS
        ? `${collapsed.slice(0, MAX_TITLE_CHARS).trimEnd()}…`
        : collapsed;
}

/** Strips block-level Markdown syntax into a clean preview string while keeping inline bold markers. */
export function stripMarkdownSnippet(raw) {
    const text = String(raw || "")
        .replace(/```[\s\S]*?```/g, " ")
        .replace(/`([^`]*)`/g, "$1")
        .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
        .replace(/^\s{0,3}(?:#{1,6}|>|\*|-|\d+\.)\s+/gm, "")
        .replace(/~~([^~]+)~~/g, "$1")
        .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1$2")
        .replace(/\s+/g, " ")
        .trim();
    if (!text) return "";
    if (text.length <= MAX_SNIPPET_CHARS) return text;
    const clipped = text.slice(0, MAX_SNIPPET_CHARS).trimEnd();
    // Avoid leaving an unclosed "**" pair at the end of a clipped preview.
    const markerCount = (clipped.match(/\*\*/g) || []).length;
    const balanced =
        markerCount % 2 === 1 ? clipped.replace(/\*\*[^*]*$/, "").trimEnd() : clipped;
    return `${balanced || clipped.replace(/\*\*/g, "")}…`;
}

/** Splits inline **bold** segments into safe React-renderable tokens without HTML injection. */
export function parseBoldSegments(text) {
    const source = String(text || "");
    if (!source) return [];
    const parts = [];
    const pattern = /\*\*([^*]+)\*\*/g;
    let cursor = 0;
    let match;
    while ((match = pattern.exec(source)) !== null) {
        if (match.index > cursor) {
            parts.push({ text: source.slice(cursor, match.index), bold: false });
        }
        parts.push({ text: match[1], bold: true });
        cursor = match.index + match[0].length;
    }
    if (cursor < source.length) {
        parts.push({ text: source.slice(cursor), bold: false });
    }
    return parts;
}

/**
 * Groups persisted timeline entries and live steps into navigable user+assistant turns.
 * Anchor IDs match the `data-turn-anchor` attributes rendered in AgentConversationTimeline.
 */
export function buildConversationTurns(timeline = [], steps = [], t = (k) => k) {
    const turns = [];
    const pushUserTurn = (id, content, createdAt, isLive = false) => {
        const title = extractUserTitle(content, t);
        if (!title) return;
        turns.push({
            id: String(id),
            title,
            snippet: "",
            createdAt: createdAt || null,
            isLive,
        });
    };
    const updateSnippet = (raw) => {
        if (!turns.length) return;
        const snippet = stripMarkdownSnippet(raw);
        if (snippet) turns[turns.length - 1].snippet = snippet;
    };

    for (const message of Array.isArray(timeline) ? timeline : []) {
        if (!message) continue;
        if (message.role === "user" && !message.steeringId) {
            pushUserTurn(message.id, message.content, message.createdAt, false);
            continue;
        }
        if (message.kind === "answer" || message.kind === "message") {
            updateSnippet(message.content);
        }
    }

    const liveSteps = Array.isArray(steps) ? steps : [];
    for (let index = 0; index < liveSteps.length; index += 1) {
        const step = liveSteps[index];
        if (!step) continue;
        if (step.type === "user" && !step.steeringKey) {
            pushUserTurn(`live-${index}`, step.content, step.createdAt, true);
            continue;
        }
        if (step.type === "answer" || step.type === "message") {
            updateSnippet(step.content);
        }
    }

    return turns;
}

function storageKey(conversationId) {
    return `${STORAGE_PREFIX}${String(conversationId || "default")}`;
}

export function readTurnBookmarks(conversationId) {
    if (!conversationId || typeof window === "undefined") return new Set();
    try {
        const raw = window.localStorage.getItem(storageKey(conversationId));
        if (!raw) return new Set();
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return new Set();
        return new Set(parsed.filter((item) => typeof item === "string" && item.length > 0));
    } catch {
        return new Set();
    }
}

export function saveTurnBookmarks(conversationId, ids) {
    if (!conversationId || typeof window === "undefined") return;
    try {
        const list = [...ids].slice(-MAX_BOOKMARKS);
        if (!list.length) {
            window.localStorage.removeItem(storageKey(conversationId));
        } else {
            window.localStorage.setItem(storageKey(conversationId), JSON.stringify(list));
        }
    } catch {
        /* ignore quota/privacy errors */
    }
}
