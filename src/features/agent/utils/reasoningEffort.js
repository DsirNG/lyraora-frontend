const legacyKey = "agent.reasoningEffort";
const session = new Map();
let catalog = new Map();
let primary;
const listeners = new Set();

export function subscribeEffort(listener) {
    listeners.add(listener);
    window.addEventListener("storage", listener);
    return () => {
        listeners.delete(listener);
        window.removeEventListener("storage", listener);
    };
}

// Keep the same catalog for the composer and new, edited and branched messages.
export function setEffortCatalog(models) {
    const list = Array.isArray(models) ? models : [];
    catalog = new Map(list.map(item => [item.model, item]));
    primary = list.find(item => item.isDefault) ?? list[0];
}

export function effortLevels(item) {
    const levels = Array.isArray(item?.reasoningEfforts) ? item.reasoningEfforts : [];
    return item?.supportsUltra && levels.includes("max") ? [...levels, "ultra"] : levels;
}

export function defaultEffort(levels) {
    return levels.includes("medium") ? "medium" : levels[0];
}

function preferenceKey(model) {
    return model ? legacyKey + "." + model : legacyKey;
}

export function readEffort(model, item = model ? catalog.get(model) : primary) {
    const selected = item?.model || model;
    const key = preferenceKey(selected);
    let value;
    try {
        value = window.localStorage.getItem(key) ?? window.localStorage.getItem(legacyKey);
    } catch { /* Session preference only. */ }
    value = session.get(key) ?? value;
    // Legacy calls without a selected model predate the model catalog.
    if (!selected && !item) return ["none", "minimal", "low", "medium", "high", "xhigh", "max"].includes(value)
        ? value : "medium";
    const levels = effortLevels(item);
    return levels.includes(value) ? value : defaultEffort(levels);
}

export function saveEffort(item, value) {
    if (!effortLevels(item).includes(value)) return;
    const key = preferenceKey(item.model);
    try {
        window.localStorage.setItem(key, value);
        session.delete(key);
    } catch { session.set(key, value); }
    listeners.forEach(listener => listener());
}
