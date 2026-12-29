// Narration keeps the requested reply language. Verified file and draft facts
// follow the UI locale, both in the live stream and after reloading a chat.
export default function AgentCommentary({ update, t, live = false }) {
    const { stage, message, count, title } = update;
    const narration = typeof message === "string" ? message.trim() : "";
    if (narration) {
        return (
            <p aria-live={live ? "polite" : undefined} className="min-w-0 break-words text-body leading-6 text-ink-secondary">
                {narration}
            </p>
        );
    }
    if (!Number.isInteger(count) || count < 1) return null;
    const values = { count, title: typeof title === "string" ? title.trim() : "" };
    let text;
    if (stage === "draft") {
        text = values.title ? t("blog.agentChat.slideDraftTitle", values) : t("blog.agentChat.slideDraft", values);
    } else if (stage === "submitted" && values.title) {
        text = t("blog.agentChat.deckSubmitted", values);
    } else if (stage === "inspecting" && values.title) {
        text = t("blog.agentChat.deckInspecting", values);
    }
    return text ? (
        <p aria-live={live ? "polite" : undefined} className="min-w-0 break-words px-1 text-caption leading-5 text-ink-muted">
            {text}
        </p>
    ) : null;
}
