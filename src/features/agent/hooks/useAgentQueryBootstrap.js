import { parseBoardDraft } from "./boardDraft";
import { useEffect, useRef } from "react";
import { canonicalPluginLabel } from "../components/pluginMention";

/**
 * Handles one-shot Agent entry query params:
 * - `?q=` auto-starts a new conversation with the prompt.
 * - `?draft=` (plus optional `&plugin=`) prefills the composer without sending.
 */
const useAgentQueryBootstrap = ({
    conversationId,
    creating,
    draftParam,
    pluginParam,
    plugins,
    queryParam,
    searchParams,
    setInput,
    setSearchParams,
    submitText,
    t,
    toast,
}) => {
    const pendingQueryRef = useRef(null);
    const pendingDraftRef = useRef(null);

    useEffect(() => {
        const { hash, pathname, search } = window.location;
        if (pathname !== "/app" || !hash.startsWith("#topic-board=")) return;
        window.history.replaceState(window.history.state, "", pathname + search);
        if (conversationId || queryParam || draftParam || search) return;
        const data = parseBoardDraft(hash);
        if (!data) {
            toast.error(t("agent.hotTopics.boardInvalid"));
            return;
        }
        const prompt = t("agent.hotTopics.boardPrompt");
        setInput(current => current || `${prompt}\n\nBOARD_SNAPSHOT ${data}`);
    }, [conversationId, draftParam, queryParam, setInput, t, toast]);

    useEffect(() => {
        if (!draftParam || pendingDraftRef.current === `${pluginParam || ""}:${draftParam}`) {
            return;
        }
        pendingDraftRef.current = `${pluginParam || ""}:${draftParam}`;
        const matchedPlugin = pluginParam
            ? plugins?.find(
                  (item) =>
                      item.key === pluginParam || item.pluginKey === pluginParam,
              )
            : null;
        const mentionLabel =
            matchedPlugin?.name ||
            (pluginParam ? canonicalPluginLabel(pluginParam) : null);
        setInput(mentionLabel ? `@${mentionLabel} ${draftParam}` : draftParam);
        const next = new URLSearchParams(searchParams);
        next.delete("draft");
        next.delete("plugin");
        setSearchParams(next, { replace: true });
    }, [
        draftParam,
        pluginParam,
        plugins,
        searchParams,
        setInput,
        setSearchParams,
    ]);

    useEffect(() => {
        if (
            !queryParam ||
            conversationId ||
            creating ||
            pendingQueryRef.current === queryParam
        )
            return;

        pendingQueryRef.current = queryParam;
        setInput(queryParam);
        (async () => {
            try {
                await submitText(queryParam);
                const next = new URLSearchParams(searchParams);
                next.delete("q");
                setSearchParams(next, { replace: true });
            } catch (error) {
                toast.error(error.message || t("blog.agentChat.sendFailed"));
            }
        })();
    }, [
        conversationId,
        creating,
        queryParam,
        searchParams,
        setInput,
        setSearchParams,
        submitText,
        t,
        toast,
    ]);
};

export default useAgentQueryBootstrap;
