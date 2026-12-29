import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Bot, Copy, Download, FileText, UserRound } from "lucide-react";
import Button from "@shared/ui/primitives/Button";
import Modal from "@shared/ui/overlays/Modal";
import { useToast } from "@shared/hooks/useToast";

const parse = value => {
    try { return JSON.parse(value); } catch { return null; }
};
const textOf = value => typeof value === "string" ? value : value == null ? "" : JSON.stringify(value, null, 2);
const markdownComponents = {
    // Support inspection never loads remote images or executes embedded HTML.
    img: ({ alt }) => <span className="break-words text-caption text-ink-muted">{alt}</span>,
    a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
    table: ({ children }) => <div className="max-w-full overflow-x-auto"><table>{children}</table></div>,
    pre: ({ children }) => <pre className="max-w-full overflow-x-auto">{children}</pre>,
};

function MessageBody({ row, text, t }) {
    const payload = parse(text);
    if (row.role === "assistant" && row.kind === "commentary" && typeof payload?.message === "string") {
        return <p className="whitespace-pre-wrap break-words text-body text-ink-secondary">{payload.message}</p>;
    }
    if (row.role === "assistant" && row.kind === "plan" && Array.isArray(payload)) {
        return <details className="rounded-xl border border-border-subtle p-3">
            <summary className="cursor-pointer text-caption text-ink-secondary">{t("conversationDiagnostics.plan")}</summary>
            <ul className="mt-3 space-y-3">{payload.map((step, index) => <li key={index} className="break-words text-caption">
                <span className="text-ink">{textOf(step?.title)}</span>
                <span className="ml-2 text-ink-muted">{["PENDING", "IN_PROGRESS", "DONE"].includes(step?.status) ? t(`conversationDiagnostics.planStatuses.${step.status}`) : textOf(step?.status)}</span>
                {step?.note && <p className="mt-1 text-ink-secondary">{textOf(step.note)}</p>}
            </li>)}</ul>
        </details>;
    }
    if (row.role === "assistant" && row.kind === "artifact" && payload && typeof payload === "object" && !Array.isArray(payload)) {
        return <div className="rounded-xl border border-border-subtle p-3">
            <div className="flex items-center gap-2 text-body font-medium text-ink"><FileText className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="min-w-0 break-words">{textOf(payload.name) || t("conversationDiagnostics.artifact")}</span></div>
            <p className="mt-1 text-caption text-ink-muted">{t("conversationDiagnostics.artifactNotice")}</p>
        </div>;
    }
    if (row.role === "assistant" && (!row.kind || ["answer", "message"].includes(row.kind))) {
        return <div className="prose prose-sm max-w-none break-words text-ink dark:prose-invert prose-pre:max-w-full">
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents} skipHtml>{text}</ReactMarkdown>
        </div>;
    }
    return <pre className="whitespace-pre-wrap break-words font-sans text-body leading-6 text-ink [tab-size:4]">{text}</pre>;
}

