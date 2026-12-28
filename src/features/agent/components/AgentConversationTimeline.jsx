import { memo } from "react";
import { FileText, Loader2 } from "lucide-react";
import LoadingSpinner from "@shared/ui/feedback/LoadingSpinner";
import AgentApprovalCard from "./AgentApprovalCard";
import {
    AgentConversationMessage,
    AgentThoughtCard,
} from "./AgentConversationMessage";
import ImageToolResult from "./ImageToolResult";
import {
    ArtifactMessage,
    ImageToolProgressPanel,
    PlanCard,
    QuizMessage,
    ThinkingIndicator,
} from "./AgentMessageParts";
import {
    AgentTraceCard,
    ContextCompactionCard,
    SelfCheckCard,
} from "./AgentTraceCard";
import { parseToolPayload } from "../services/agentConversationService";
import {
    formatImageReplyContent,
    imageToolResult,
    isImageTool,
    liveImageStepResult,
} from "./imageResult";
import { parseQuizPayload } from "./quizPayload";
import AgentResultCard from "./AgentResultCard";
import { objectPayload } from "./resultCardModel";
import { presentationResult, presentationTools } from "./presentation";
import { arrangePresentationTimeline } from "./presentationTimeline";

const quizSubmission = (messages, message) => {
    const quiz = parseQuizPayload(message);
    return (
        quiz &&
        messages
            .filter((entry) => entry.role === "user")
            .map((entry) => objectPayload(entry.content))
            .find(
                (value) =>
                    value.type === "submit_quiz" &&
                    String(value.quiz_id) === String(quiz.id),
            )
    );
};
const userText = (content, t) => {
    const value = objectPayload(content);
    return value.type === "submit_quiz" && Array.isArray(value.answers)
        ? `${t("agentCards.submitted")}\n${value.answers.map((row) => `${row.question_id}: ${Array.isArray(row.answer) ? row.answer.join(", ") : (row.answer ?? "—")}`).join("\n")}`
        : content;
};
const formatFailureReply = (message, t) => {
    const detail = String(message || "").trim();
    if (!detail) return t("blog.agentChat.failed");
    const formatted = t("blog.agentChat.failureReply", { message: detail });
    return formatted && formatted !== "blog.agentChat.failureReply"
        ? formatted
        : detail;
};

const SteeringMessage = ({ step, t, MessageComponent }) => (
    <div>
        <MessageComponent role="user" content={step.content} createdAt={step.createdAt} />
        <div className="mt-1 text-right text-micro text-ink-muted" aria-live="polite">
            {!step.steeringId ? t("blog.agentChat.sending")
                : step.applied ? t("blog.agentChat.steerApplied")
                : t("blog.agentChat.steerReceived")}
        </div>
    </div>
);

