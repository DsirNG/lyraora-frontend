import { useTranslation } from "react-i18next";
import AgentComposer from "./AgentComposer";

const WorkspaceAgentWelcome = ({
    displayName,
    references,
    onRemoveReference,
    input,
    attachments,
    attachmentItems,
    locked,
    uploadingAttachments,
    canSend,
    isActive,
    isPaused,
    canSteer,
    isSending,
    isCancelling,
    fileInputRef,
    textareaRef,
    onInputChange,
    onFilesSelected,
    textActions,
    onRemoveAttachment,
    onRetryAttachment,
    onSubmit,
    onCancel,
    approvalMode,
    onChangeApprovalMode,
    availableModels,
    selectedModel,
    onChangeModel,
    plugins,
    onPluginPreview,
}) => {
    const { t } = useTranslation();

    return (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-4 pb-12 pt-4 text-center">
            <div className="text-display font-semibold tracking-tight text-ink sm:text-[32px]">
                {t("workspace.agent.startWork", { name: displayName })}
            </div>
            <div className="mt-2.5 max-w-lg text-body leading-6 text-ink-muted">
                {t("workspace.agent.workHint")}
            </div>

            <div className="mt-8 w-full max-w-2xl px-2">
                <AgentComposer
                    input={input}
                    references={references}
                    onRemoveReference={onRemoveReference}
                    attachments={attachments}
                    attachmentItems={attachmentItems}
                    locked={locked}
                    uploadingAttachments={uploadingAttachments}
                    canSend={canSend}
                    isActive={isActive}
                    isPaused={isPaused}
                    canSteer={canSteer}
                    isSending={isSending}
                    isCancelling={isCancelling}
                    fileInputRef={fileInputRef}
                    textareaRef={textareaRef}
                    plugins={plugins}
                    onPluginPreview={onPluginPreview}
                    onInputChange={onInputChange}
                    onFilesSelected={onFilesSelected}
                    textActions={textActions}
                    onRemoveAttachment={onRemoveAttachment}
                    onRetryAttachment={onRetryAttachment}
                    onSubmit={onSubmit}
                    onCancel={onCancel}
                    approvalMode={approvalMode}
                    onChangeApprovalMode={onChangeApprovalMode}
                    availableModels={availableModels}
                    selectedModel={selectedModel}
                    onChangeModel={onChangeModel}
                    t={t}
                />
            </div>
        </div>
    );
};

export default WorkspaceAgentWelcome;
