import { useEffect, useRef, useState } from "react";
import { Check, Shield, ShieldAlert, ShieldCheck } from "lucide-react";

const MODES = [
    { id: "ask", Icon: Shield },
    { id: "smart", Icon: ShieldCheck },
    { id: "full_access", Icon: ShieldAlert, danger: true },
];

/**
 * Compact pill + upward popover in the chat composer for choosing how DinQorAI asks before
 * running external/mutating tools (ask / smart / full_access).
 */
export default function ApprovalModeMenu({
    mode = "ask",
    onChange,
    disabled = false,
    multiline = false,
    t,
}) {
    const [open, setOpen] = useState(false);
    const rootRef = useRef(null);
    const active = MODES.find((item) => item.id === mode) ?? MODES[0];
    const ActiveIcon = active.Icon;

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

    const pillStyle =
        active.id === "full_access"
            ? "border-warning/40 bg-warning-soft text-warning-fg hover:bg-warning-soft/80"
            : active.id === "smart"
              ? "border-brand/25 bg-brand-soft text-brand-fg"
              : "border-transparent text-ink-muted hover:bg-surface-hover hover:text-ink";

    return (
        <div
            ref={rootRef}
            className={`relative shrink-0 ${multiline ? "" : "order-2"}`}
        >
            <button
                type="button"
                disabled={disabled}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label={t(`blog.agentChat.approvalModes.${active.id}.short`)}
                title={t(`blog.agentChat.approvalModes.${active.id}.title`)}
                onClick={() => setOpen((current) => !current)}
                className={`flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-caption font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${pillStyle}`}
            >
                <ActiveIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">
                    {t(`blog.agentChat.approvalModes.${active.id}.short`)}
                </span>
            </button>

            {open ? (
                <div
                    role="menu"
                    aria-label={t("blog.agentChat.approvalModeTitle")}
                    className="absolute bottom-full left-0 z-40 mb-2 w-72 overflow-hidden rounded-2xl border border-border-subtle bg-surface p-2 shadow-elevated sm:left-auto sm:right-0"
                >
                    <div className="px-2.5 pb-2 pt-1 text-micro font-medium text-ink-muted">
                        {t("blog.agentChat.approvalModeTitle")}
                    </div>
                    <div className="space-y-1">
                        {MODES.map((item) => {
                            const selected = item.id === active.id;
                            return (
                                <button
                                    key={item.id}
                                    type="button"
                                    role="menuitemradio"
                                    aria-checked={selected}
                                    onClick={() => {
                                        setOpen(false);
                                        if (item.id !== active.id) {
                                            onChange?.(item.id);
                                        }
                                    }}
                                    className={`flex w-full cursor-pointer items-start justify-between gap-3 rounded-xl px-2.5 py-2 text-left transition-colors ${
                                        selected
                                            ? "bg-surface-muted"
                                            : "hover:bg-surface-hover"
                                    }`}
                                >
                                    <div className="min-w-0">
                                        <div
                                            className={`text-caption font-semibold ${
                                                item.danger
                                                    ? "text-warning-fg"
                                                    : "text-ink"
                                            }`}
                                        >
                                            {t(
                                                `blog.agentChat.approvalModes.${item.id}.title`,
                                            )}
                                        </div>
                                        <div
                                            className={`mt-0.5 text-micro leading-4 ${
                                                item.danger
                                                    ? "text-warning-fg/80"
                                                    : "text-ink-muted"
                                            }`}
                                        >
                                            {t(
                                                `blog.agentChat.approvalModes.${item.id}.description`,
                                            )}
                                        </div>
                                    </div>
                                    {selected ? (
                                        <Check
                                            className={`mt-1 h-4 w-4 shrink-0 ${
                                                item.danger
                                                    ? "text-warning-fg"
                                                    : "text-ink"
                                            }`}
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