const AgentConversationTimeline = memo(
    ({
        chatScrollRef,
        stickToBottomRef,
        chatEndRef,
        onScrollPositionChange,
        loading,
        creating,
        running,
        steps,
        messages,
        timeline,
        approvals,
        decidingApprovalId,
        handleApprovalDecision,
        handleQuizSubmit,
        onCardPrompt,
        cardsDisabled = false,
        historicalImageUrls,
        liveImageUrls,
        activeImageGeneration,
        isActive,
        cancelling = false,
        streamingAnswer,
        articleOutput,
        onOpenArticle,
        thoughtDurations = [],
        thinkingStartedAt,
        reconnecting,
        errorMessage,
        statusLine,
        onEditMessage,
        editPending = false,
        editingMessageId,
        editingText,
        onEditingTextChange,
        onCancelEdit,
        onSubmitEdit,
        onRegenerateMessage,
        t,
        messageComponent: MessageComponent = AgentConversationMessage,
        thoughtComponent: ThoughtComponent = AgentThoughtCard,
        loadingContent = null,
        scrollClassName = "min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 pt-20 sm:px-6",
    }) => (
        <div
            ref={chatScrollRef}
            onScroll={(event) => {
                const element = event.currentTarget;
                const nearBottom =
                    element.scrollHeight -
                        element.scrollTop -
                        element.clientHeight <
                    96;
                stickToBottomRef.current = nearBottom;
                onScrollPositionChange?.(nearBottom);
            }}
            className={scrollClassName}
        >
            {loading &&
            !creating &&
            !running &&
            steps.length === 0 &&
            messages.length === 0 ? (
                loadingContent || (
                    <div className="flex h-full min-h-48 items-center justify-center">
                        <LoadingSpinner
                            fullScreen={false}
                            text={t("blog.agentChat.restoring")}
                        />
                    </div>
                )
            ) : (
                <div className="mx-auto flex max-w-3xl flex-col gap-3.5 2xl:max-w-4xl 3xl:max-w-[960px]">
                    {(() => {
                        const presentationIds = new Set();
                        const turnActive = Boolean(
                            isActive || creating || running,
                        );
                        const hasLivePlan = steps.some(
                            (entry) => entry.type === "plan",
                        );
                        const latestPlanId = [...timeline]
                            .reverse()
                            .find((entry) => entry?.kind === "plan")?.id;
                        return arrangePresentationTimeline(
                            timeline,
                            isActive &&
                                !steps.some((step) => step.type === "user"),
                        ).map((message) => {
                            if (message.imageGroup !== undefined)
                                return message.imageGroup ? (
                                    <ImageToolResult
                                        key={message.id}
                                        group={message.imageGroup}
                                    />
                                ) : null;
                            if (message.presentationProgress)
                                return (
                                    <p
                                        key={message.id}
                                        className="text-body leading-6 text-ink-secondary"
                                    >
                                        {message.presentationProgress}
                                    </p>
                                );
                            if (message.presentationDelivery) {
                                const value = presentationResult(
                                    message.result ||
                                        objectPayload(message.content),
                                );
                                if (!value || presentationIds.has(value.id))
                                    return null;
                                presentationIds.add(value.id);
                                return (
                                    <AgentResultCard
                                        key={message.id}
                                        tool={
                                            message.tool ||
                                            message.toolName ||
                                            objectPayload(message.content).tool
                                        }
                                        result={
                                            message.result ||
                                            objectPayload(message.content)
                                        }
                                        onPrompt={onCardPrompt}
                                        disabled={cardsDisabled}
                                    />
                                );
                            }
                            if (message.kind === "trace") {
                                if (
                                    message.tool !== "run_python" &&
                                    message.result &&
                                    message.status !== "running"
                                )
                                    return (
                                        <AgentResultCard
                                            key={message.id}
                                            tool={message.tool}
                                            result={message.result}
                                            onPrompt={onCardPrompt}
                                            disabled={cardsDisabled}
                                        />
                                    );
                                return (
                                    <AgentTraceCard
                                        key={message.id}
                                        trace={message}
                                    />
                                );
                            }
                            if (
                                message.kind === "quiz" ||
                                parseQuizPayload(message)
                            ) {
                                return (
                                    <QuizMessage
                                        key={message.id}
                                        message={message}
                                        onSubmit={handleQuizSubmit}
                                        disabled={cardsDisabled}
                                        answered={Boolean(
                                            quizSubmission(messages, message),
                                        )}
                                        submission={quizSubmission(
                                            messages,
                                            message,
                                        )}
                                    />
                                );
                            }
                            if (message.kind === "artifact") {
                                return (
                                    <div
                                        key={message.id}
                                        id={message.gallerySource}
                                    >
                                        <ArtifactMessage message={message} />
                                    </div>
                                );
                            }
                            if (message.role === "user") {
                                if (message.steeringId)
                                    return <SteeringMessage key={message.id} step={message} t={t} MessageComponent={MessageComponent} />;
                                return (
                                    <MessageComponent
                                        key={message.id}
                                        role="user"
                                        content={userText(message.content, t)}
                                        attachments={message.attachments}
                                        createdAt={message.createdAt}
                                        editDisabled={
                                            cardsDisabled || editPending
                                        }
                                        editPending={editPending}
                                        onEdit={
                                            cardsDisabled ||
                                            editPending ||
                                            !Number.isSafeInteger(
                                                Number(message.id),
                                            ) ||
                                            Number(message.id) <= 0 ||
                                            objectPayload(message.content)
                                                .type === "submit_quiz"
                                                ? undefined
                                                : () =>
                                                      onEditMessage(
                                                          message.id,
                                                          message.content,
                                                      )
                                        }
                                        editing={
                                            String(editingMessageId) ===
                                            String(message.id)
                                        }
                                        editValue={editingText}
                                        onEditChange={onEditingTextChange}
                                        onEditCancel={onCancelEdit}
                                        onEditSubmit={onSubmitEdit}
                                    />
                                );
                            }
                            if (message.kind === "thought") {
                                return (
                                    <ThoughtComponent
                                        key={message.id}
                                        content={message.content}
                                        durationMs={message.durationMs}
                                    />
                                );
                            }
                            if (message.kind === "reflection")
                                return (
                                    <SelfCheckCard
                                        key={message.id}
                                        content={message.content}
                                        round={message.round}
                                    />
                                );
                            if (message.kind === "compaction")
                                return (
                                    <ContextCompactionCard
                                        key={message.id}
                                        status="done"
                                        summary={message.content}
                                        archivedMessages={
                                            message.compactionMeta
                                                ?.archivedMessages
                                        }
                                        beforeTokens={
                                            message.compactionMeta?.beforeTokens
                                        }
                                        afterTokens={
                                            message.compactionMeta?.afterTokens
                                        }
                                        durationMs={
                                            message.compactionMeta?.elapsedMs
                                        }
                                    />
                                );
                            if (message.kind === "tool_result") {
                                const payload = objectPayload(message.content);
                                const toolName =
                                    message.toolName || payload.tool || "";
                                if (presentationTools.has(toolName)) {
                                    const presentation =
                                        presentationResult(payload);
                                    if (presentation) {
                                        if (
                                            presentationIds.has(presentation.id)
                                        )
                                            return null;
                                        presentationIds.add(presentation.id);
                                        return (
                                            <AgentResultCard
                                                key={message.id}
                                                tool={toolName}
                                                result={payload}
                                                onPrompt={onCardPrompt}
                                                disabled={cardsDisabled}
                                            />
                                        );
                                    }
                                }
                                const result = imageToolResult(message);
                                return result ? (
                                    <ImageToolResult
                                        key={message.id}
                                        url={result.url}
                                        title={result.title}
                                        images={result.images}
                                    />
                                ) : (
                                    <AgentResultCard
                                        key={message.id}
                                        tool={toolName}
                                        result={payload}
                                        onPrompt={onCardPrompt}
                                        disabled={cardsDisabled}
                                    />
                                );
                            }
                            if (message.kind === "plan")
                                return (
                                    <PlanCard
                                        key={message.id}
                                        items={parseToolPayload(
                                            message.content,
                                        )}
                                        active={
                                            turnActive &&
                                            !hasLivePlan &&
                                            message.id === latestPlanId
                                        }
                                    />
                                );
                            if (
                                message.kind === "answer" ||
                                message.kind === "message"
                            ) {
                                const displayContent = formatImageReplyContent(
                                    message.content,
                                    historicalImageUrls,
                                );
                                if (
                                    !message.presentationDeliveries?.length &&
                                    !displayContent
                                )
                                    return null;
                                return (
                                    <MessageComponent
                                        key={message.id}
                                        role="assistant"
                                        content={displayContent}
                                        imageUrls={historicalImageUrls}
                                        createdAt={message.createdAt}
                                        onRegenerate={
                                            !cardsDisabled &&
                                            onRegenerateMessage
                                                ? () =>
                                                      onRegenerateMessage(
                                                          message.id,
                                                      )
                                                : undefined
                                        }
                                    >
                                        {message.presentationDeliveries?.map(
                                            (delivery) => (
                                                <AgentResultCard
                                                    key={delivery.id}
                                                    tool={
                                                        delivery.tool ||
                                                        delivery.toolName ||
                                                        objectPayload(
                                                            delivery.content,
                                                        ).tool
                                                    }
                                                    result={
                                                        delivery.result ||
                                                        objectPayload(
                                                            delivery.content,
                                                        )
                                                    }
                                                    onPrompt={onCardPrompt}
                                                    disabled={cardsDisabled}
                                                />
                                            ),
                                        )}
                                    </MessageComponent>
                                );
                            }
                            return null;
                        });
                    })()}
                    {approvals.map((approval) => (
                        <AgentApprovalCard
                            key={`approval-${approval.id}`}
                            approval={approval}
                            deciding={decidingApprovalId === approval.id}
                            onDecision={handleApprovalDecision}
                        />
                    ))}
                    {arrangePresentationTimeline(
                        steps,
                        isActive || creating || running,
                    ).map((step, index) => {
                        if (step.imageGroup !== undefined)
                            return step.imageGroup ? (
                                <ImageToolResult
                                    key={`live-${index}`}
                                    group={step.imageGroup}
                                />
                            ) : null;
                        if (step.presentationProgress)
                            return (
                                <p
                                    key={`live-${index}`}
                                    className="text-body leading-6 text-ink-secondary"
                                >
                                    {step.presentationProgress}
                                </p>
                            );
                        if (step.presentationDelivery) {
                            return (
                                <AgentResultCard
                                    key={`delivery-${index}`}
                                    tool={step.tool}
                                    result={step.result}
                                    onPrompt={onCardPrompt}
                                    disabled={cardsDisabled}
                                />
                            );
                        }
                        if (step.type === "user" && step.steeringKey)
                            return <SteeringMessage key={step.steeringKey} step={step} t={t} MessageComponent={MessageComponent} />;
                        if (step.type === "user")
                            return (
                                <MessageComponent
                                    key={`live-${index}`}
                                    role="user"
                                    content={step.content}
                                    attachments={step.attachments}
                                />
                            );
                        if (step.type === "thought") {
                            const thoughtIndex = steps
                                .slice(0, index)
                                .filter(
                                    (entry) => entry.type === "thought",
                                ).length;
                            return (
                                <ThoughtComponent
                                    key={`live-${index}`}
                                    content={step.content}
                                    durationMs={thoughtDurations[thoughtIndex]}
                                />
                            );
                        }
                        if (step.type === "plan")
                            return (
                                <PlanCard
                                    key={`live-${index}`}
                                    items={step.items}
                                    active={Boolean(
                                        isActive || creating || running,
                                    )}
                                />
                            );
                        if (step.type === "reflection")
                            return (
                                <SelfCheckCard
                                    key={`live-${index}`}
                                    content={step.content}
                                    round={step.round}
                                />
                            );
                        if (step.type === "compaction")
                            return (
                                <ContextCompactionCard
                                    key={`live-compaction-${step.compactionId || index}`}
                                    status={step.status}
                                    continuing={Boolean(
                                        isActive || creating || running,
                                    )}
                                    summary={step.summary}
                                    archivedMessages={step.archivedMessages}
                                    beforeTokens={step.beforeTokens}
                                    afterTokens={step.afterTokens}
                                    startedAt={step.startedAt}
                                    durationMs={step.durationMs}
                                />
                            );
                        if (step.type === "trace") {
                            if (
                                step.tool !== "run_python" &&
                                step.result &&
                                step.status !== "running"
                            )
                                return (
                                    <AgentResultCard
                                        key={`live-${index}`}
                                        tool={step.tool}
                                        result={step.result}
                                        onPrompt={onCardPrompt}
                                        disabled={cardsDisabled}
                                    />
                                );
                            return (
                                <AgentTraceCard
                                    key={`live-${index}`}
                                    trace={step}
                                />
                            );
                        }
                        if (step.type === "artifact") {
                            return (
                                <div
                                    key={`live-${index}`}
                                    id={step.gallerySource}
                                >
                                    <ArtifactMessage message={step} />
                                </div>
                            );
                        }
                        if (step.type === "quiz") {
                            return (
                                <QuizMessage
                                    key={`live-${index}`}
                                    message={step}
                                    onSubmit={handleQuizSubmit}
                                    disabled={cardsDisabled}
                                    answered={Boolean(
                                        quizSubmission(messages, step),
                                    )}
                                    submission={quizSubmission(messages, step)}
                                />
                            );
                        }
                        if (step.type === "image_preview") {
                            if (
                                step.invocationId &&
                                steps.some(
                                    (item) =>
                                        item.type === "tool" &&
                                        item.phase === "end" &&
                                        isImageTool(item.tool) &&
                                        item.invocationId === step.invocationId,
                                )
                            )
                                return null;
                            return (
                                <ImageToolResult
                                    key={`live-${index}`}
                                    url={step.result.url}
                                    title={step.result.title}
                                    images={step.result.images}
                                    storageStatus={
                                        errorMessage ? "failed" : "saving"
                                    }
                                />
                            );
                        }
                        if (step.type === "tool") {
                            const result = liveImageStepResult(step);
                            return result ? (
                                <ImageToolResult
                                    key={`live-${index}`}
                                    url={result.url}
                                    title={result.title}
                                    images={result.images}
                                />
                            ) : step.phase === "error" ? (
                                <AgentResultCard
                                    key={`live-${index}`}
                                    tool={step.tool}
                                    result={{ ok: false, error: step.error }}
                                    onPrompt={onCardPrompt}
                                    disabled={cardsDisabled}
                                />
                            ) : null;
                        }
                        if (
                            step.type === "answer" ||
                            step.type === "answer_delta"
                        ) {
                            const combinedUrls = new Set([
                                ...(historicalImageUrls || []),
                                ...(liveImageUrls || []),
                            ]);
                            const displayContent = formatImageReplyContent(
                                step.content,
                                combinedUrls,
                            );
                            if (
                                !step.presentationDeliveries?.length &&
                                !displayContent
                            )
                                return null;
                            return (
                                <MessageComponent
                                    key={`live-${index}`}
                                    role="assistant"
                                    content={displayContent}
                                    imageUrls={combinedUrls}
                                    isStreaming={step.type === "answer_delta"}
                                    onRegenerate={
                                        !cardsDisabled && onRegenerateMessage
                                            ? () => onRegenerateMessage()
                                            : undefined
                                    }
                                >
                                    {step.presentationDeliveries?.map(
                                        (delivery) => (
                                            <AgentResultCard
                                                key={delivery.id}
                                                tool={
                                                    delivery.tool ||
                                                    delivery.toolName ||
                                                    objectPayload(
                                                        delivery.content,
                                                    ).tool
                                                }
                                                result={
                                                    delivery.result ||
                                                    objectPayload(
                                                        delivery.content,
                                                    )
                                                }
                                                onPrompt={onCardPrompt}
                                                disabled={cardsDisabled}
                                            />
                                        ),
                                    )}
                                </MessageComponent>
                            );
                        }
                        if (step.type === "error") {
                            return (
                                <MessageComponent
                                    key={`live-${index}`}
                                    role="assistant"
                                    content={formatFailureReply(
                                        step.message,
                                        t,
                                    )}
                                    onRegenerate={
                                        !cardsDisabled && onRegenerateMessage
                                            ? () => onRegenerateMessage()
                                            : undefined
                                    }
                                />
                            );
                        }
                        return null;
                    })}
                    {articleOutput?.taskId && onOpenArticle ? (
                        <div className="flex justify-start">
                            <button
                                type="button"
                                onClick={onOpenArticle}
                                aria-label={t(
                                    "workspace.agent.openGeneratedArticle",
                                )}
                                className="inline-flex min-h-9 max-w-full items-center gap-2 rounded-lg px-2 text-left text-xs text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink"
                            >
                                <FileText
                                    className="h-4 w-4 shrink-0 text-ink-muted"
                                    aria-hidden="true"
                                />
                                <span className="truncate font-medium">
                                    {articleOutput.title ||
                                        t("blog.agent.article")}
                                </span>
                                <span className="shrink-0 text-ink-faint">
                                    {t("workspace.agent.openGeneratedArticle")}
                                </span>
                            </button>
                        </div>
                    ) : null}
                    {activeImageGeneration ? (
                        <ImageToolProgressPanel
                            message={activeImageGeneration.message}
                            progress={activeImageGeneration.progress}
                            requestedCount={
                                activeImageGeneration.requestedCount
                            }
                            currentIndex={activeImageGeneration.currentIndex}
                            completedCount={
                                activeImageGeneration.completedCount
                            }
                        />
                    ) : null}
                    {(isActive || creating || (loading && steps.length > 0)) &&
                        !reconnecting &&
                        !cancelling &&
                        !streamingAnswer &&
                        !activeImageGeneration &&
                        !steps.some((step) => step.type === "image_preview") &&
                        !steps.some(
                            (step) =>
                                (step.type === "trace" ||
                                    step.type === "compaction") &&
                                step.status === "running",
                        ) && (
                            <ThinkingIndicator
                                label={t("blog.agentChat.thinking")}
                                startedAt={thinkingStartedAt}
                            />
                        )}
                    {errorMessage &&
                        !steps.some(
                            (step) =>
                                step.type === "error" &&
                                step.message === errorMessage,
                        ) && (
                            <MessageComponent
                                role="assistant"
                                content={formatFailureReply(errorMessage, t)}
                                onRegenerate={
                                    !cardsDisabled && onRegenerateMessage
                                        ? () => onRegenerateMessage()
                                        : undefined
                                }
                            />
                        )}
                    {reconnecting && !cancelling && (
                        <ThinkingIndicator
                            label={
                                statusLine || t("blog.agentChat.reconnecting")
                            }
                        />
                    )}
                    {cancelling && (
                        <ThinkingIndicator
                            label={t("blog.agentChat.stopping")}
                        />
                    )}
                    <div ref={chatEndRef} className="h-2" />
                </div>
            )}
        </div>
    ),
);

AgentConversationTimeline.displayName = "AgentConversationTimeline";

export default AgentConversationTimeline;
