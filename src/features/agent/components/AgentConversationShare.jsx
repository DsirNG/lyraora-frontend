import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Copy, Share2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { isRequestCancelled } from "@api";
import Button from "@shared/ui/primitives/Button";
import { useToast } from "@shared/hooks/useToast";
import { agentConversationService } from "../services/agentConversationService";

export default function AgentConversationShare({ conversationId }) {
    const { t } = useTranslation();
    const toast = useToast();
    const id = useId();
    const trigger = useRef(null);
    const panel = useRef(null);
    const request = useRef(null);
    const copyLock = useRef(false);
    const [open, setOpen] = useState(false);
    const [link, setLink] = useState("");
    const [pending, setPending] = useState(false);
    const [copying, setCopying] = useState(false);
    const [position, setPosition] = useState(null);

    useEffect(() => () => request.current?.abort(), []);

    function close(restoreFocus = false) {
        setOpen(false);
        if (restoreFocus) trigger.current?.focus();
    }

    useLayoutEffect(() => {
        if (!open) return;
        function layout() {
            const anchor = trigger.current.getBoundingClientRect();
            const width = Math.min(360, window.innerWidth - 32);
            setPosition({
                width,
                left: Math.max(
                    16,
                    Math.min(
                        anchor.right - width,
                        window.innerWidth - width - 16,
                    ),
                ),
                top: Math.max(
                    16,
                    Math.min(
                        anchor.bottom + 8,
                        window.innerHeight - panel.current.offsetHeight - 16,
                    ),
                ),
            });
        }
        function outside(event) {
            if (
                !trigger.current?.contains(event.target) &&
                !panel.current?.contains(event.target)
            )
                close();
        }
        function keyboard(event) {
            if (event.key === "Escape") {
                event.preventDefault();
                close(true);
            } else if (event.key === "Tab") {
                const items = [
                    ...panel.current.querySelectorAll(
                        "button:not(:disabled), input",
                    ),
                ];
                if (event.shiftKey && document.activeElement === items[0]) {
                    event.preventDefault();
                    items.at(-1)?.focus();
                } else if (
                    !event.shiftKey &&
                    document.activeElement === items.at(-1)
                ) {
                    event.preventDefault();
                    items[0]?.focus();
                }
            }
        }
        layout();
        const focusFrame = requestAnimationFrame(() => {
            panel.current?.querySelector("button")?.focus();
        });
        document.addEventListener("pointerdown", outside);
        document.addEventListener("keydown", keyboard);
        window.addEventListener("resize", layout);
        return () => {
            cancelAnimationFrame(focusFrame);
            document.removeEventListener("pointerdown", outside);
            document.removeEventListener("keydown", keyboard);
            window.removeEventListener("resize", layout);
        };
    }, [open, link]);

    async function generate() {
        if (request.current) return;
        const controller = new AbortController();
        request.current = controller;
        setPending(true);
        try {
            const token = await agentConversationService.enableShare(
                conversationId,
                { signal: controller.signal },
            );
            if (controller.signal.aborted) return;
            if (typeof token !== "string" || !token.trim()) throw new Error();
            setLink(
                new URL(
                    `/share/${encodeURIComponent(token)}`,
                    window.location.origin,
                ).href,
            );
        } catch (error) {
            if (!controller.signal.aborted && !isRequestCancelled(error))
                toast.error(t("blog.agentChat.shareFailed"));
        } finally {
            if (request.current === controller) request.current = null;
            if (!controller.signal.aborted) setPending(false);
        }
    }

    async function copy() {
        if (!link || copyLock.current) return;
        copyLock.current = true;
        setCopying(true);
        try {
            await navigator.clipboard.writeText(link);
            toast.success(t("blog.agentChat.copied"));
        } catch {
            toast.error(t("blog.agentChat.shareCopyFailed"));
        } finally {
            copyLock.current = false;
            setCopying(false);
        }
    }

    return (
        <>
            <Button
                ref={trigger}
                variant="ghost"
                size="sm"
                icon={Share2}
                aria-label={t("blog.agentChat.share")}
                title={t("blog.agentChat.share")}
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-controls={open ? id : undefined}
                onClick={() => {
                    if (open) close();
                    else {
                        setOpen(true);
                        if (!link) void generate();
                    }
                }}
            />
            {open &&
                createPortal(
                    <section
                        ref={panel}
                        id={id}
                        role="dialog"
                        aria-labelledby={`${id}-title`}
                        style={{
                            ...position,
                            visibility: position ? "visible" : "hidden",
                        }}
                        className="fixed z-[1000] max-h-[calc(100dvh-32px)] overflow-y-auto rounded-card border border-border bg-surface-elevated p-4 text-ink shadow-float"
                    >
                        <div className="mb-2 flex items-center justify-between gap-3">
                            <h2
                                id={`${id}-title`}
                                className="text-body font-semibold"
                            >
                                {t("blog.agentChat.shareLinkTitle")}
                            </h2>
                            <Button
                                variant="ghost"
                                size="xs"
                                icon={X}
                                aria-label={t("common.close")}
                                onClick={() => close(true)}
                            />
                        </div>
                        <p className="mb-4 text-caption text-ink-muted">
                            {t("blog.agentChat.shareLinkHint")}
                        </p>
                        {link && (
                            <input
                                readOnly
                                value={link}
                                aria-label={t("blog.agentChat.shareLinkTitle")}
                                onFocus={(event) => event.target.select()}
                                className="mb-3 w-full min-w-0 rounded-control border border-border bg-canvas px-3 py-2 text-caption text-ink"
                            />
                        )}
                        <Button
                            block
                            size="sm"
                            icon={link ? Copy : Share2}
                            loading={pending || copying}
                            onClick={link ? copy : generate}
                        >
                            {t(
                                pending
                                    ? "blog.agentChat.shareGenerating"
                                    : link
                                      ? "blog.agentChat.copyShareLink"
                                      : "blog.agentChat.share",
                            )}
                        </Button>
                    </section>,
                    document.body,
                )}
        </>
    );
}
