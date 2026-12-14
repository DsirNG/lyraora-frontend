import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
    AlertCircle,
    ExternalLink,
    Flame,
    RefreshCw,
    Trash2,
} from "lucide-react";
import http, { isRequestCancelled } from "@api";
import Button from "@shared/ui/primitives/Button";
import ConfirmModal from "@shared/ui/overlays/ConfirmModal";
import LoadingSpinner from "@shared/ui/feedback/LoadingSpinner";
import { useToast } from "@shared/hooks/useToast";
import { safeExternalUrl } from "../components/resultCardModel";

const PLATFORMS = ["xiaohongshu", "douyin", "weibo", "bilibili", "toutiao", "x", "youtube", "hackernews", "github", "zhihu"];
const VERDICTS = ["recommend", "format", "caution"];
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

const clampScore = (value) => {
    const num = Number(value);
    return Number.isFinite(num) ? Math.min(100, Math.max(0, num)) : null;
};

const topicKey = (topic) =>
    String(topic?.id || `${topic?.platform || ""}:${topic?.title || ""}`);

const isDisabledError = (error) => error?.status === 503 || error?.code === 503;

/**
 * 爆款查看页（/workspace/hot-topics → /app?view=hot-topics）。
 * 五平台完整榜单 + 我的选题；指定生成复用 ?q= 机制跳回对话自动发起。
 */
