import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { isRequestCancelled } from "@api";
import { useToast } from "@shared/hooks/useToast";
import Modal from "@shared/ui/overlays/Modal";
import Button from "@shared/ui/primitives/Button";
import { agentConversationService } from "../services/agentConversationService";

export default function AgentContextDialog({
    conversationId,
    locked,
    onCompacted,
    onClose,
}) {
    const { t } = useTranslation();
    const toast = useToast();
    const request = useRef(null);
    const [context, setContext] = useState(null);
    const [pending, setPending] = useState("read");
    const load = useCallback(
        async (compact = false) => {
            if (request.current) return;
            const controller = new AbortController();
            request.current = controller;
            setPending(compact ? "write" : "read");
            try {
                const operation = compact
                    ? agentConversationService.compactContext
                    : agentConversationService.getContext;
                const data = await operation(conversationId, {
                    signal: controller.signal,
                });
                if (controller.signal.aborted) return;
                setContext(data);
                if (data.compacted) {
                    toast.success(t("workspace.agent.context.done"));
                    onCompacted?.();
                }
            } catch (error) {
                if (!controller.signal.aborted && !isRequestCancelled(error)) {
                    toast.error(
                        error.message || t("workspace.agent.context.error"),
                    );
                }
            } finally {
                if (request.current === controller) {
                    request.current = null;
                    setPending(null);
                }
            }
        },
        [conversationId, onCompacted, t, toast],
    );
    useEffect(() => {
        void load();
        return () => {
            request.current?.abort();
            request.current = null;
        };
    }, [load]);

    const usage = context?.usage;
    const busy = locked || context?.busy;
    const writing = pending === "write";
    return (
        <Modal
            isOpen
            onClose={writing ? undefined : onClose}
            title={t("workspace.agent.context.title")}
            width="max-w-lg"
            height={520}
            hideCloseButton={writing}
            closeOnOutsideClick={!writing}
            footer={
                <div className="flex flex-wrap justify-end gap-2">
                    <Button
                        variant="ghost"
                        size="sm"
                        loading={pending === "read"}
                        disabled={writing}
                        onClick={() => load()}
                    >
                        {t("common.refresh")}
                    </Button>
                    <Button
                        size="sm"
                        loading={writing}
                        disabled={Boolean(
                            pending || busy || !context?.canCompact,
                        )}
                        onClick={() => load(true)}
                    >
                        {t("workspace.agent.context.compact")}
                    </Button>
                </div>
            }
        >
            {context ? (
                <div className="space-y-4 text-caption leading-6 text-ink-secondary">
                    <section className="rounded-xl bg-surface-muted p-4">
                        <h3 className="font-medium text-ink">
                            {t("workspace.agent.context.last")}
                        </h3>
                        {usage ? (
                            <dl className="mt-2 grid grid-cols-2 gap-3">
                                {Object.entries({
                                    actual: t("workspace.agent.context.actual"),
                                    estimated: t(
                                        "workspace.agent.context.estimated",
                                    ),
                                    window: t("workspace.agent.context.window"),
                                    output: t("workspace.agent.context.output"),
                                }).map(([key, label]) => (
                                    <div key={key}>
                                        <dt className="text-ink-muted">
                                            {label}
                                        </dt>
                                        <dd className="font-medium tabular-nums text-ink">
                                            {usage[key]?.toLocaleString() ??
                                                "—"}
                                        </dd>
                                    </div>
                                ))}
                            </dl>
                        ) : (
                            <p>{t("workspace.agent.context.noUsage")}</p>
                        )}
                    </section>
                    <section>
                        <h3 className="mb-1 font-medium text-ink">
                            {t("workspace.agent.context.summary")}
                        </h3>
                        <p className="whitespace-pre-wrap break-words">
                            {context.summary ||
                                t("workspace.agent.context.empty")}
                        </p>
                    </section>
                    <p className="text-ink-muted">
                        {busy
                            ? t("workspace.agent.context.busy")
                            : context.canCompact
                              ? t("workspace.agent.context.hint")
                              : t("workspace.agent.context.short")}
                    </p>
                </div>
            ) : pending ? (
                <p role="status">{t("common.loading")}</p>
            ) : null}
        </Modal>
    );
}
