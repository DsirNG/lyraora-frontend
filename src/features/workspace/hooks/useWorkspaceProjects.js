import { useCallback, useEffect, useRef, useState } from "react";
import { agentConversationService as api } from "@features/agent";

export function useWorkspaceProjects(enabled, activeId, moveConversation) {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(enabled);
    const [failed, setFailed] = useState(false);
    const [revision, setRevision] = useState(0);
    const refresh = useCallback(() => setRevision((value) => value + 1), []);
    useEffect(() => {
        if (!enabled) return undefined;
        const controller = new AbortController();
        const { signal } = controller;
        setLoading(true);
        const load = async () => {
            const rows = new Map();
            for (let page = 1; ; page++) {
                const result = await api.projects(page, signal);
                if (signal.aborted) return;
                for (const item of result.items) rows.set(item.id, item);
                if (!result.hasMore) break;
            }
            setItems([...rows.values()]);
            setFailed(false);
        };
        load()
            .catch(() => {
                if (!signal.aborted) setFailed(true);
            })
            .finally(() => {
                if (!signal.aborted) setLoading(false);
            });
        return () => controller.abort();
    }, [enabled, revision]);
    // The whole project list is paged in, so selecting conversations must not reload it. Only an active
    // project that is missing from the loaded list (created elsewhere) earns one extra refresh.
    const requestedUnknownRef = useRef(new Set());
    useEffect(() => {
        if (!enabled || loading || !activeId) return;
        if (items.some((item) => item.id === activeId)) return;
        if (requestedUnknownRef.current.has(activeId)) return;
        requestedUnknownRef.current.add(activeId);
        refresh();
    }, [enabled, loading, activeId, items, refresh]);
    const create = async (name) => {
        const created = await api.createProject(name);
        setItems((old) => [created, ...old.filter((p) => p.id !== created.id)]);
        refresh();
        return created.id;
    };
    const move = async (session, to) => {
        try {
            await moveConversation(session, to);
        } finally {
            refresh();
        }
    };
    return {
        items,
        loading,
        failed,
        activeId,
        refresh,
        create,
        move,
        revision,
    };
}

export function useProjectChats(projectId, revision) {
    const [state, setState] = useState({ items: [] });
    const pending = useRef(null);
    const load = useCallback(
        async (page = 1) => {
            if (!projectId || pending.current) return;
            const controller = new AbortController();
            pending.current = controller;
            setState((old) => ({
                ...(page === 1 ? { projectId, items: [] } : old),
                loading: true,
                failed: false,
            }));
            try {
                const result = await api.list({
                    page,
                    size: 30,
                    params: { projectId },
                    signal: controller.signal,
                    dedupe: false,
                    _silent: true,
                });
                if (controller.signal.aborted) return;
                setState((old) => ({
                    projectId,
                    page,
                    hasMore: result.hasMore,
                    items: [
                        ...new Map(
                            [...old.items, ...result.items]
                                .filter((s) => s.projectId === projectId)
                                .map((s) => [s.id, s]),
                        ).values(),
                    ],
                }));
            } catch {
                if (!controller.signal.aborted)
                    setState((old) => ({
                        ...old,
                        loading: false,
                        failed: true,
                    }));
            } finally {
                if (pending.current === controller) pending.current = null;
            }
        },
        [projectId],
    );
    useEffect(() => {
        void load();
        return () => {
            pending.current?.abort();
            pending.current = null;
        };
    }, [load, revision]);
    return state.projectId === projectId
        ? { ...state, more: () => load((state.page ?? 0) + 1) }
        : { items: [], loading: true };
}
