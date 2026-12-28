import {
    ArrowUpRight,
    BookOpen,
    Brain,
    FilePlus2,
    FileText,
    PenLine,
    Sparkles,
    Trash2,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import Button from "@shared/ui/primitives/Button";

const WorkspaceAgentLibraryView = ({
    view,
    files,
    memories,
    locked,
    fileInputRef,
    onChoosePrompt,
    onOpenFile,
    onAskFile,
    onCorrectMemory,
    onDeleteMemory,
    onRecallMemory,
}) => {
    const { t } = useTranslation();

    if (view === "writing") {
        const starters = [
            {
                key: "writeArticle",
                icon: PenLine,
                title: t("workspace.agent.actions.writeArticle"),
                prompt: t("workspace.agent.actions.writeArticle"),
            },
            {
                key: "analyzeDocument",
                icon: FileText,
                title: t("workspace.agent.actions.analyzeDocument"),
                prompt: t("workspace.agent.actions.analyzeDocument"),
            },
            {
                key: "organizeKnowledge",
                icon: BookOpen,
                title: t("workspace.agent.actions.organizeKnowledge"),
                prompt: t("workspace.agent.actions.organizeKnowledge"),
            },
        ];

        return (
            <section className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-6 py-10 text-center sm:px-10 2xl:max-w-5xl 3xl:max-w-6xl">
                <div className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface px-3 py-1 text-micro font-medium text-ink-muted">
                    <Sparkles className="h-3.5 w-3.5 text-brand" />
                    {t("workspace.agent.nav.writingEyebrow")}
                </div>
                <div className="max-w-2xl text-display font-semibold tracking-tight text-ink sm:text-[32px]">
                    {t("workspace.agent.nav.writingTitle")}
                </div>
                <div className="mt-3 max-w-xl text-body leading-relaxed text-ink-muted">
                    {t("workspace.agent.nav.writingHint")}
                </div>
                <div className="mt-9 grid w-full gap-3.5 sm:grid-cols-3">
                    {starters.map(({ key, icon: Icon, title, prompt }) => (
                        <button
                            key={key}
                            type="button"
                            onClick={() => onChoosePrompt(prompt)}
                            className="group flex min-h-32 flex-col items-start justify-between rounded-card border border-border bg-surface-elevated p-5 text-left shadow-subtle transition-colors duration-150 hover:border-border-strong hover:bg-surface-hover/50"
                        >
                            <span className="grid h-9 w-9 place-items-center rounded-xl bg-surface-muted text-ink-secondary transition-colors group-hover:bg-brand group-hover:text-brand-contrast">
                                <Icon className="h-4 w-4" aria-hidden="true" />
                            </span>
                            <span className="mt-4 flex w-full items-center justify-between gap-2 text-body font-semibold text-ink">
                                <span>{title}</span>
                                <ArrowUpRight className="h-4 w-4 shrink-0 text-ink-faint transition-colors duration-150 group-hover:text-ink" />
                            </span>
                        </button>
                    ))}
                </div>
            </section>
        );
    }

    if (view === "documents") {
        return (
            <section className="mx-auto flex w-full max-w-7xl flex-1 flex-col overflow-y-auto px-5 pb-8 pt-2 sm:px-8 2xl:max-w-[1440px] 2xl:px-10 3xl:max-w-[1800px] 3xl:px-12">
                <div className="flex flex-wrap items-end justify-between gap-4 pb-6">
                    <div className="min-w-0">
                        <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface px-2.5 py-0.5 text-micro font-medium text-ink-muted">
                            <FileText className="h-3 w-3" />
                            {t("workspace.agent.nav.documentsEyebrow")}
                        </div>
                        <div className="flex items-center gap-2.5">
                            <div className="text-display font-semibold tracking-tight text-ink">
                                {t("workspace.agent.nav.documentsTitle")}
                            </div>
                            {files.length > 0 ? (
                                <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-micro font-medium tabular-nums text-ink-muted">
                                    {files.length}
                                </span>
                            ) : null}
                        </div>
                        <div className="mt-1 max-w-xl text-caption text-ink-muted">
                            {t("workspace.agent.nav.documentsHint")}
                        </div>
                    </div>
                    <Button
                        variant="ink"
                        size="sm"
                        icon={FilePlus2}
                        disabled={locked}
                        onClick={() => fileInputRef.current?.click()}
                        className="rounded-full px-4"
                    >
                        {t("workspace.agent.nav.addDocument")}
                    </Button>
                </div>

                {files.length ? (
                    <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3 3xl:grid-cols-4">
                        {files.map((file) => (
                            <article
                                key={file.url}
                                className="group flex min-w-0 items-center gap-3.5 rounded-card border border-border bg-surface-elevated p-4 shadow-subtle transition-colors hover:border-border-strong"
                            >
                                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface-muted text-ink-secondary">
                                    <FileText className="h-5 w-5" />
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-body font-medium text-ink">
                                        {file.name}
                                    </span>
                                    <span className="mt-0.5 block truncate text-micro text-ink-muted">
                                        {file.contentType ||
                                            t("workspace.agent.nav.conversationFile")}
                                    </span>
                                </span>
                                <div className="flex shrink-0 items-center gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => onOpenFile(file)}
                                        aria-label={`${t("workspace.agent.openFile")}: ${file.name}`}
                                        className="grid h-8 w-8 place-items-center rounded-full text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
                                    >
                                        <ArrowUpRight className="h-4 w-4" />
                                    </button>
                                    <Button
                                        variant="outline"
                                        size="xs"
                                        disabled={locked}
                                        onClick={() => onAskFile(file)}
                                        className="rounded-full px-3"
                                    >
                                        {t("workspace.agent.askFile")}
                                    </Button>
                                </div>
                            </article>
                        ))}
                    </div>
                ) : (
                    <button
                        type="button"
                        disabled={locked}
                        onClick={() => fileInputRef.current?.click()}
                        className="flex min-h-60 flex-col items-center justify-center rounded-panel border border-dashed border-border-strong bg-surface/40 px-6 text-center transition-colors hover:bg-surface-hover/50 disabled:opacity-50"
                    >
                        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-surface-muted text-ink-secondary">
                            <FilePlus2 className="h-5 w-5" />
                        </span>
                        <span className="mt-4 text-body font-semibold text-ink">
                            {t("workspace.agent.nav.emptyDocuments")}
                        </span>
                        <span className="mt-1.5 max-w-sm text-caption leading-5 text-ink-muted">
                            {t("workspace.agent.nav.documentsHint")}
                        </span>
                    </button>
                )}
            </section>
        );
    }

    return (
        <section className="mx-auto flex w-full max-w-7xl flex-1 flex-col overflow-y-auto px-5 pb-8 pt-2 sm:px-8 2xl:max-w-[1440px] 2xl:px-10 3xl:max-w-[1800px] 3xl:px-12">
            <div className="flex flex-wrap items-end justify-between gap-4 pb-6">
                <div className="min-w-0">
                    <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface px-2.5 py-0.5 text-micro font-medium text-ink-muted">
                        <Brain className="h-3 w-3" />
                        {t("workspace.agent.nav.memoryEyebrow")}
                    </div>
                    <div className="flex items-center gap-2.5">
                        <div className="text-display font-semibold tracking-tight text-ink">
                            {t("workspace.agent.nav.memoryTitle")}
                        </div>
                        {memories.length > 0 ? (
                            <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-micro font-medium tabular-nums text-ink-muted">
                                {memories.length}
                            </span>
                        ) : null}
                    </div>
                    <div className="mt-1 max-w-xl text-caption text-ink-muted">
                        {t("workspace.agent.memorySourceHint")}
                    </div>
                </div>
                <Button
                    variant="outline"
                    size="sm"
                    icon={Brain}
                    disabled={locked}
                    onClick={onRecallMemory}
                    className="rounded-full px-4"
                >
                    {t("workspace.agent.nav.recallMemory")}
                </Button>
            </div>

            {memories.length ? (
                <div className="grid gap-3.5 sm:grid-cols-2">
                    {memories.map((memory) => (
                        <article
                            key={memory.memoryKey}
                            className="flex flex-col justify-between gap-4 rounded-card border border-border bg-surface-elevated p-5 shadow-subtle transition-colors hover:border-border-strong"
                        >
                            <div className="min-w-0">
                                <div className="flex items-start justify-between gap-3">
                                    <span className="inline-flex rounded-md bg-surface-muted px-2 py-0.5 font-mono text-micro font-medium text-ink-secondary">
                                        {memory.memoryKey}
                                    </span>
                                    <div className="flex shrink-0 items-center gap-1">
                                        <Button
                                            variant="ghost"
                                            size="xs"
                                            disabled={locked}
                                            onClick={() =>
                                                onCorrectMemory(memory)
                                            }
                                            className="rounded-full"
                                        >
                                            {t("blog.edit")}
                                        </Button>
                                        <button
                                            type="button"
                                            disabled={locked}
                                            onClick={() =>
                                                onDeleteMemory(memory)
                                            }
                                            aria-label={`${t("common.delete")}: ${memory.memoryKey}`}
                                            className="grid h-7 w-7 place-items-center rounded-full text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger-fg disabled:opacity-50"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                </div>
                                <div className="mt-3 whitespace-pre-wrap text-body leading-relaxed text-ink">
                                    {memory.content}
                                </div>
                            </div>
                            {memory.updatedAt ? (
                                <div className="text-micro tabular-nums text-ink-faint">
                                    {memory.updatedAt}
                                </div>
                            ) : null}
                        </article>
                    ))}
                </div>
            ) : (
                <div className="flex min-h-60 flex-col items-center justify-center rounded-panel border border-dashed border-border-strong bg-surface/40 px-6 text-center">
                    <span className="grid h-12 w-12 place-items-center rounded-2xl bg-surface-muted text-ink-secondary">
                        <Brain className="h-5 w-5" />
                    </span>
                    <div className="mt-4 text-body font-semibold text-ink">
                        {t("workspace.agent.nav.emptyMemory")}
                    </div>
                    <div className="mt-1.5 max-w-md text-caption leading-5 text-ink-muted">
                        {t("workspace.agent.nav.memoryHint")}
                    </div>
                    <Button
                        variant="ink"
                        size="sm"
                        disabled={locked}
                        onClick={onRecallMemory}
                        className="mt-5 rounded-full px-5"
                    >
                        {t("workspace.agent.nav.recallMemory")}
                    </Button>
                </div>
            )}
        </section>
    );
};

export default WorkspaceAgentLibraryView;
