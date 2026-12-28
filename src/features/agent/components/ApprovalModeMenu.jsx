import { useEffect, useRef, useState } from "react";
import { Check, Shield, ShieldAlert, ShieldCheck } from "lucide-react";

const MODES = [
    { id: "ask", Icon: Shield },
    { id: "smart", Icon: ShieldCheck },
    { id: "full_access", Icon: ShieldAlert, danger: true },
];

/**
 * Compact pill + upward popover in the chat composer for choosing how Lyraora asks before
 * running external/mutating tools (ask / smart / full_access).
 */
export default function ApprovalModeMenu({
    mode = "ask",
    onChange,
    disabled = false,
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
        const onScroll = (event) => {
            if (rootRef.current?.contains(event.target)) return;
            setOpen(false);
        };
        document.addEventListener("mousedown", onPointerDown);
        document.addEventListener("keydown", onKeyDown);
        window.addEventListener("scroll", onScroll, true);
        return () => {
            document.removeEventListener("mousedown", onPointerDown);
            document.removeEventListener("keydown", onKeyDown);
            window.removeEventListener("scroll", onScroll, true);
        };
    }, [open]);

    const pillStyle =
        active.id === "full_access"
            ? "text-warning-fg hover:bg-warning-soft"
            : active.id === "smart"
              ? "text-brand-fg hover:bg-surface-hover"
              : "text-ink-muted hover:bg-surface-hover hover:text-ink";

    return (
        <div
            ref={rootRef}
            className="relative shrink-0"
        >
            <button
                type="button"
                disabled={disabled}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label={t(`blog.agentChat.approvalModes.${active.id}.short`)}
                title={t(`blog.agentChat.approvalModes.${active.id}.title`)}
                onClick={() => setOpen((current) => !current)}
                className={`flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-caption font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 md:h-8 ${pillStyle}`}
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
                    className="absolute bottom-full -left-10 z-40 mb-2 w-72 max-w-[calc(100vw-4rem)] overflow-hidden rounded-card bg-surface-elevated p-1.5 shadow-float sm:left-0"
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
