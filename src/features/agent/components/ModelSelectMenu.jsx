import "./ModelSelectMenu.css";
import { defaultEffort, effortLevels, readEffort, saveEffort, subscribeEffort } from "../utils/reasoningEffort";
import { useLayoutEffect, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Check, ChevronLeft, ChevronRight, RotateCcw, Sparkles } from "lucide-react";

function detectModelBrand(modelId = "") {
    const m = String(modelId).trim().toLowerCase();
    if (/(^|[-_/])(gpt|o1|o3|o4|codex|chatgpt|openai)/.test(m)) return "openai";
    if (m.includes("claude") || m.includes("anthropic")) return "claude";
    if (m.includes("gemini")) return "gemini";
    if (m.includes("deepseek")) return "deepseek";
    if (m.includes("grok")) return "grok";
    if (m.includes("qwen")) return "qwen";
    if (m.includes("glm")) return "glm";
    if (m.includes("kimi") || /^k\d/.test(m)) return "kimi";
    if (m.includes("minimax")) return "minimax";
    return "default";
}

function ModelBrandIcon({ model, className = "h-4 w-4 shrink-0" }) {
    const brand = detectModelBrand(model);
    if (brand === "openai") {
        return (
            <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
                <path d="M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z" />
            </svg>
        );
    }
    if (brand === "claude") {
        return (
            <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
                <path d="M12 2.5l1.6 6.2 5.4-3.4-3.4 5.4 6.2 1.6-6.2 1.6 3.4 5.4-5.4-3.4-1.6 6.2-1.6-6.2-5.4 3.4 3.4-5.4-6.2-1.6 6.2-1.6-3.4-5.4 5.4 3.4z" />
            </svg>
        );
    }
    if (brand === "gemini") {
        return (
            <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
                <path d="M12 2c.6 5.2 4.8 9.4 10 10-5.2.6-9.4 4.8-10 10-.6-5.2-4.8-9.4-10-10 5.2-.6 9.4-4.8 10-10z" />
            </svg>
        );
    }
    if (brand === "grok") {
        return (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
                <circle cx="12" cy="12" r="8.5" />
                <path d="M6.5 17.5L17.5 6.5" />
            </svg>
        );
    }
    if (brand === "deepseek") {
        return (
            <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
                <path d="M20.5 11.2c-.8-3.8-4.2-6.7-8.3-6.7-4.7 0-8.5 3.8-8.5 8.5 0 3.7 2.4 6.9 5.8 8 .7.2 1.3-.3 1.3-1v-2c-1.8.4-2.5-.8-2.8-1.4-.3-.6-.9-1.1-1.4-1.2-.3-.1-.5-.4 0-.4.9 0 1.6.6 2 1.2.8 1.2 1.9.9 2.5.7.1-.6.4-1.1.8-1.4-2.4-.3-4.3-1.5-4.3-4.6 0-1 .4-1.9 1-2.5.8-.7 2-.5 3.1.2.9-.2 1.9-.2 2.8 0 1.1-.7 2.3-.9 3.1-.2.6.6 1 1.5 1 2.5 0 3.1-1.9 4.3-4.3 4.6.5.4.8 1.1.8 2v2.4c0 .7.6 1.2 1.3 1 3.5-1.1 6-4.4 6-8.3 0-.5-.1-1-.2-1.4z" />
            </svg>
        );
    }
    return <Sparkles className={className} aria-hidden="true" />;
}

/**
 * Compact pill + upward popover in the chat composer for choosing the AI chat model
 * from the admin-configured selectable models list.
 */
function modelLabel(item) {
    const label = item?.label || item?.model || "";
    return label.replace(/^gpt-(\d+(?:\.\d+)?)-([a-z]+)$/i,
        (_, version, name) => "GPT-" + version + " " + name[0].toUpperCase() + name.slice(1));
}

