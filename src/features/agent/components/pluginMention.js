const MENTION_ENTRIES = [
    {
        pluginKey: "dinqor",
        label: "Lyraora",
        aliases: ["dinqor 创作与发布", "dinqor create & publish", "dinqor"],
    },
    { pluginKey: "github", label: "GitHub", aliases: ["github"] },
    { pluginKey: "gmail", label: "Gmail", aliases: ["gmail"] },
    { pluginKey: "notion", label: "Notion", aliases: ["notion"] },
    { pluginKey: "linear", label: "Linear", aliases: ["linear"] },
    {
        pluginKey: "google_drive",
        label: "Google Drive",
        aliases: ["google drive", "google_drive"],
    },
    {
        pluginKey: "google_calendar",
        label: "Google Calendar",
        aliases: ["google calendar", "google 日历", "google_calendar"],
    },
];

const BUILTIN_ALIASES = MENTION_ENTRIES.flatMap((entry) =>
    entry.aliases.map((alias) => ({
        alias,
        pluginKey: entry.pluginKey,
        label: entry.label,
    })),
);

/**
 * Extracts an active `@query` mention token ending at `caret` (or end of input).
 * Only activates at the beginning of input or immediately after whitespace.
 */
export const extractActiveMentionQuery = (text, caret = text?.length ?? 0) => {
    if (typeof text !== "string") return null;
    const before = text.slice(0, Math.max(0, Math.min(caret, text.length)));
    const match = before.match(/(?:^|\s)@([^\s@]*)$/);
    if (!match) return null;
    const atOffset = before.lastIndexOf("@");
    return {
        query: match[1] || "",
        start: atOffset,
        end: before.length,
    };
};

/** Filters candidate plugins by `@query` against key, name, or description, ranking name/segment hits first. */
export const filterMentionPlugins = (plugins, query) => {
    const normalized = String(query || "").trim().toLowerCase();
    if (!normalized) return plugins;
    const score = (plugin) => {
        const key = String(plugin.key || "").toLowerCase();
        const name = String(plugin.name || "").toLowerCase();
        if (key === normalized || name === normalized) return 0;
        if (key.startsWith(normalized) || name.startsWith(normalized)) return 1;
        const segments = `${key}_${name}`.split(/[^a-z0-9\u4e00-\u9fa5]+/).filter(Boolean);
        if (segments.some((seg) => seg.startsWith(normalized))) return 2;
        if (key.includes(normalized) || name.includes(normalized)) return 3;
        const desc = String(plugin.description || "").toLowerCase();
        if (desc.includes(normalized)) return 4;
        return -1;
    };
    return plugins
        .map((plugin, index) => ({ plugin, rank: score(plugin), index }))
        .filter((entry) => entry.rank >= 0)
        .sort((a, b) => a.rank - b.rank || a.index - b.index)
        .map((entry) => entry.plugin);
};

/**
 * Inserts `@PluginName ` at the active `@query` span (or at `caret` when chosen
 * from the `+` menu) and returns the next text + caret offset.
 */
export const insertPluginMention = (text, plugin, activeMention, caret) => {
    const source = typeof text === "string" ? text : "";
    const label = plugin?.name || plugin?.key || "";
    if (!label) return { text: source, caret: caret ?? source.length };
    const token = `@${label} `;
    if (activeMention) {
        const left = source.slice(0, activeMention.start);
        const right = source.slice(activeMention.end).replace(/^ /, "");
        const nextText = `${left}${token}${right}`;
        return { text: nextText, caret: left.length + token.length };
    }
    const pos = Math.max(0, Math.min(caret ?? source.length, source.length));
    const left = source.slice(0, pos);
    const right = source.slice(pos);
    const needLeadingSpace = left.length > 0 && !/\s$/.test(left);
    const inserted = `${needLeadingSpace ? " " : ""}${token}`;
    return {
        text: `${left}${inserted}${right}`,
        caret: left.length + inserted.length,
    };
};

