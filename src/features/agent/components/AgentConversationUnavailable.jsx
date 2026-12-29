import { FileQuestion, LockKeyhole } from "lucide-react";
import { useTranslation } from "react-i18next";
import Button from "@shared/ui/primitives/Button";

export default function AgentConversationUnavailable({
    status,
    shared = false,
    onRetry,
    onNewConversation,
}) {
    const { t } = useTranslation();
    const unavailable = status === 403 || status === 404;
    const key =
        shared && unavailable
            ? "shareUnavailable"
            : status === 403
              ? "accessDenied"
              : status === 404
                ? "notFound"
                : "loadError";
    const Icon = status === 403 ? LockKeyhole : FileQuestion;
    return (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 overflow-y-auto p-6 text-center">
            <Icon
                className="h-8 w-8 shrink-0 text-ink-muted"
                aria-hidden="true"
            />
            <h1 className="text-title font-semibold text-ink">
                {t(`blog.agentChat.${key}Title`)}
            </h1>
            <p className="max-w-md text-body text-ink-muted">
                {t(`blog.agentChat.${key}Hint`)}
            </p>
            {!unavailable && onRetry && (
                <Button onClick={onRetry}>{t("blog.agentImages.retry")}</Button>
            )}
            {onNewConversation && (
                <Button variant="outline" onClick={onNewConversation}>
                    {t("workspace.agent.newConversation")}
                </Button>
            )}
        </div>
    );
}