function ConversationMessage({ row, conversationId }) {
    const { t } = useTranslation();
    const toast = useToast();
    const text = textOf(row.content);
    const isUser = row.role === "user";
    const long = text.length > 800 || text.split("\n").length > 12;
    const [expanded, setExpanded] = useState(false);
    const [sourceOpen, setSourceOpen] = useState(false);
    const [copying, setCopying] = useState(false);
    const copyLock = useRef(false);
    const mounted = useRef(false);
    const sourceRef = useRef(null);
    const bodyId = useId();
    useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
    const copy = async () => {
        if (copyLock.current) return;
        copyLock.current = true;
        setCopying(true);
        try {
            await navigator.clipboard.writeText(text);
            if (mounted.current) toast.success(t("conversationDiagnostics.copied"));
        } catch {
            if (mounted.current) {
                setSourceOpen(true);
                toast.error(t("conversationDiagnostics.copyFailed"));
            }
        } finally {
            copyLock.current = false;
            if (mounted.current) setCopying(false);
        }
    };
    const download = () => {
        const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = `conversation-${conversationId}-message-${row.id}.txt`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    const role = ["user", "assistant", "system", "tool"].includes(row.role) ? t(`conversationDiagnostics.roles.${row.role}`) : row.role;
    const attachments = parse(row.attachments_json);
    return <article aria-label={t("conversationDiagnostics.messageLabel", { role, id: row.id })} className={`flex min-w-0 ${isUser ? "justify-end" : "justify-start"}`}>
        <div className={`min-w-0 ${isUser ? "w-full sm:max-w-[85%]" : "w-full"}`}>
            <div className={`mb-2 flex flex-wrap items-center gap-2 text-micro text-ink-muted ${isUser ? "justify-end" : ""}`}>
                {isUser ? <UserRound className="h-4 w-4" aria-hidden="true" /> : <Bot className="h-4 w-4" aria-hidden="true" />}
                <span className="font-medium text-ink-secondary">{role}</span><span>#{row.id}</span>
                {row.runVersion != null && <span>{t("conversationDiagnostics.run", { version: row.runVersion })}</span>}
                {row.createdAt && <time dateTime={row.createdAt} className="break-all">{row.createdAt}</time>}
            </div>
            <div className={isUser ? "rounded-2xl rounded-tr-sm bg-surface-muted px-4 py-3 sm:px-5" : "py-1"}>
                {Boolean(row.truncated) && <p className="mb-2 text-caption text-warning-fg">{t("conversationDiagnostics.truncated")}</p>}
                <div id={bodyId} className={long && !expanded ? "max-h-48 overflow-hidden [overflow-wrap:anywhere]" : "[overflow-wrap:anywhere]"}>
                    {text ? <MessageBody row={row} text={text} t={t} /> : <p className="text-caption text-ink-muted">{t("conversationDiagnostics.noText")}</p>}
                </div>
                {long && <Button variant="ghost" size="xs" className="mt-2" aria-expanded={expanded} aria-controls={bodyId} onClick={() => setExpanded(value => !value)}>{t(`conversationDiagnostics.${expanded ? "collapseMessage" : "expandMessage"}`)}</Button>}
                {Array.isArray(attachments) && attachments.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{attachments.map((attachment, index) => <span key={index} className="max-w-full break-words rounded-lg border border-border px-2 py-1 text-caption text-ink-secondary">{textOf(attachment?.name) || t("conversationDiagnostics.attachment")}</span>)}</div>}
            </div>
            <div className={`mt-2 flex flex-wrap items-center gap-1 ${isUser ? "justify-end" : ""}`}>
                <Button size="xs" variant="ghost" icon={Copy} disabled={!text} loading={copying} onClick={copy}>{t(`conversationDiagnostics.${isUser ? "copyInput" : "copyMessage"}`)}</Button>
                <Button size="xs" variant="ghost" disabled={!text} onClick={() => setSourceOpen(true)}>{t("conversationDiagnostics.viewSource")}</Button>
                <span className="px-2 text-micro text-ink-faint">{t("conversationDiagnostics.characterCount", { count: text.length })}</span>
            </div>
        </div>
        <Modal isOpen={sourceOpen} onClose={() => setSourceOpen(false)} title={t("conversationDiagnostics.sourceTitle", { id: row.id })} width="max-w-4xl" height={640} bodyScrollable={false}
            footer={<div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => sourceRef.current?.select()}>{t("conversationDiagnostics.selectSource")}</Button><Button size="sm" variant="outline" icon={Download} onClick={download}>{t("conversationDiagnostics.downloadSource")}</Button><Button size="sm" icon={Copy} loading={copying} onClick={copy}>{t("conversationDiagnostics.copyMessage")}</Button></div>}>
            <div className="flex h-full min-h-0 flex-col gap-3">
                <p className="shrink-0 text-caption text-ink-muted">{t("conversationDiagnostics.sourceNotice")}</p>
                {Boolean(row.truncated) && <p className="shrink-0 text-caption text-warning-fg">{t("conversationDiagnostics.truncated")}</p>}
                <textarea ref={sourceRef} aria-label={t("conversationDiagnostics.sourceText")} readOnly wrap="off" value={text} className="min-h-0 w-full flex-1 resize-none overflow-auto rounded-lg border border-border bg-canvas p-3 font-mono text-caption leading-6 text-ink outline-offset-2 [tab-size:4]" />
            </div>
        </Modal>
    </article>;
}

export default function AdminConversationMessages({ records, conversationId }) {
    return <div className="mx-auto w-full min-w-0 max-w-4xl space-y-8 py-4">
        {records.map(row => <ConversationMessage key={`${conversationId}-${row.id}`} row={row} conversationId={conversationId} />)}
    </div>;
}
