import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Sparkles } from "lucide-react";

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
    const [open, setOpen] = useState(false);
    const rootRef = useRef(null);

    useEffect(() => {
        if (!open) return undefined;
        const onPointerDown = (event) => {
            if (!rootRef.current?.contains(event.target)) setOpen(false);
        };
        const onKeyDown = (event) => {
            if (event.key === "Escape") setOpen(false);
        };
        document.addEventListener("mousedown", onPointerDown);
        document.addEventListener("keydown", onKeyDown);
        return () => {
            document.removeEventListener("mousedown", onPointerDown);
            document.removeEventListener("keydown", onKeyDown);
        };
    }, [open]);

    if (!Array.isArray(models) || models.length === 0) return null;

    const active =
        models.find((item) => item.model === value) ||
        models.find((item) => item.isDefault) ||
        models[0];
    const activeLabel = modelLabel(active);

    return (
        <div
            ref={rootRef}
            className="relative min-w-0"
        >
            <button
                type="button"
                disabled={disabled}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label={t("blog.agentChat.selectModel")}
                title={activeLabel}
                onClick={() => setOpen((current) => !current)}
                className="flex h-9 w-full max-w-48 cursor-pointer items-center gap-1.5 rounded-full px-2 text-caption font-medium text-ink-muted transition-colors duration-150 hover:bg-surface-hover hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
            >
                <ModelBrandIcon model={active?.model} className="h-4 w-4 shrink-0" />
                <span className="truncate">{activeLabel}</span>
                <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 opacity-70 transition-transform duration-150 ${
                        open ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                />
            </button>

            {open ? (
                <div
                    role="menu"
                    aria-label={t("blog.agentChat.selectModelTitle")}
                    className="absolute bottom-full -right-10 z-40 mb-2 w-64 max-w-[calc(100vw-4rem)] overflow-hidden rounded-2xl border border-border-subtle bg-surface p-2 shadow-elevated sm:right-0"
                >
                    <div className="px-2.5 pb-2 pt-1 text-micro font-medium text-ink-muted">
                        {t("blog.agentChat.selectModelTitle")}
                    </div>
                    <div className="max-h-64 space-y-1 overflow-y-auto">
                        {models.map((item) => {
                            const selected = item.model === active?.model;
                            return (
                                <button
                                    key={item.model}
                                    type="button"
                                    role="menuitemradio"
                                    aria-checked={selected}
                                    onClick={() => {
                                        setOpen(false);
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
            ) : null}
        </div>
    );
}
