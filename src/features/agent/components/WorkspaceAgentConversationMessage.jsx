import { useTranslation } from "react-i18next";
import FileArtifactIcon from "./FileArtifactIcon";
import { useAgentImagePreview } from "./AgentImagePreview";
import AgentMarkdown from "./AgentMarkdown";
import PresentationReferences from "./PresentationReferences";
import { readPresentationReferences } from "../utils/presentationReferences";
import PluginIcon from "./PluginIcon";
import { tokenizePluginMentions } from "./pluginMention";
import AgentMessageActions from "./AgentMessageActions";
import AgentThinkingOrb from "./AgentThinkingOrb";
import { AgentThoughtCard } from "./AgentConversationMessage";
import { formatImageReplyContent } from "./imageResult";

const formatMessageTime = (value) => {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    return new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    }).format(date);
};

export const WorkspaceAgentThoughtCard = AgentThoughtCard;

const MessageAttachments = ({ attachments = [] }) => {
    const imagePreview = useAgentImagePreview();
    if (!attachments.length) return null;

    return (
        <div className="mb-2 flex max-w-full flex-wrap gap-2">
            {attachments.map((attachment) =>
                attachment.contentType?.startsWith("image/") ? (
                    imagePreview?.openImage ? (
                        <button
                            key={`${attachment.url}-${attachment.name}`}
                            type="button"
                            onClick={() =>
                                imagePreview.openImage({
                                    url: attachment.url,
                                    title: attachment.name,
                                })
                            }
                            aria-label={attachment.name}
                            className="group/img block overflow-hidden rounded-control border border-border transition-all duration-150 hover:border-border-strong hover:shadow-subtle"
                        >
                            <img
                                src={attachment.url}
                                alt={attachment.name}
                                className="h-20 w-20 object-cover transition-transform duration-200 group-hover/img:scale-[1.04]"
                            />
                        </button>
                    ) : (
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
                                className="h-20 w-20 rounded-control border border-border object-cover"
                            />
                        </a>
                    )
                ) : imagePreview?.openFile ? (
                    <button
                        key={`${attachment.url}-${attachment.name}`}
                        type="button"
                        onClick={() => imagePreview.openFile(attachment)}
                        className="flex max-w-64 items-center gap-2 rounded-control border border-border bg-surface-elevated px-3 py-2 text-caption text-ink transition-colors duration-150 hover:border-border-strong hover:bg-surface-hover"
                    >
                        <FileArtifactIcon filename={attachment.name} className="h-10 w-10" />
                        <span className="truncate">{attachment.name}</span>
                    </button>
                ) : (
                    <a
                        key={`${attachment.url}-${attachment.name}`}
                        href={attachment.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex max-w-64 items-center gap-2 rounded-control border border-border bg-surface-elevated px-3 py-2 text-caption text-ink transition-colors duration-150 hover:border-border-strong hover:bg-surface-hover"
                    >
                        <FileArtifactIcon filename={attachment.name} className="h-10 w-10" />
                        <span className="truncate">{attachment.name}</span>
                    </a>
                ),
            )}
        </div>
    );
};

const WorkspaceAgentConversationMessage = ({
    role,
    content,
    attachments,
    imageUrls,
    isStreaming,
    createdAt,
    onEdit,
    onRegenerate,
    editing = false,
    editValue = "",
    editDisabled = false,
    editPending = false,
    onEditChange,
    onEditCancel,
    onEditSubmit,
    children,
}) => {
    const { t } = useTranslation();
    const formattedTime = formatMessageTime(createdAt);
    const isUser = role === "user";
    const userMessage = isUser ? readPresentationReferences(content) : null;

    return (
        <div
            className={`group/msg flex w-full ${isUser ? "justify-end" : "justify-start"}`}
        >
            <div
                className={
                    isUser
                        ? `flex min-w-0 flex-col items-end text-[15px] leading-7 text-ink ${editing ? "w-full sm:max-w-[75%]" : "max-w-[85%] sm:max-w-[75%]"}`
                        : "w-full min-w-0 py-1 text-[15px] leading-7 text-ink"
                }
            >
                {isUser ? (
                    <div
                        className={`rounded-2xl bg-accent/10 px-4 py-2.5 ${
                            editing ? "w-full" : "w-fit max-w-full"
                        }`}
                    >
                        <MessageAttachments attachments={attachments} />
                        {userMessage.references.length > 0 && <PresentationReferences references={userMessage.references} />}
                        {editing ? (
                            <>
                                <textarea
                                    autoFocus
                                    readOnly={editPending}
                                    aria-busy={editPending}
                                    aria-label={t("blog.agentChat.editMessage")}
                                    value={editValue}
                                    onChange={(event) => onEditChange?.(event.target.value)}
                                    onKeyDown={(event) => {
                                        if (event.nativeEvent.isComposing || editPending) return;
                                        if (event.key === "Escape") onEditCancel?.();
                                        if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
                                            event.preventDefault();
                                            if (!editDisabled && editValue.trim() && !event.repeat) onEditSubmit?.();
                                        }
                                    }}
                                    className="min-h-12 max-h-[40vh] [field-sizing:content] w-full resize-y bg-transparent text-body leading-6 text-ink outline-none"
                                />
                                <div className="mt-3 flex justify-end gap-2">
                                    <button type="button" disabled={editPending} onClick={onEditCancel} className="rounded-control border border-border px-4 py-2 text-caption text-ink-secondary">{t("common.cancel")}</button>
                                    <button type="button" onClick={onEditSubmit} disabled={editDisabled || !editValue.trim()} className="rounded-control bg-ink px-4 py-2 text-caption text-canvas disabled:opacity-50">{t(editPending ? "blog.agentChat.editSending" : editDisabled ? "blog.agentChat.editBusy" : "blog.agentChat.send")}</button>
                                </div>
                            </>
                        ) : (() => {
                            const tokens = tokenizePluginMentions(userMessage.text);
                            if (
                                !tokens.some(
                                    (token) => token.type === "mention",
                                )
                            ) {
                                return (
                                    <span className="whitespace-pre-wrap">
                                        {userMessage.text}
                                    </span>
                                );
                            }
                            return (
                                <span className="whitespace-pre-wrap">
                                    {tokens.map((token, idx) =>
                                        token.type === "mention" ? (
                                            <span
                                                key={`${token.raw}-${idx}`}
                                                className="inline-flex items-center gap-1 align-baseline font-medium text-[#1a73e8] dark:text-[#60a5fa]"
                                            >
                                                <PluginIcon
                                                    pluginKey={token.pluginKey}
                                                    className="inline-block h-4 w-4 shrink-0 translate-y-[1px]"
                                                />
                                                <span>{token.label}</span>
                                            </span>
                                        ) : (
                                            <span key={idx}>{token.value}</span>
                                        ),
                                    )}
                                </span>
                            );
                        })()}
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
                {role === "assistant" && children ? (
                    <div className="mt-4 flex min-w-0 flex-col gap-4">
                        {children}
                    </div>
                ) : null}

                {!editing && !isStreaming && (content || formattedTime) ? (
                    <div
                        className={`mt-1.5 flex items-center gap-2.5 text-micro transition-opacity duration-150 ${
                            isUser
                                ? "justify-end opacity-0 group-hover/msg:opacity-100 group-focus-within/msg:opacity-100"
                                : "justify-start opacity-60 group-hover/msg:opacity-100 group-focus-within/msg:opacity-100"
                        }`}
                    >
                        {isUser && formattedTime ? (
                            <span className="text-micro tabular-nums text-ink-faint">
                                {formattedTime}
                            </span>
                        ) : null}
                        <AgentMessageActions
                            content={userMessage?.text ?? content}
                            role={role}
                            isStreaming={isStreaming}
                            onEdit={onEdit}
                            onRegenerate={onRegenerate}
                        />
                        {!isUser && formattedTime ? (
                            <span className="text-micro tabular-nums text-ink-faint">
                                {formattedTime}
                            </span>
                        ) : null}
                    </div>
                ) : null}
            </div>
        </div>
    );
};

export default WorkspaceAgentConversationMessage;