export default function HotTopicsPage() {
    const { t, i18n } = useTranslation();
    const toast = useToast();
    const navigate = useNavigate();
    const [boards, setBoards] = useState([]);
    const [savedTopics, setSavedTopics] = useState([]);
    const [generatedAt, setGeneratedAt] = useState("");
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [loadError, setLoadError] = useState(null);
    const [tab, setTab] = useState("boards");
    const [platformFilter, setPlatformFilter] = useState("all");
    const [verdictFilter, setVerdictFilter] = useState("all");
    const [pendingSave, setPendingSave] = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const lock = useRef(new Set());
    const requestRef = useRef(0);

    const load = useCallback(async () => {
        const requestId = ++requestRef.current;
        setLoadError(null);
        const [boardsResult, savedResult] = await Promise.allSettled([
            http.get("/api/hot-topics/boards", {}, { _silent: true }),
            http.get("/api/hot-topics/saved", {}, { _silent: true }),
        ]);
        if (requestId !== requestRef.current) return;
        if (boardsResult.status === "fulfilled") {
            const data = boardsResult.value || {};
            setBoards(Array.isArray(data.boards) ? data.boards : []);
            setGeneratedAt(
                typeof data.generatedAt === "string" ? data.generatedAt : "",
            );
        } else if (!isRequestCancelled(boardsResult.reason)) {
            setLoadError(boardsResult.reason);
        }
        if (savedResult.status === "fulfilled") {
            const topics = savedResult.value?.topics;
            setSavedTopics(Array.isArray(topics) ? topics : []);
        }
        setLoading(false);
        setRefreshing(false);
    }, []);

    useEffect(() => {
        load();
        return () => {
            requestRef.current += 1;
        };
    }, [load]);

    const savedKeys = useMemo(
        () => new Set(savedTopics.map(topicKey)),
        [savedTopics],
    );

    const visibleBoards = useMemo(
        () =>
            boards
                .filter(
                    (board) =>
                        platformFilter === "all" ||
                        board.platform === platformFilter,
                )
                .map((board) => ({
                    ...board,
                    items: (Array.isArray(board.items)
                        ? board.items
                        : []
                    ).filter(
                        (item) =>
                            verdictFilter === "all" ||
                            item.verdict === verdictFilter,
                    ),
                })),
        [boards, platformFilter, verdictFilter],
    );

    const saveTopic = async (topic) => {
        const key = topicKey(topic);
        if (lock.current.has(`save:${key}`)) return;
        lock.current.add(`save:${key}`);
        setPendingSave(key);
        try {
            const data = await http.post(
                "/api/hot-topics/saved",
                { topic },
                { _silent: true },
            );
            const savedTopic = data?.topic || topic;
            setSavedTopics((current) =>
                current.some((item) => topicKey(item) === key)
                    ? current
                    : [savedTopic, ...current],
            );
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

    const confirmDelete = async () => {
        if (!deleteTarget || deleting) return;
        setDeleting(true);
        const id = deleteTarget.savedId ?? deleteTarget.id;
        try {
            await http.delete(
                `/api/hot-topics/saved/${encodeURIComponent(id)}`,
                {},
                { _silent: true },
            );
            setSavedTopics((current) =>
                current.filter(
                    (item) => topicKey(item) !== topicKey(deleteTarget),
                ),
            );
            toast.success(t("agent.hotTopics.page.deleteSuccess"));
            setDeleteTarget(null);
        } catch (err) {
            if (!isRequestCancelled(err))
                toast.error(t("agent.hotTopics.page.deleteFailed"));
        } finally {
            setDeleting(false);
        }
    };

    const generateFromTopic = (topic) => {
        const prompt = t("agent.hotTopics.generatePrompt", {
            title: topic.title || "",
            angle: topic.angle || "",
        });
        navigate(`/workspace/agent?q=${encodeURIComponent(prompt)}`);
    };

    const formatTime = (value) => {
        const date = new Date(value ?? "");
        return Number.isFinite(date.getTime())
            ? date.toLocaleString(i18n.language, {
                  dateStyle: "medium",
                  timeStyle: "short",
              })
            : "";
    };

    const renderTopic = (topic, { savedView = false } = {}) => {
        const key = topicKey(topic);
        const url = safeExternalUrl(topic.url);
        const saved = savedKeys.has(key) || Boolean(topic.savedId);
        const score =
            topic.score && typeof topic.score === "object" ? topic.score : {};
        const breakdown =
            score.breakdown && typeof score.breakdown === "object"
                ? score.breakdown
                : {};
        const total = clampScore(score.total);
        const rankDelta =
            typeof topic.rankDelta === "number" && topic.rankDelta !== 0
                ? topic.rankDelta
                : null;
        return (
            <article
                key={key}
                className="min-w-0 rounded-card border border-border bg-canvas p-4"
            >
                <div className="flex flex-wrap items-center gap-1.5 text-micro text-ink-muted">
                    <span className="rounded bg-surface-muted px-1.5 py-0.5 font-medium text-ink-secondary">
                        {topic.platformName ||
                            t(`agent.hotTopics.platforms.${topic.platform}`, {
                                defaultValue: topic.platform,
                            })}
                    </span>
                    {topic.rank != null ? (
                        <span className="tabular-nums">#{topic.rank}</span>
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
                    {topic.lifecycle ? (
                        <span>
                            {topic.lifecycleLabel ||
                                t(
                                    `agent.hotTopics.lifecycle.${topic.lifecycle}`,
                                    { defaultValue: topic.lifecycle },
                                )}
                            {rankDelta !== null ? (
                                <span
                                    className={`ml-1 font-medium tabular-nums ${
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
                    {topic.verdict ? (
                        <span
                            className={`ml-auto rounded px-1.5 py-0.5 font-semibold ${
                                VERDICT_CLASSES[topic.verdict] ||
                                "bg-surface-muted text-ink-secondary"
                            }`}
                        >
                            {topic.verdictLabel ||
                                t(`agent.hotTopics.verdicts.${topic.verdict}`, {
                                    defaultValue: topic.verdict,
                                })}
                        </span>
                    ) : null}
                </div>

                <div className="mt-1.5 break-words font-semibold text-ink">
                    {url ? (
                        <a
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-control hover:text-accent hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                        >
                            {topic.title}
                        </a>
                    ) : (
                        topic.title
                    )}
                </div>
                {topic.angle ? (
                    <div className="mt-1 break-words text-caption text-ink-secondary">
                        {t("agent.hotTopics.angle", { angle: topic.angle })}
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
                                    {t("agent.hotTopics.confidence", {
                                        level: t(
                                            `agent.hotTopics.confidenceLevels.${score.confidence}`,
                                            {
                                                defaultValue: score.confidence,
                                            },
                                        ),
                                    })}
                                </span>
                            ) : null}
                        </div>
                        <div className="mt-1.5 grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
                            {BREAKDOWN_KEYS.map((breakdownKey) => {
                                const value = clampScore(
                                    breakdown[breakdownKey],
                                );
                                if (value === null) return null;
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
                                            {Math.round(value)}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                ) : null}

                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    {savedView ? (
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setDeleteTarget(topic)}
                        >
                            <Trash2
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                            />
                            {t("agent.hotTopics.page.delete")}
                        </Button>
                    ) : (
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={saved}
                            loading={pendingSave === key}
                            onClick={() => saveTopic(topic)}
                        >
                            {saved
                                ? t("agent.hotTopics.saved")
                                : t("agent.hotTopics.save")}
                        </Button>
                    )}
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => generateFromTopic(topic)}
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
                </div>
            </article>
        );
    };

    if (loading) return <LoadingSpinner fullScreen />;

    const generatedText = formatTime(generatedAt);
    const chipClass = (active) =>
        `rounded-full px-3 py-1.5 text-caption transition-colors ${
            active
                ? "bg-surface-muted font-semibold text-ink"
                : "font-medium text-ink-muted hover:bg-surface-hover hover:text-ink"
        }`;

    return (
        <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h1 className="inline-flex items-center gap-2 text-title font-semibold text-ink">
                        <Flame
                            className="h-5 w-5 text-warning-fg"
                            aria-hidden="true"
                        />
                        {t("agent.hotTopics.title")}
                    </h1>
                    <div className="flex items-center gap-3">
                        {generatedText ? (
                            <span className="text-caption text-ink-muted">
                                {t("agent.hotTopics.generatedAt", {
                                    time: generatedText,
                                })}
                            </span>
                        ) : null}
                        <Button
                            variant="outline"
                            size="sm"
                            loading={refreshing}
                            onClick={() => {
                                setRefreshing(true);
                                load();
                            }}
                        >
                            <RefreshCw
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                            />
                            {t("agent.hotTopics.page.refresh")}
                        </Button>
                    </div>
                </div>
                <p className="mt-1 text-caption text-ink-muted">
                    {t("agent.hotTopics.disclaimer")}
                </p>

                <div
                    className="mt-4 flex flex-wrap gap-1"
                    role="tablist"
                    aria-label={t("agent.hotTopics.title")}
                >
                    <button
                        type="button"
                        role="tab"
                        aria-selected={tab === "boards"}
                        className={chipClass(tab === "boards")}
                        onClick={() => setTab("boards")}
                    >
                        {t("agent.hotTopics.page.boardsTab")}
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={tab === "saved"}
                        className={chipClass(tab === "saved")}
                        onClick={() => setTab("saved")}
                    >
                        {t("agent.hotTopics.page.savedTab", {
                            count: savedTopics.length,
                        })}
                    </button>
                </div>

                {loadError ? (
                    <div
                        role="alert"
                        className="mt-6 flex items-start gap-2 rounded-card border border-border bg-canvas p-4 text-body text-ink-secondary"
                    >
                        <AlertCircle
                            className="mt-0.5 h-4 w-4 shrink-0 text-warning-fg"
                            aria-hidden="true"
                        />
                        <span>
                            {isDisabledError(loadError)
                                ? t("agent.hotTopics.page.disabled")
                                : t("agent.hotTopics.error")}
                        </span>
                    </div>
                ) : tab === "saved" ? (
                    savedTopics.length === 0 ? (
                        <p className="mt-6 text-body text-ink-muted">
                            {t("agent.hotTopics.page.savedEmpty")}
                        </p>
                    ) : (
                        <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
                            {savedTopics.map((topic) =>
                                renderTopic(topic, { savedView: true }),
                            )}
                        </div>
                    )
                ) : (
                    <>
                        <div className="mt-3 flex flex-wrap gap-1">
                            <button
                                type="button"
                                className={chipClass(platformFilter === "all")}
                                onClick={() => setPlatformFilter("all")}
                            >
                                {t("agent.hotTopics.page.allPlatforms")}
                            </button>
                            {PLATFORMS.map((platform) => (
                                <button
                                    key={platform}
                                    type="button"
                                    className={chipClass(
                                        platformFilter === platform,
                                    )}
                                    onClick={() => setPlatformFilter(platform)}
                                >
                                    {t(`agent.hotTopics.platforms.${platform}`)}
                                </button>
                            ))}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1">
                            <button
                                type="button"
                                className={chipClass(verdictFilter === "all")}
                                onClick={() => setVerdictFilter("all")}
                            >
                                {t("agent.hotTopics.page.allVerdicts")}
                            </button>
                            {VERDICTS.map((verdict) => (
                                <button
                                    key={verdict}
                                    type="button"
                                    className={chipClass(
                                        verdictFilter === verdict,
                                    )}
                                    onClick={() => setVerdictFilter(verdict)}
                                >
                                    {t(`agent.hotTopics.verdicts.${verdict}`)}
                                </button>
                            ))}
                        </div>

                        {visibleBoards.every(
                            (board) => board.items.length === 0,
                        ) ? (
                            <p className="mt-6 text-body text-ink-muted">
                                {t("agent.hotTopics.empty")}
                            </p>
                        ) : (
                            visibleBoards.map((board) =>
                                board.items.length === 0 ? null : (
                                    <section
                                        key={board.platform}
                                        className="mt-6"
                                        aria-label={
                                            board.platformName || board.platform
                                        }
                                    >
                                        <h2 className="text-body font-semibold text-ink">
                                            {board.platformName ||
                                                t(
                                                    `agent.hotTopics.platforms.${board.platform}`,
                                                    {
                                                        defaultValue:
                                                            board.platform,
                                                    },
                                                )}
                                            {board.boardName
                                                ? ` · ${board.boardName}`
                                                : ""}
                                        </h2>
                                        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
                                            {board.items.map((topic) =>
                                                renderTopic(topic),
                                            )}
                                        </div>
                                    </section>
                                ),
                            )
                        )}
                    </>
                )}
            </div>

            <ConfirmModal
                isOpen={Boolean(deleteTarget)}
                onClose={() => !deleting && setDeleteTarget(null)}
                onConfirm={confirmDelete}
                confirming={deleting}
                title={t("agent.hotTopics.page.deleteTitle")}
                message={t("agent.hotTopics.page.deleteMessage", {
                    title: deleteTarget?.title || "",
                })}
                confirmText={t("agent.hotTopics.page.delete")}
            />
        </div>
    );
}
