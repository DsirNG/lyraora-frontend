import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AlertCircle, ExternalLink, Flame } from "lucide-react";
import Button from "@shared/ui/primitives/Button";
import { useToast } from "@shared/hooks/useToast";
import http, { isRequestCancelled } from "@api";
import { objectPayload, safeExternalUrl } from "./resultCardModel";

const BREAKDOWN_KEYS = [
    "heat",
    "momentum",
    "platformFit",
    "differentiation",
    "emotion",
    "accountFit",
];

const VERDICT_CLASSES = {
    recommend: "bg-success-soft text-success-fg",
    format: "bg-info-soft text-info-fg",
    caution: "bg-warning-soft text-warning-fg",
};

/** Unwrap { tool, result } history payloads and optional { data } envelopes. */
function hotTopicsResult(raw) {
    const wrapper = objectPayload(raw);
    const inner = objectPayload(wrapper.result ?? wrapper);
    let data = inner;
    for (
        let depth = 0;
        depth < 3 &&
        !Array.isArray(data.topics) &&
        data.data &&
        typeof data.data === "object" &&
        !Array.isArray(data.data);
        depth += 1
    )
        data = objectPayload(data.data);
    const error =
        [data.error, inner.error, wrapper.error].find(
            (value) => typeof value === "string" && value,
        ) || "";
    return {
        failed:
            wrapper.ok === false ||
            inner.ok === false ||
            data.ok === false ||
            Boolean(error),
        error,
        topics: (Array.isArray(data.topics) ? data.topics : []).filter(
            (topic) => topic && typeof topic === "object",
        ),
        generatedAt:
            typeof data.generatedAt === "string" ? data.generatedAt : "",
        note: typeof data.note === "string" ? data.note : "",
    };
}

const formatTime = (value, language) => {
    const date = new Date(value ?? "");
    return Number.isFinite(date.getTime())
        ? date.toLocaleString(language, {
              dateStyle: "medium",
              timeStyle: "short",
          })
        : "";
};

const clampScore = (value) => {
    const num = Number(value);
    return Number.isFinite(num) ? Math.min(100, Math.max(0, num)) : null;
};

const topicKey = (topic, index) =>
    String(topic.id || `${topic.platform || ""}:${topic.title || index}`);

/**
 * 今日爆款选题 card for query_hot_topics results.
 * 指定生成 reuses AgentResultCard's onPrompt mechanism, which the workspace
 * wires to sendMessage(text) (AgentConversationTimeline onCardPrompt), so the
 * prompt goes straight into the conversation as the next user message.
 */
