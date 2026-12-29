import { useCallback, useEffect, useRef, useState } from "react";
import { isRequestCancelled } from "@api";
import { agentPresentationService } from "../services/agentPresentationService";
import { presentationActive } from "../components/presentation";

const UPDATED = "agent:presentation-updated";

/** Keep chat cards and the editor current; only active tasks need continuous polling. */
export default function useAgentPresentation(id) {
    const [snapshot, setSnapshot] = useState(null);
    const [error, setError] = useState(false);
    const [busy, setBusy] = useState(false);
    const [refresh, setRefresh] = useState(0);
    const lock = useRef(false);
    const generation = useRef(0);
    const currentId = useRef(id);
    useEffect(() => { currentId.current = id; }, [id]);
    useEffect(() => {
        if (!id) return undefined;
        const invalidate = event => {
            if (event.detail?.id === id) setRefresh(value => value + 1);
        };
        const resume = () => {
            if (document.visibilityState !== "hidden") setRefresh(value => value + 1);
        };
        window.addEventListener(UPDATED, invalidate);
        window.addEventListener("focus", resume);
        document.addEventListener("visibilitychange", resume);
        return () => {
            window.removeEventListener(UPDATED, invalidate);
            window.removeEventListener("focus", resume);
            document.removeEventListener("visibilitychange", resume);
        };
    }, [id]);
    useEffect(() => {
        // A panel may resume while Save is in flight. Read again after the write settles.
        if (!id || busy) return undefined;
        let timer;
        let disposed = false;
        const controller = new AbortController();
        const version = ++generation.current;
        let failures = 0;
        const load = async () => {
            try {
                const data = await agentPresentationService.get(id, { signal: controller.signal });
                if (disposed || controller.signal.aborted || generation.current !== version) return;
                setSnapshot(data);
                setError(false);
                failures = 0;
                if (presentationActive(data.status)) timer = setTimeout(load, 3000);
            } catch (err) {
                if (isRequestCancelled(err)) return;
                if (!disposed && !controller.signal.aborted && generation.current === version) {
                    setError(true);
                    if (++failures <= 3) timer = setTimeout(load, 3000 * failures);
                }
            }
        };
        load();
        return () => { disposed = true; controller.abort(); clearTimeout(timer); };
    }, [id, refresh, busy]);
    const mutate = useCallback(async (action, input) => {
        if (lock.current || !id) return false;
        lock.current = true;
        generation.current++;
        setBusy(true);
        try {
            const data = await agentPresentationService.action(id, action, { ...input, requestId: crypto.randomUUID() });
            if (currentId.current !== id) return false;
            setSnapshot(data);
            setError(false);
            window.dispatchEvent(new CustomEvent(UPDATED, { detail: { id } }));
            return true;
        } catch (err) {
            if (currentId.current === id) {
                if (!isRequestCancelled(err)) setError(true);
                setRefresh(value => value + 1);
            }
            return false;
        } finally { lock.current = false; if (currentId.current === id) setBusy(false); }
    }, [id]);
    return { data: snapshot?.id === id ? snapshot : null, error, busy, mutate, reload: () => setRefresh(value => value + 1) };
}
