import { useCallback, useMemo, useReducer } from "react";
import { sameImage } from "../components/conversationImages";

const initial = { items: [], history: [], serial: 0, collapsed: false };

// Keep the tab strip stable. Only the return order changes when a tab gets focus.
function select(state, key) {
    if (!state.items.some(item => item.key === key)) return state;
    if (state.history.at(-1) === key && !state.collapsed) return state;
    return { ...state, collapsed: false, history: [...state.history.filter(id => id !== key), key] };
}

function remove(state, key) {
    if (!state.items.some(item => item.key === key)) return state;
    const history = state.history.filter(id => id !== key);
    return {
        ...state, history, collapsed: state.collapsed && history.length > 0,
        items: state.items.filter(item => item.key !== key),
    };
}

function update(state, key, fields) {
    const current = state.items.find(item => item.key === key);
    if (!current || Object.keys(fields).every(field => fields[field] === current[field])) return state;
    return { ...state, items: state.items.map(item => item === current ? { ...item, ...fields } : item) };
}

function matches(item, kind, value) {
    if (item.kind !== kind) return false;
    if (kind === "image") {
        if (item.value.galleryKey || value.galleryKey) return item.value.galleryKey === value.galleryKey;
        return sameImage(item.value, value);
    }
    if (kind === "subagent") return true; // The inspector has its own agent tabs.
    if (value.id != null) return String(item.value.id) === String(value.id);
    return value === item.value || Boolean(value.url && value.url === item.value.url);
}

function preview(state, kind, value) {
    const current = state.history.at(-1);
    if (!value) return state.items.find(item => item.key === current)?.kind === kind ? remove(state, current) : state;
    const match = state.items.find(item => matches(item, kind, value));
    if (match) return select(update(state, match.key, { value }), match.key);
    const next = remove(state, state.items.find(item => !item.pinned)?.key);
    const serial = next.serial + 1;
    const item = { key: "preview-" + serial, kind, value, pinned: false };
    return select({ ...next, serial, items: [...next.items, item] }, item.key);
}

function documentTab(state, kind, id, background = false) {
    const key = kind === "presentation" ? kind + "-" + id : kind;
    if (!id) return remove(state, key);
    const current = state.items.find(item => item.key === key);
    if (current?.id === id) {
        if (!background) return select(state, key);
        if (kind !== "knowledge" || state.history.at(-1) !== key) return state;
        // The outer workspace dismissed the inspector. Keep its unfinished draft reachable.
        if (state.history.length === 1) return { ...state, collapsed: true };
        return { ...state, history: [key, ...state.history.slice(0, -1)] };
    }
    const next = remove(state, key);
    const item = { key, kind, id, pinned: true };
    if (background && next.items.length) {
        return { ...next, items: [item, ...next.items], history: [key, ...next.history] };
    }
    return select({ ...next, items: [...next.items, item] }, key);
}

function reducer(state, action) {
    switch (action.type) {
        case "preview": return preview(state, action.kind, action.value);
        case "select": return select(state, action.key);
        case "reference": return { ...documentTab(state, "presentation", action.ref.id), visit: action.ref };
        case "visited": return state.visit === action.ref ? { ...state, visit: null } : state;
        case "close": return remove(state, action.key);
        case "toggle": return { ...state, collapsed: !state.collapsed };
        case "pin": {
            const current = state.items.find(item => item.key === action.key);
            if (!current?.value) return state;
            // Unpinning must never silently discard a different preview.
            const items = state.items.map(item => item === current ? { ...item, pinned: !item.pinned }
                : !item.pinned ? { ...item, pinned: true } : item);
            return { ...state, items };
        }
        case "releaseGallery": return remove(state, state.items.find(item => item.value?.galleryKey === action.key)?.key);
        case "document": return documentTab(state, action.kind, action.id, action.background);
        case "metadata": return update(state, "presentation-" + action.id, action.fields);
        case "route": {
            if (action.id === state.routeId) return state;
            let next = state;
            if (action.id) next = documentTab(next, "presentation", action.id);
            else if (state.routeId) {
                const key = "presentation-" + state.routeId;
                const previous = state.items.find(item => item.key === key);
                if (previous && state.history.at(-1) === key) {
                    next = previous.protected ? { ...state, collapsed: true } : remove(state, key);
                }
            }
            return { ...next, routeId: action.id };
        }
        default: return state;
    }
}

export default function useWorkspaceTabs() {
    const [state, dispatch] = useReducer(reducer, initial);
    const active = state.items.find(item => item.key === state.history.at(-1));
    const open = useCallback((kind, id, background) => dispatch({ type: "document", kind, id, background }), []);
    const controls = useMemo(() => {
        const show = kind => value => dispatch({ type: "preview", kind, value });
        return {
            openImage: show("image"), openFile: show("file"), openArtifact: show("artifact"),
            openPost: show("post"), openSubagent: show("subagent"),
            releaseGallery: key => dispatch({ type: "releaseGallery", key }),
            openPresentation: id => open("presentation", id),
            openReference: ref => dispatch({ type: "reference", ref }),
            finishVisit: ref => dispatch({ type: "visited", ref }),
            updatePresentation: (id, fields) => dispatch({ type: "metadata", id, fields }),
            syncRoute: id => dispatch({ type: "route", id }),
            openDocument: open,
            selectTab: key => dispatch({ type: "select", key }),
            closeTab: key => dispatch({ type: "close", key }),
            togglePanel: () => dispatch({ type: "toggle" }),
            togglePin: key => dispatch({ type: "pin", key }),
        };
    }, [open]);
    return {
        ...controls,
        visit: state.visit,
        documentKey: state.history.findLast(key => key.startsWith("presentation-") || key === "article"),
        tabs: state.items, routeId: state.routeId, activeTab: active, collapsed: state.collapsed,
        ...(active?.value && !state.collapsed ? { [active.kind]: active.value } : {}),
    };
}
