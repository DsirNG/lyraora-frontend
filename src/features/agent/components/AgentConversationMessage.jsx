import FileArtifactIcon from "./FileArtifactIcon";
import { memo, useState } from "react";
import {
    ChevronDown,
    ChevronRight,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import AgentMarkdown from "./AgentMarkdown";
import AgentMessageActions from "./AgentMessageActions";
import AgentThinkingOrb from "./AgentThinkingOrb";
import { formatImageReplyContent } from "./imageResult";
import { formatActivityDuration } from "../utils/formatActivityDuration";
import { extractThoughtPreview, hasOnlyThoughtHeadings } from "../utils/thoughtPreview";

const formatMessageTime = (value) => {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    return new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
    }).format(date);
};

export const AgentThoughtCard = ({ content, durationMs }) => {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const Chevron = open ? ChevronDown : ChevronRight;
    const duration = Number.isFinite(durationMs)
        ? formatActivityDuration(durationMs)
        : null;
    const preview = extractThoughtPreview(content);
    if (!preview) return null;
    if (hasOnlyThoughtHeadings(content)) {
        const headings = [...new Set(content.split(/\r?\n/).map(extractThoughtPreview).filter(Boolean))];
        return (
            <p className="min-w-0 break-words px-1 text-caption leading-5 text-ink-muted">
                {headings.slice(-2).join(" · ")}
            </p>
        );
    }
    const titleText = duration
        ? t("blog.agentChat.thoughtFor", { duration })
        : t("blog.agentChat.thoughtContent");

    return (
        <div className="w-full min-w-0 text-caption leading-5">
            <button
                type="button"
                onClick={() => setOpen((current) => !current)}
                aria-expanded={open}
                className="flex min-h-7 max-w-full items-center gap-1.5 px-1 py-0.5 text-left text-ink-muted transition-colors hover:text-ink-secondary focus-visible:outline-none"
            >
                <span className="shrink-0 font-medium text-ink-secondary">
                    {titleText}
                </span>
                {!open && preview ? (
                    <span className="min-w-0 truncate text-ink-muted">
                        {`· ${preview}`}
                    </span>
                ) : null}
                <Chevron
                    className="h-3.5 w-3.5 shrink-0 text-ink-faint"
                    aria-hidden="true"
                />
                <span className="sr-only">
                    {open
                        ? t("blog.agentChat.traceHide")
                        : t("blog.agentChat.traceShow")}
                </span>
            </button>
            {open && content ? (
                <div className="mt-1 max-h-80 overflow-y-auto border-l border-border-subtle py-0.5 pl-3 pr-1 [&_.prose]:text-caption [&_.prose]:leading-6 [&_.prose_code]:text-micro [&_.prose_li]:my-0.5 [&_.prose_li]:leading-5 [&_.prose_li]:text-ink-secondary [&_.prose_ol]:my-1.5 [&_.prose_p]:my-1.5 [&_.prose_p]:text-ink-secondary [&_.prose_p:first-child]:mt-0 [&_.prose_p:last-child]:mb-0 [&_.prose_strong]:font-semibold [&_.prose_strong]:text-ink [&_.prose_ul]:my-1.5">
                    <AgentMarkdown content={content} />
                </div>
            ) : null}
        </div>
    );
};

const MessageAttachments = ({ attachments = [] }) =>
    attachments.length ? (
        <div className="mb-2 flex max-w-full flex-wrap gap-2">
            {attachments.map((attachment) =>
                attachment.contentType?.startsWith("image/") ? (
                    <a
                        key={`${attachment.url}-${attachment.name}`}
                        href={attachment.url}
                        target="_blank"
                        rel="noreferrer"
                        className="block"
                    >
                        <img
                            src={attachment.url}
                            alt={attachment.name}
                            className="h-24 w-24 rounded-control border border-border object-cover"
                        />
                    </a>
                ) : (
                    <a
                        key={`${attachment.url}-${attachment.name}`}
                        href={attachment.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex max-w-64 items-center gap-2 rounded-control border border-border bg-surface px-3 py-2 text-caption text-ink hover:bg-surface-muted"
                    >
                        <FileArtifactIcon filename={attachment.name} className="h-10 w-10" />
                        <span className="truncate">{attachment.name}</span>
                    </a>
                ),
            )}
        </div>
    ) : null;

/**
 * Agent conversation message presentation.
 *
 * The component is memoized because streaming updates otherwise cause every
 * historical Markdown message to be parsed again on each render.
 */
export const AgentConversationMessage = memo(
    ({ role, children, content, attachments, imageUrls, isStreaming, createdAt, onEdit, onRegenerate, editing = false, editValue = "", onEditChange, onEditCancel, onEditSubmit }) => (
        <div
            className={`flex w-full ${role === "user" ? "justify-end" : "justify-start"}`}
        >
            <div
                className={
                    role === "user"
                        ? "max-w-[85%] text-body leading-6 text-ink sm:max-w-[75%]"
                        : "w-full min-w-0 py-1 text-body leading-6 text-ink"
                }
            >
                {role === "user" ? editing ? (
                    <div className="rounded-panel bg-surface-muted p-4">
                        <textarea
                            autoFocus
                            value={editValue}
                            onChange={(event) => onEditChange?.(event.target.value)}
                            onKeyDown={(event) => {
                                if (event.key === "Escape") onEditCancel?.();
                                if ((event.ctrlKey || event.metaKey) && event.key === "Enter") onEditSubmit?.();
                            }}
                            className="min-h-24 w-full resize-none bg-transparent text-body leading-6 text-ink outline-none"
                        />
                        <div className="mt-3 flex justify-end gap-2">
                            <button type="button" onClick={onEditCancel} className="rounded-full border border-border px-4 py-2 text-caption text-ink-secondary">取消</button>
                            <button type="button" onClick={onEditSubmit} className="rounded-full bg-ink px-4 py-2 text-caption text-canvas">发送</button>
                        </div>
                    </div>
                ) : (
                    <div className="rounded-panel bg-surface-muted px-4 py-2.5">
                        <MessageAttachments attachments={attachments} />
                        <span className="whitespace-pre-wrap">{content}</span>
                    </div>
                ) : isStreaming ? (
                    content ? (
                        <AgentMarkdown
                            content={formatImageReplyContent(content, imageUrls)}
                            isStreaming
                        />
                    ) : (
                        <span
                            className="inline-flex items-center gap-1 px-1"
                            role="status"
                            aria-live="polite"
                        >
                            <AgentThinkingOrb />
                        </span>
                    )
                ) : (
                    <AgentMarkdown
                        content={formatImageReplyContent(content, imageUrls)}
                    />
                )}
                {role === "assistant" && children ? <div className="mt-4 flex min-w-0 flex-col gap-4">{children}</div> : null}
                <AgentMessageActions content={content} role={role} isStreaming={isStreaming} onEdit={onEdit} onRegenerate={onRegenerate} />
                {formatMessageTime(createdAt) ? (
                    <div className={`mt-1 text-micro text-ink-faint ${role === "user" ? "text-right" : "text-left"}`}>
                        {formatMessageTime(createdAt)}
                    </div>
                ) : null}
            </div>
        </div>
    ),
);

AgentConversationMessage.displayName = "AgentConversationMessage";
