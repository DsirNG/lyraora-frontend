import { useTranslation } from "react-i18next";
import AgentComposer from "./AgentComposer";

const WorkspaceAgentWelcome = ({
    displayName,
    input,
    attachments,
    attachmentItems,
    locked,
    uploadingAttachments,
    canSend,
    isActive,
    isSending,
    isCancelling,
    fileInputRef,
    textareaRef,
    onInputChange,
    onFilesSelected,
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
            <div className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface px-3 py-1 text-micro font-medium uppercase tracking-[0.14em] text-ink-muted">
                <span
                    className="h-1.5 w-1.5 rounded-full bg-brand"
                    aria-hidden="true"
                />
                {t("workspace.agent.livingWorkspace")}
            </div>
            <div className="text-display font-semibold tracking-tight text-ink sm:text-[32px]">
                {t("workspace.agent.startWork", { name: displayName })}
            </div>
            <div className="mt-2.5 max-w-lg text-body leading-6 text-ink-muted">
                {t("workspace.agent.workHint")}
            </div>

            <div className="mt-8 w-full max-w-2xl px-2">
                <AgentComposer
                    input={input}
                    attachments={attachments}
                    attachmentItems={attachmentItems}
                    locked={locked}
                    uploadingAttachments={uploadingAttachments}
                    canSend={canSend}
                    isActive={isActive}
                    isSending={isSending}
                    isCancelling={isCancelling}
                    fileInputRef={fileInputRef}
                    textareaRef={textareaRef}
                    plugins={plugins}
                    onPluginPreview={onPluginPreview}
                    onInputChange={onInputChange}
                    onFilesSelected={onFilesSelected}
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
