import { useLayoutEffect } from "react";
import { normalizePresentationId } from "../components/presentation";

// The URL restores the current deck. Temporary previews leave that URL untouched.
export default function useWorkspaceDocuments(workspace, {
    searchParams, setSearchParams, blogTaskId, knowledgePanel, projectKnowledge,
}) {
    const { openDocument, syncRoute, routeId, documentKey, collapsed } = workspace;
    const requested = normalizePresentationId(searchParams.get("presentation"));
    const knowledgeId = knowledgePanel?.projectId;
    useLayoutEffect(() => {
        openDocument("article", blogTaskId, true);
    }, [blogTaskId, openDocument]);
    useLayoutEffect(() => {
        syncRoute(requested);
    }, [requested, syncRoute]);
    useLayoutEffect(() => {
        openDocument("knowledge", knowledgeId, !projectKnowledge);
    }, [knowledgeId, projectKnowledge, openDocument]);

    useLayoutEffect(() => {
        // Wait until the reducer has consumed browser back/forward before writing anything.
        if (routeId !== requested || collapsed) return;
        const id = documentKey?.startsWith("presentation-") ? documentKey.slice("presentation-".length) : null;
        if (id === requested) return;
        const next = new URLSearchParams(searchParams);
        if (id) next.set("presentation", id);
        else next.delete("presentation");
        setSearchParams(next, { replace: true });
    }, [routeId, requested, documentKey, collapsed, searchParams, setSearchParams]);
}