export default function HotTopicsCard({ result, onPrompt, disabled = false }) {
    const { t, i18n } = useTranslation();
    const toast = useToast();
    const { failed, error, topics, generatedAt, note } =
        hotTopicsResult(result);
    const [savedKeys, setSavedKeys] = useState(() => new Set());
    const [pendingSave, setPendingSave] = useState(null);
    const [pendingGenerate, setPendingGenerate] = useState(null);
    const lock = useRef(new Set());
    const generatedText = formatTime(generatedAt, i18n.language);

    const saveTopic = async (topic, key) => {
        if (lock.current.has(`save:${key}`)) return;
        lock.current.add(`save:${key}`);
        setPendingSave(key);
        try {
            // _silent: this card reports the outcome via useToast itself.
            const data = await http.post(
                "/api/hot-topics/saved",
                { topic },
                { _silent: true },
            );
            setSavedKeys((current) => new Set(current).add(key));
            if (data?.alreadySaved)
                toast.info(t("agent.hotTopics.alreadySaved"));
            else toast.success(t("agent.hotTopics.saveSuccess"));
        } catch (err) {
            if (!isRequestCancelled(err))
                toast.error(t("agent.hotTopics.saveFailed"));
        } finally {
            lock.current.delete(`save:${key}`);
            setPendingSave((current) => (current === key ? null : current));
        }
    };

    const generateFromTopic = async (topic, key) => {
        if (!onPrompt || disabled || lock.current.has(`generate:${key}`))
            return;
        lock.current.add(`generate:${key}`);
        setPendingGenerate(key);
        try {
            const sent = await onPrompt(
                t("agent.hotTopics.generatePrompt", {
                    title: topic.title || "",
                    angle: topic.angle || "",
                }),
            );
            if (sent === false)
                toast.error(t("agent.hotTopics.generateFailed"));
        } catch {
            toast.error(t("agent.hotTopics.generateFailed"));
        } finally {
            lock.current.delete(`generate:${key}`);
            setPendingGenerate((current) => (current === key ? null : current));
        }
    };

    return (
        <section
            className="min-w-0 rounded-card border border-border bg-canvas p-4 text-body text-ink"
            aria-label={t("agent.hotTopics.title")}
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-title">
                    <Flame
                        className="h-4 w-4 text-warning-fg"
                        aria-hidden="true"
                    />
                    {t("agent.hotTopics.title")}
                </span>
                {generatedText ? (
                    <span className="text-caption text-ink-muted">
                        {t("agent.hotTopics.generatedAt", {
                            time: generatedText,
                        })}
                    </span>
                ) : null}
            </div>
            <div className="mt-1 text-caption text-ink-muted">
                {note || t("agent.hotTopics.disclaimer")}
            </div>

            {failed ? (
                <div
                    role="alert"
                    className="mt-3 flex items-start gap-2 break-words text-danger"
                >
                    <AlertCircle
                        className="mt-0.5 h-4 w-4 shrink-0"
                        aria-hidden="true"
                    />
                    <span>{error || t("agent.hotTopics.error")}</span>
                </div>
            ) : topics.length === 0 ? (
                <div className="mt-3 text-ink-muted">
                    {t("agent.hotTopics.empty")}
                </div>
            ) : (
                <div className="max-h-[32rem] overflow-y-auto overscroll-contain">
                    {topics.map((topic, index) => {
                        const key = topicKey(topic, index);
                        const url = safeExternalUrl(topic.url);
                        const saved =
                            savedKeys.has(key) ||
                            topic.alreadySaved === true ||
                            Boolean(topic.savedId);
                        const verdictLabel =
                            topic.verdictLabel ||
                            (topic.verdict
                                ? t(
                                      `agent.hotTopics.verdicts.${topic.verdict}`,
                                      { defaultValue: topic.verdict },
                                  )
                                : "");
                        const lifecycleLabel =
                            topic.lifecycleLabel ||
                            (topic.lifecycle
                                ? t(
                                      `agent.hotTopics.lifecycle.${topic.lifecycle}`,
                                      { defaultValue: topic.lifecycle },
                                  )
                                : "");
                        const rankDelta =
                            typeof topic.rankDelta === "number" &&
                            topic.rankDelta !== 0
                                ? topic.rankDelta
                                : null;
                        const score = objectPayload(topic.score);
                        const breakdown = objectPayload(score.breakdown);
                        const total = clampScore(score.total);
                        const fetchedText = formatTime(
                            topic.fetchedAt,
                            i18n.language,
                        );
                        return (
                            <article
                                key={key}
                                className="mt-3 min-w-0 border-t border-border pt-3 first:border-t-0 first:pt-0"
                            >
                                <div className="flex flex-wrap items-center gap-1.5 text-micro text-ink-muted">
                                    {topic.platformName || topic.platform ? (
                                        <span className="rounded bg-surface-muted px-1.5 py-0.5 font-medium text-ink-secondary">
                                            {topic.platformName ||
                                                t(
                                                    `agent.hotTopics.platforms.${topic.platform}`,
                                                    {
                                                        defaultValue:
                                                            topic.platform,
                                                    },
                                                )}
                                        </span>
                                    ) : null}
                                    {topic.rank != null ? (
                                        <span className="tabular-nums">
                                            #{topic.rank}
                                        </span>
                                    ) : null}
                                    {topic.tag ? (
                                        <span className="rounded bg-danger-soft px-1.5 py-0.5 font-medium text-danger-fg">
                                            {topic.tag}
                                        </span>
                                    ) : null}
                                    {topic.hotLabel ? (
                                        <span className="tabular-nums">
                                            {t("agent.hotTopics.hot", {
                                                value: topic.hotLabel,
                                            })}
                                        </span>
                                    ) : null}
                                    {lifecycleLabel ? (
                                        <span>
                                            {lifecycleLabel}
                                            {rankDelta !== null ? (
                                                <span
                                                    className={`ml-1 tabular-nums font-medium ${
                                                        rankDelta > 0
                                                            ? "text-success-fg"
                                                            : "text-danger-fg"
                                                    }`}
                                                >
                                                    {rankDelta > 0
                                                        ? `▲${rankDelta}`
                                                        : `▼${Math.abs(rankDelta)}`}
                                                </span>
                                            ) : null}
                                        </span>
                                    ) : null}
                                    {verdictLabel ? (
                                        <span
                                            className={`ml-auto rounded px-1.5 py-0.5 font-semibold ${
                                                VERDICT_CLASSES[
                                                    topic.verdict
                                                ] ||
                                                "bg-surface-muted text-ink-secondary"
                                            }`}
                                        >
                                            {verdictLabel}
                                        </span>
                                    ) : null}
                                </div>

                                <div className="mt-1.5 break-words font-semibold">
                                    {url ? (
                                        <a
                                            href={url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="rounded-control text-ink hover:text-accent hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                                        >
                                            {topic.title}
                                        </a>
                                    ) : (
                                        topic.title
                                    )}
                                </div>

                                {topic.angle ? (
                                    <div className="mt-1 break-words text-caption text-ink-secondary">
                                        {t("agent.hotTopics.angle", {
                                            angle: topic.angle,
                                        })}
                                    </div>
                                ) : null}
                                {topic.category ? (
                                    <div className="mt-0.5 text-micro text-ink-faint">
                                        {topic.category}
                                    </div>
                                ) : null}

                                {total !== null ? (
                                    <div className="mt-2">
                                        <div className="flex flex-wrap items-baseline gap-x-2 text-caption">
                                            <span className="font-semibold tabular-nums">
                                                {t("agent.hotTopics.score", {
                                                    total: Math.round(total),
                                                })}
                                            </span>
                                            {score.confidence ? (
                                                <span className="text-ink-muted">
                                                    {t(
                                                        "agent.hotTopics.confidence",
                                                        {
                                                            level: t(
                                                                `agent.hotTopics.confidenceLevels.${score.confidence}`,
                                                                {
                                                                    defaultValue:
                                                                        score.confidence,
                                                                },
                                                            ),
                                                        },
                                                    )}
                                                </span>
                                            ) : null}
                                        </div>
                                        <div className="mt-1.5 grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
                                            {BREAKDOWN_KEYS.map(
                                                (breakdownKey) => {
                                                    const value = clampScore(
                                                        breakdown[breakdownKey],
                                                    );
                                                    if (value === null)
                                                        return null;
                                                    return (
                                                        <div
                                                            key={breakdownKey}
                                                            className="flex items-center gap-2 text-micro text-ink-muted"
                                                        >
                                                            <span className="w-16 shrink-0">
                                                                {t(
                                                                    `agent.hotTopics.scoreBreakdown.${breakdownKey}`,
                                                                )}
                                                            </span>
                                                            <span
                                                                className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-surface-muted"
                                                                role="img"
                                                                aria-label={`${t(`agent.hotTopics.scoreBreakdown.${breakdownKey}`)} ${Math.round(value)}`}
                                                            >
                                                                <span
                                                                    className="block h-full rounded-full bg-accent"
                                                                    style={{
                                                                        width: `${value}%`,
                                                                    }}
                                                                />
                                                            </span>
                                                            <span className="w-7 shrink-0 text-right tabular-nums">
                                                                {Math.round(
                                                                    value,
                                                                )}
                                                            </span>
                                                        </div>
                                                    );
                                                },
                                            )}
                                        </div>
                                        {score.confidenceReason ? (
                                            <div className="mt-1 break-words text-micro text-ink-faint">
                                                {score.confidenceReason}
                                            </div>
                                        ) : null}
                                    </div>
                                ) : null}

                                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={saved}
                                        loading={pendingSave === key}
                                        onClick={() => saveTopic(topic, key)}
                                    >
                                        {saved
                                            ? t("agent.hotTopics.saved")
                                            : t("agent.hotTopics.save")}
                                    </Button>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={disabled || !onPrompt}
                                        loading={pendingGenerate === key}
                                        onClick={() =>
                                            generateFromTopic(topic, key)
                                        }
                                    >
                                        {t("agent.hotTopics.generate")}
                                    </Button>
                                    {url ? (
                                        <a
                                            href={url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface-elevated px-3.5 text-caption font-semibold text-ink-secondary shadow-subtle transition-colors hover:border-border-strong hover:bg-surface-hover hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                                        >
                                            {t("agent.hotTopics.original")}
                                            <ExternalLink
                                                className="h-3.5 w-3.5"
                                                aria-hidden="true"
                                            />
                                        </a>
                                    ) : null}
                                    {fetchedText ? (
                                        <span className="ml-auto text-micro text-ink-faint">
                                            {t("agent.hotTopics.fetchedAt", {
                                                time: fetchedText,
                                            })}
                                        </span>
                                    ) : null}
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}
            <div className="mt-3 border-t border-border pt-3">
                <Link
                    to="/workspace/hot-topics"
                    className="inline-flex items-center gap-1.5 rounded-control text-caption font-semibold text-accent hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                >
                    {t("agent.hotTopics.viewAll")}
                </Link>
            </div>
        </section>
    );
}
