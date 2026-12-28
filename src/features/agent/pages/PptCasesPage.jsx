import { useCallback, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Copy, MessageSquarePlus, Presentation } from "lucide-react";
import Button from "@shared/ui/primitives/Button";
import Modal from "@shared/ui/overlays/Modal";
import { useToast } from "@shared/hooks/useToast";
import {
    PPT_CASES,
    PPT_CASE_CATEGORIES,
    pptCaseImage,
} from "./pptCasesData";

/**
 * PPT 妗堜緥涓庢彁绀鸿瘝锛?workspace/ppt-cases 鈫?/app?view=ppt-cases锛夈€? * 绾潤鎬佸唴瀹癸細鎸夌被鍨嬬瓫閫夛紝澶嶅埗鎻愮ず璇嶏紝鎴栫敤 `?draft=` 棰勫～鍒板璇濊緭鍏ユ锛堜笉鑷姩鍙戦€侊級銆? */
export default function PptCasesPage() {
    const { t } = useTranslation();
    const toast = useToast();
    const navigate = useNavigate();
    const [category, setCategory] = useState("all");
    const [active, setActive] = useState(null);

    const cases = useMemo(
        () =>
            PPT_CASES.filter(
                (item) => category === "all" || item.category === category,
            ).map((item) => ({
                ...item,
                title: t(`agent.pptCases.items.${item.id}.title`),
                style: t(`agent.pptCases.items.${item.id}.style`),
                desc: t(`agent.pptCases.items.${item.id}.desc`),
                prompt: t(`agent.pptCases.items.${item.id}.prompt`),
            })),
        [category, t],
    );

    const copyPrompt = useCallback(
        async (prompt) => {
            try {
                await navigator.clipboard.writeText(prompt);
                toast.success(t("agent.pptCases.copied"));
            } catch {
                toast.error(t("agent.pptCases.copyFailed"));
            }
        },
        [t, toast],
    );

    const sendToChat = useCallback(
        (prompt) => {
            navigate(`/app?draft=${encodeURIComponent(prompt)}`);
        },
        [navigate],
    );

    const chipClass = (selected) =>
        `rounded-full px-3 py-1.5 text-caption transition-colors ${
            selected
                ? "bg-surface-muted font-medium text-ink"
                : "font-medium text-ink-muted hover:bg-surface-hover hover:text-ink"
        }`;

    return (
        <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
                <h1 className="inline-flex items-center gap-2 text-title font-semibold text-ink">
                    <Presentation
                        className="h-5 w-5 text-accent"
                        aria-hidden="true"
                    />
                    {t("agent.pptCases.title")}
                </h1>
                <p className="mt-1 text-caption text-ink-muted">
                    {t("agent.pptCases.subtitle")}
                </p>

                <div
                    className="mt-4 flex flex-wrap gap-1"
                    role="tablist"
                    aria-label={t("agent.pptCases.title")}
                >
                    {["all", ...PPT_CASE_CATEGORIES].map((key) => (
                        <button
                            key={key}
                            type="button"
                            role="tab"
                            aria-selected={category === key}
                            className={chipClass(category === key)}
                            onClick={() => setCategory(key)}
                        >
                            {key === "all"
                                ? t("agent.pptCases.all")
                                : t(`agent.pptCases.categories.${key}`)}
                        </button>
                    ))}
                </div>

                {cases.length === 0 ? (
                    <p className="mt-6 text-body text-ink-muted">
                        {t("agent.pptCases.empty")}
                    </p>
                ) : (
                    <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {cases.map((item) => (
                            <article
                                key={item.id}
                                className="flex flex-col overflow-hidden rounded-card border border-border bg-surface-elevated"
                            >
                                <button
                                    type="button"
                                    className="block aspect-video w-full overflow-hidden bg-surface-muted"
                                    onClick={() => setActive(item)}
                                    aria-label={t("agent.pptCases.view")}
                                >
                                    <img
                                        src={pptCaseImage(item.id)}
                                        alt={t("agent.pptCases.preview", {
                                            title: item.title,
                                        })}
                                        loading="lazy"
                                        className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03] motion-reduce:transition-none"
                                    />
                                </button>
                                <div className="flex flex-1 flex-col gap-2 p-4">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <h2 className="text-body font-semibold text-ink">
                                            {item.title}
                                        </h2>
                                        <span className="rounded-full bg-surface-muted px-2 py-0.5 text-caption text-ink-muted">
                                            {t(
                                                `agent.pptCases.categories.${item.category}`,
                                            )}
                                        </span>
                                    </div>
                                    <p className="text-caption font-medium text-accent">
                                        {item.style}
                                    </p>
                                    <p className="text-caption text-ink-muted">
                                        {item.desc}
                                    </p>
                                    <div className="mt-auto flex flex-wrap gap-2 pt-2">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            icon={Copy}
                                            onClick={() =>
                                                copyPrompt(item.prompt)
                                            }
                                        >
                                            {t("agent.pptCases.copy")}
                                        </Button>
                                        <Button
                                            size="sm"
                                            icon={MessageSquarePlus}
                                            onClick={() =>
                                                sendToChat(item.prompt)
                                            }
                                        >
                                            {t("agent.pptCases.use")}
                                        </Button>
                                    </div>
                                </div>
                            </article>
                        ))}
                    </div>
                )}

                <p className="mt-6 text-caption text-ink-muted">
                    {t("agent.pptCases.credit")}
                </p>
            </div>

            <Modal
                isOpen={Boolean(active)}
                onClose={() => setActive(null)}
                title={active?.title || ""}
                width="max-w-2xl"
                footer={
                    active ? (
                        <div className="flex justify-end gap-2">
                            <Button
                                variant="outline"
                                icon={Copy}
                                onClick={() => copyPrompt(active.prompt)}
                            >
                                {t("agent.pptCases.copy")}
                            </Button>
                            <Button
                                icon={MessageSquarePlus}
                                onClick={() => sendToChat(active.prompt)}
                            >
                                {t("agent.pptCases.use")}
                            </Button>
                        </div>
                    ) : null
                }
            >
                {active ? (
                    <div className="space-y-3">
                        <img
                            src={pptCaseImage(active.id)}
                            alt={t("agent.pptCases.preview", {
                                title: active.title,
                            })}
                            className="w-full rounded-lg border border-border"
                        />
                        <p className="text-caption font-medium text-accent">
                            {active.style}
                        </p>
                        <div>
                            <p className="text-caption font-semibold text-ink">
                                {t("agent.pptCases.promptLabel")}
                            </p>
                            <p className="mt-1 whitespace-pre-wrap rounded-lg bg-surface-muted p-3 text-body text-ink-secondary">
                                {active.prompt}
                            </p>
                        </div>
                        <p className="text-caption text-ink-muted">
                            {t("agent.pptCases.tip")}
                        </p>
                    </div>
                ) : null}
            </Modal>
        </div>
    );
}
