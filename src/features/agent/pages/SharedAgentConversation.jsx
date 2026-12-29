import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { isRequestCancelled } from "@api";
import LoadingSpinner from "@shared/ui/feedback/LoadingSpinner";
import { useToast } from "@shared/hooks/useToast";
import AgentConversationTimeline from "../components/AgentConversationTimeline";
import AgentConversationUnavailable from "../components/AgentConversationUnavailable";
import WorkspaceAgentConversationMessage from "../components/WorkspaceAgentConversationMessage";
import { mergeToolTraces } from "../components/agentTrace";
import { imageUrlsFromMessages } from "../components/imageResult";
import { agentConversationService } from "../services/agentConversationService";

const EMPTY = [];

export default function SharedAgentConversation() {
    const { shareToken } = useParams();
    const { t } = useTranslation();
    const toast = useToast();
    const feedback = useRef({ t, toast });
    const [attempt, setAttempt] = useState(0);
    const [state, setState] = useState(null);
    const stickToBottomRef = useRef(false);
    useEffect(() => {
        feedback.current = { t, toast };
    }, [t, toast]);
    useEffect(() => {
        const controller = new AbortController();
        agentConversationService
            .getShared(shareToken, { signal: controller.signal })
            .then((detail) => {
                if (!controller.signal.aborted)
                    setState({ token: shareToken, attempt, detail });
            })
            .catch((error) => {
                if (controller.signal.aborted || isRequestCancelled(error))
                    return;
                setState({
                    token: shareToken,
                    attempt,
                    status:
                        Number(error.status ?? error.response?.status) || 503,
                });
                feedback.current.toast.error(
                    feedback.current.t("blog.agentChat.loadFailed"),
                );
            });
        return () => controller.abort();
    }, [shareToken, attempt]);

    const current =
        state?.token === shareToken && state?.attempt === attempt
            ? state
            : null;
    const messages = current?.detail?.messages ?? EMPTY;
    const timeline = useMemo(
        () => mergeToolTraces(messages, { settled: true }),
        [messages],
    );
    const imageUrls = useMemo(
        () => imageUrlsFromMessages(messages),
        [messages],
    );
    if (!current)
        return <LoadingSpinner text={t("blog.agentChat.restoring")} />;
    return (
        <main className="flex h-dvh min-h-0 flex-col bg-canvas text-ink">
            <header className="flex shrink-0 items-center justify-between gap-4 border-b border-border-subtle px-4 py-4 sm:px-8">
                <div className="min-w-0">
                    <p className="text-caption text-ink-muted">
                        {t("blog.agent.sharedView")}
                    </p>
                    {current.detail && (
                        <h1 className="truncate text-title font-semibold">
                            {current.detail.conversation.title}
                        </h1>
                    )}
                </div>
                <Link
                    to="/app"
                    className="shrink-0 text-caption text-ink-secondary underline underline-offset-4"
                >
                    {t("workspace.agent.newConversation")}
                </Link>
            </header>
            {current.status ? (
                <AgentConversationUnavailable
                    shared
                    status={current.status}
                    onRetry={() => setAttempt((value) => value + 1)}
                />
            ) : (
                <AgentConversationTimeline
                    messages={messages}
                    timeline={timeline}
                    steps={EMPTY}
                    approvals={EMPTY}
                    stickToBottomRef={stickToBottomRef}
                    cardsDisabled
                    historicalImageUrls={imageUrls}
                    liveImageUrls={EMPTY}
                    t={t}
                    messageComponent={WorkspaceAgentConversationMessage}
                    scrollClassName="min-h-0 flex-1 overflow-y-auto px-4 py-8 sm:px-8"
                />
            )}
        </main>
    );
}