/** Returns the canonical display label for a known plugin key, or the key itself. */
export const canonicalPluginLabel = (pluginKey) => {
    const normalized = String(pluginKey || "").trim().toLowerCase();
    const found = MENTION_ENTRIES.find(
        (entry) => entry.pluginKey === normalized,
    );
    return found ? found.label : pluginKey;
};

/** Formats a draft prompt with a leading `@PluginName ` when trying a plugin. */
export const formatMentionMessage = (plugin, text) => {
    const body = String(text || "").trim();
    if (!plugin) return body;
    const label = plugin.name || plugin.key;
    if (!label) return body;
    return body ? `@${label} ${body}` : `@${label} `;
};

const buildAliasList = (extraPlugins = []) => {
    const list = [...BUILTIN_ALIASES];
    for (const plugin of extraPlugins) {
        if (!plugin) continue;
        const pluginKey = plugin.pluginKey || plugin.key || "";
        const name = String(plugin.name || "").trim();
        const key = String(plugin.key || "").trim();
        if (name) {
            list.push({
                alias: name.toLowerCase(),
                pluginKey,
                label: name,
                type: plugin.type,
            });
        }
        if (key && key.toLowerCase() !== name.toLowerCase()) {
            list.push({
                alias: key.toLowerCase(),
                pluginKey,
                label: name || key,
                type: plugin.type,
            });
        }
    }
    return list.sort((a, b) => b.alias.length - a.alias.length);
};

/**
 * Splits `content` into plain text and inline `@Plugin` mention tokens.
 * Recognizes mentions anywhere in the text as long as `@` is at index 0 or
 * immediately preceded by whitespace.
 */
export const tokenizePluginMentions = (content, extraPlugins = []) => {
    if (typeof content !== "string" || !content) return [];
    const aliases = buildAliasList(extraPlugins);
    const tokens = [];
    const seenKeys = new Set();
    let cursor = 0;
    let index = 0;
    const lower = content.toLowerCase();

    while (index < content.length) {
        const atIdx = content.indexOf("@", index);
        if (atIdx === -1) break;
        const validBoundary = atIdx === 0 || /\s/.test(content[atIdx - 1]);
        if (!validBoundary) {
            index = atIdx + 1;
            continue;
        }
        const afterAt = lower.slice(atIdx + 1);
        let matched = null;
        for (const candidate of aliases) {
            if (!afterAt.startsWith(candidate.alias)) continue;
            const endPos = atIdx + 1 + candidate.alias.length;
            const nextChar = content[endPos];
            if (nextChar && !/[\s,，.。!！?？;；:：)\]）】]/.test(nextChar)) {
                continue;
            }
            const normalizedKey = String(candidate.pluginKey || candidate.alias).toLowerCase();
            if (seenKeys.has(normalizedKey)) {
                break;
            }
            matched = {
                pluginKey: candidate.pluginKey,
                normalizedKey,
                type: candidate.type || "catalog",
                label: content.slice(atIdx + 1, endPos),
                endPos,
            };
            break;
        }
        if (!matched) {
            index = atIdx + 1;
            continue;
        }
        seenKeys.add(matched.normalizedKey);
        if (atIdx > cursor) {
            tokens.push({ type: "text", value: content.slice(cursor, atIdx) });
        }
        tokens.push({
            type: "mention",
            pluginKey: matched.pluginKey,
            pluginType: matched.type,
            label: matched.label,
            raw: content.slice(atIdx, matched.endPos),
        });
        cursor = matched.endPos;
        index = matched.endPos;
    }

    if (cursor < content.length) {
        tokens.push({ type: "text", value: content.slice(cursor) });
    }
    return tokens;
};

export const hasPluginMention = (content, extraPlugins = []) =>
    tokenizePluginMentions(content, extraPlugins).some(
        (token) => token.type === "mention",
    );
