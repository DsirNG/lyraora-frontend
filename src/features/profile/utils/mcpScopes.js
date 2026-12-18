/**
 * MCP OAuth scope catalogue shown on the consent page.
 *
 * i18n keys must not contain ":" (the i18next namespace separator), which is why the old
 * `scopeLabels["blog:read"]` lookup silently fell back to the last segment ("read" / "write").
 * Every scope therefore maps to a colon-free key via `scopeKey`.
 */

/** read: only looks at data · write: changes data inside DinQorAI · publish: acts on outside platforms. */
export const ACCESS_LEVELS = ["read", "write", "publish"];

export const MCP_SCOPE_GROUPS = [
    {
        id: "workspace",
        scopes: [
            { id: "workspace:read", access: "read" },
            { id: "workspace:write", access: "write" },
            { id: "mail:notify", access: "publish" },
        ],
    },
    {
        id: "blog",
        scopes: [
            { id: "blog:read", access: "read" },
            { id: "blog:write", access: "write" },
        ],
    },
    {
        id: "wechat_mp",
        scopes: [
            { id: "wechat_mp:status", access: "read" },
            { id: "wechat_mp:publish", access: "publish" },
        ],
    },
    {
        id: "csdn",
        scopes: [
            { id: "csdn:status", access: "read" },
            { id: "csdn:publish", access: "publish" },
        ],
    },
    {
        id: "juejin",
        scopes: [
            { id: "juejin:status", access: "read" },
            { id: "juejin:publish", access: "publish" },
        ],
    },
    {
        id: "dual",
        scopes: [{ id: "publish:dual", access: "publish" }],
    },
];

const SCOPE_INDEX = new Map(
    MCP_SCOPE_GROUPS.flatMap((group) =>
        group.scopes.map((scope) => [scope.id, { ...scope, group: group.id }]),
    ),
);

/** Colon-free i18n key segment, e.g. "wechat_mp:publish" -> "wechat_mp_publish". */
export const scopeKey = (scope) => String(scope).replace(/[:\s]/g, "_");

export const accessOf = (scope) => SCOPE_INDEX.get(scope)?.access ?? "write";

/**
 * Groups the scopes a client requested, in a stable display order.
 * Unknown scopes are kept (never silently dropped from the user's view) in a trailing "other" group.
 */
export function groupRequestedScopes(requested) {
    const wanted = new Set(Array.isArray(requested) ? requested : []);
    const groups = MCP_SCOPE_GROUPS.map((group) => ({
        id: group.id,
        scopes: group.scopes.filter((scope) => wanted.has(scope.id)),
    })).filter((group) => group.scopes.length > 0);
    const unknown = [...wanted].filter((scope) => !SCOPE_INDEX.has(scope));
    if (unknown.length) {
        groups.push({
            id: "other",
            scopes: unknown.map((id) => ({ id, access: "write" })),
        });
    }
    return groups;
}

/** Keeps previously granted scopes when the client asks again, otherwise preselects everything requested. */
export function preselectScopes(requested, previouslyGranted) {
    const requestedScopes = Array.isArray(requested) ? [...requested] : [];
    if (!requestedScopes.length) return [];
    const prior = Array.isArray(previouslyGranted) ? previouslyGranted : [];
    const inherited = prior.length
        ? requestedScopes.filter((scope) => prior.includes(scope))
        : [];
    return inherited.length ? inherited : requestedScopes;
}

/** Counts selected scopes per access level, used for the summary line and the publish warning. */
export function summarizeSelection(selected) {
    const summary = { read: 0, write: 0, publish: 0 };
    for (const scope of selected) summary[accessOf(scope)] += 1;
    return summary;
}