export default function ModelSelectMenu({
    models = [],
    value = "",
    onChange,
    disabled = false,
    t,
}) {
    const active = models.find(item => item.model === value) ||
        models.find(item => item.isDefault) || models[0];
    const levels = effortLevels(active);
    const adjustable = levels.length > 1;
    const effort = useSyncExternalStore(subscribeEffort, () => readEffort(active?.model, active),
        () => defaultEffort(levels));
    const [view, setView] = useState(null);
    const [draftEffort, setDraftEffort] = useState(null);
    const draggingRef = useRef(false);
    const draftRef = useRef(null);
    const rootRef = useRef(null);
    const trigger = useRef(null);
    const panel = useRef(null);
    const open = !disabled && view !== null;
    const picking = !adjustable || view === "models";
    const activeEffort = open ? (draftEffort ?? effort) : effort;
    const effortLabel = effort ? t("blog.agentChat.effort." + effort) : "";
    const activeEffortLabel = activeEffort ? t("blog.agentChat.effort." + activeEffort) : "";
    const index = levels.indexOf(activeEffort);

    function chooseEffort(next) {
        draftRef.current = null;
        setDraftEffort(null);
        saveEffort(active, next);
    }

    function commitDraft() {
        const pending = draftRef.current;
        draggingRef.current = false;
        draftRef.current = null;
        setDraftEffort(null);
        if (pending && levels.includes(pending)) {
            saveEffort(active, pending);
        }
    }

    function close() {
        draggingRef.current = false;
        draftRef.current = null;
        setDraftEffort(null);
        setView(null);
        trigger.current?.focus({ preventScroll: true });
    }

    useLayoutEffect(() => {
        const popover = panel.current;
        const anchor = rootRef.current;
        if (!open || !popover || !anchor) return;

        function fit() {
            const { top, right, bottom } = anchor.getBoundingClientRect();
            const below = window.innerHeight - bottom;
            const down = top < popover.scrollHeight + 20 && below > top;
            popover.style.bottom = down ? "auto" : "calc(100% + 6px)";
            popover.style.top = down ? "calc(100% + 6px)" : "auto";
            popover.style.maxHeight = Math.max(0, (down ? below : top) - 16) + "px";
            popover.style.right = Math.min(0, right - popover.offsetWidth - 12) + "px";
        }
        fit();
        const target = popover.querySelector(picking ? '[aria-selected="true"]' : 'input');
        target?.focus({ preventScroll: true });
        if (picking) target?.scrollIntoView?.({ block: "nearest" });
        window.addEventListener("resize", fit);
        return () => window.removeEventListener("resize", fit);
    }, [open, picking, models.length]);

    useEffect(() => {
        if (!open) return;
        function dismiss(event) {
            if (!rootRef.current?.contains(event.target)) {
                draggingRef.current = false;
                draftRef.current = null;
                setDraftEffort(null);
                setView(null);
            }
        }
        function dismissOnScroll(event) {
            if (panel.current?.contains(event.target)) return;
            draggingRef.current = false;
            draftRef.current = null;
            setDraftEffort(null);
            setView(null);
        }
        document.addEventListener("pointerdown", dismiss);
        document.addEventListener("focusin", dismiss);
        window.addEventListener("scroll", dismissOnScroll, true);
        return () => {
            document.removeEventListener("pointerdown", dismiss);
            document.removeEventListener("focusin", dismiss);
            window.removeEventListener("scroll", dismissOnScroll, true);
        };
    }, [open]);

    if (!active) return null;
    const activeLabel = modelLabel(active);

    return (
        <div ref={rootRef} className="agent-effort relative min-w-0" data-effort={activeEffort || "none"}
            onKeyDown={event => {
                if (!open || event.key !== "Escape") return;
                event.stopPropagation();
                if (picking && adjustable) setView("effort");
                else close();
            }}>
            <button
                ref={trigger}
                type="button"
                disabled={disabled}
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-label={t("blog.agentChat.selectModel")}
                title={effortLabel ? activeLabel + " · " + effortLabel : activeLabel}
                onClick={() => setView(open ? null : "effort")}
                className="flex h-9 w-full max-w-60 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-caption font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink aria-expanded:bg-surface-hover aria-expanded:text-ink disabled:cursor-not-allowed disabled:opacity-50 md:h-8"
            >
                <ModelBrandIcon model={active.model} />
                <span className="truncate">{activeLabel}</span>
                {effortLabel && <span className="hidden shrink-0 text-ink-secondary sm:inline">{effortLabel}</span>}
            </button>

            {open && (
                <div ref={panel} role="dialog" aria-label={picking ? t("blog.agentChat.selectModelTitle") : t("blog.agentChat.effort.title")}
                    className="absolute right-0 z-40 w-64 max-w-[calc(100vw-24px)] overflow-y-auto overscroll-contain rounded-[17px] bg-surface-elevated shadow-float">
                    {!picking ? (
                        <div className="px-3 pt-2.5 pb-2">
                            <div className="relative flex flex-col items-center px-5">
                                <span className="text-sm leading-5 font-medium text-[var(--effort-label)]">{activeEffortLabel}</span>
                                <button type="button" aria-label={t("blog.agentChat.selectModelTitle")}
                                    onClick={() => setView("models")}
                                    className="flex max-w-full cursor-pointer items-center rounded-md text-caption leading-4 text-ink-secondary hover:text-ink">
                                    <span className="truncate">{activeLabel}</span>
                                    <ChevronRight aria-hidden="true" className="size-3 shrink-0" />
                                </button>
                                <button type="button" onClick={() => chooseEffort(defaultEffort(levels))}
                                    aria-label={t("blog.agentChat.effort.reset")} title={t("blog.agentChat.effort.reset")}
                                    className="absolute -top-1.5 -right-2 grid size-7 cursor-pointer place-items-center rounded-full text-ink-secondary hover:bg-surface-hover hover:text-ink">
                                    <RotateCcw className="size-3.5" aria-hidden="true" />
                                </button>
                            </div>
                            <div className="agent-effort-slider" style={{ "--progress": (100 * index / (levels.length - 1)) + "%" }}>
                                <div className="agent-effort-track" aria-hidden="true">
                                    <div className="agent-effort-rail">
                                        <div className="agent-effort-fill">
                                            <span className="agent-effort-particles" />
                                            <span className="agent-effort-particles agent-effort-particles-fast" />
                                        </div>
                                    </div>
                                    {levels.map((level, i) => <i key={level} className={i < index ? "passed" : ""} />)}
                                    <span className="agent-effort-knob" />
                                </div>
                                <input type="range" min="0" max={levels.length - 1} step="1"
                                    aria-label={t("blog.agentChat.effort.title")} aria-valuetext={activeEffortLabel}
                                    value={index}
                                    onPointerDown={() => {
                                        draggingRef.current = true;
                                        window.addEventListener("pointerup", commitDraft, { once: true });
                                        window.addEventListener("pointercancel", commitDraft, { once: true });
                                    }}
                                    onPointerUp={commitDraft}
                                    onPointerCancel={commitDraft}
                                    onChange={event => {
                                        const next = levels[event.target.valueAsNumber];
                                        if (draggingRef.current) {
                                            draftRef.current = next;
                                            setDraftEffort(next);
                                            return;
                                        }
                                        chooseEffort(next);
                                    }} />
                            </div>
                            {activeEffort === "ultra" && (
                                <div className="mt-1 text-left text-caption text-ink-muted">
                                    {t("blog.agentChat.effort.ultraHint")}
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="p-1.5">
                            {adjustable && <button type="button" aria-label={t("blog.agentChat.effort.back")}
                                className="flex w-full cursor-pointer items-center gap-1 rounded-xl p-2 text-caption text-ink-muted hover:bg-surface-hover"
                                onClick={() => setView("effort")}>
                                <ChevronLeft className="size-4" aria-hidden="true" />{activeEffortLabel}
                            </button>}
                            <div role="listbox" aria-label={t("blog.agentChat.selectModelTitle")}
                                className="max-h-[min(16rem,42dvh)] overflow-y-auto"
                                onKeyDown={event => {
                                    const options = Array.from(event.currentTarget.children);
                                    const current = options.indexOf(event.target);
                                    const next = { ArrowDown: current + 1, ArrowUp: current - 1, Home: 0, End: options.length - 1 }[event.key];
                                    if (typeof next !== "number") return;
                                    event.preventDefault();
                                    options.at(next % options.length)?.focus();
                                }}>
                                {models.map((item) => {
                                    const selected = item.model === active?.model;
                                    return (
                                        <button
                                            key={item.model}
                                            type="button"
                                            role="option"
                                            tabIndex={selected ? 0 : -1}
                                            aria-selected={selected}
                                            onClick={() => {
                                                close();
                                                if (item.model !== active?.model) {
                                                    onChange?.(item.model);
                                                }
                                            }}
                                            className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
                                                selected
                                                    ? "bg-surface-muted"
                                                    : "hover:bg-surface-hover"
                                            }`}
                                        >
                                            <div className="flex min-w-0 items-center gap-2">
                                                <ModelBrandIcon
                                                    model={item.model}
                                                    className="h-4 w-4 shrink-0 text-ink-secondary"
                                                />
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="truncate text-caption font-semibold text-ink">
                                                            {modelLabel(item)}
                                                        </span>
                                                        {item.isDefault ? (
                                                            <span className="shrink-0 rounded-full bg-surface-elevated px-1.5 py-0.5 text-[10px] font-medium text-ink-muted ring-1 ring-border-subtle">
                                                                {t("blog.agentChat.defaultModel")}
                                                            </span>
                                                        ) : null}
                                                    </div>
                                                    {item.label && item.label !== item.model ? (
                                                        <div className="truncate font-mono text-micro text-ink-faint">
                                                            {item.model}
                                                        </div>
                                                    ) : null}
                                                </div>
                                            </div>
                                            {selected ? (
                                                <Check
                                                    className="h-4 w-4 shrink-0 text-ink"
                                                    aria-hidden="true"
                                                />
                                            ) : null}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
