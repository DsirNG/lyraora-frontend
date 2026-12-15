import ZipArtifact from "./ZipArtifact";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
    Ban,
    Check,
    Circle,
    CircleDot,
    Image as ImageIcon,
    ListChecks,
    PauseCircle,
    Sparkles,
} from "lucide-react";
import QuizCardStack from "./QuizCardStack";
import { parseQuizPayload } from "./quizPayload";
import NativeGallery from "./NativeGallery";
import ArtifactCard from "./ArtifactCard";
import { parseArtifactPayload } from "./artifactPayload";
import { safeImage } from "./conversationImages";
import { agentConversationService } from "../services/agentConversationService";
import AgentActivityDuration from "./AgentActivityDuration";

export { default as ImageToolResult } from "./ImageToolResult";

const PLAN_STATUS = {
    DONE: {
        Icon: Check,
        tone: "text-success-fg",
        label: "planDone",
        strike: true,
        badge: false,
    },
    IN_PROGRESS: {
        Icon: CircleDot,
        tone: "text-warning-fg",
        label: "planInProgress",
        strike: false,
        badge: false,
    },
    PAUSED: {
        Icon: PauseCircle,
        tone: "text-ink-secondary",
        label: "planPaused",
        strike: false,
        badge: true,
    },
    DROPPED: {
        Icon: Ban,
        tone: "text-ink-faint",
        label: "planDropped",
        strike: true,
        badge: false,
    },
    PENDING: {
        Icon: Circle,
        tone: "text-ink-faint",
        label: "planPending",
        strike: false,
        badge: false,
    },
};

export const PlanCard = ({ items = [], active = false }) => {
    const { t } = useTranslation();
    if (items.length === 0) return null;

    return (
        <div className="rounded-xl border border-border bg-canvas px-3 py-2.5 text-caption leading-5">
            <div className="flex items-center gap-2 font-semibold text-ink-secondary">
                <ListChecks
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                />
                <span>{t("blog.agentChat.planTitle")}</span>
            </div>
            <ol className="mt-1.5 flex flex-col gap-1">
                {items.map((item, index) => {
                    const effectiveStatus =
                        item?.status === "IN_PROGRESS" && !active
                            ? "PAUSED"
                            : item?.status;
                    const status =
                        PLAN_STATUS[effectiveStatus] || PLAN_STATUS.PENDING;
                    const { Icon } = status;
                    return (
                        <li
                            key={`${index}-${item?.title ?? ""}`}
                            className="flex items-start gap-2 text-ink-muted"
                        >
                            <Icon
                                className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${status.tone}`}
                                aria-hidden="true"
                            />
                            <span className="min-w-0">
                                <span
                                    className={
                                        status.strike
                                            ? "line-through opacity-70"
                                            : ""
                                    }
                                >
                                    {item?.title}
                                </span>
                                {status.badge ? (
                                    <span className="ml-1.5 inline-flex items-center rounded bg-surface-muted px-1.5 py-0.5 text-[11px] leading-4 text-ink-secondary">
                                        {t(`blog.agentChat.${status.label}`)}
                                    </span>
                                ) : (
                                    <span className="sr-only">{` (${t(`blog.agentChat.${status.label}`)})`}</span>
                                )}
                                {item?.note ? (
                                    <span className="text-ink-faint">{` — ${item.note}`}</span>
                                ) : null}
                            </span>
                        </li>
                    );
                })}
            </ol>
        </div>
    );
};

export const ImageToolProgressPanel = ({
    message,
    progress,
    requestedCount = 1,
    currentIndex = 1,
    completedCount = 0,
}) => {
    const { t } = useTranslation();
    const percentage = Number.isFinite(progress)
        ? Math.min(100, Math.max(0, Math.round(progress)))
        : null;
    const generationLabel =
        requestedCount > 1
            ? t("blog.agentChat.generatingImageBatch", {
                  current: Math.min(
                      currentIndex || completedCount + 1,
                      requestedCount,
                  ),
                  total: requestedCount,
                  completed: completedCount,
              })
            : message || t("blog.agentChat.generatingImage");
    return (
        <div
            className="relative flex h-64 w-64 flex-col overflow-hidden rounded-panel bg-surface-muted p-5 sm:h-80 sm:w-80 sm:p-6 motion-reduce:[&_*]:animate-none"
            role="status"
            aria-live="polite"
        >
            <div
                className="absolute inset-0 animate-pulse opacity-10"
                style={{
                    backgroundImage:
                        "radial-gradient(circle, currentColor 1.5px, transparent 1.5px)",
                    backgroundSize: "24px 24px",
                }}
                aria-hidden="true"
            />
            <div className="absolute left-1/2 top-1/2 h-32 w-32 -translate-x-1/2 -translate-y-1/2 animate-pulse rounded-full bg-ink/5 blur-3xl" />
            <div className="relative z-10 flex items-center gap-1.5 text-body font-semibold text-ink-secondary">
                <Sparkles
                    className="h-4 w-4 animate-pulse text-ink-muted"
                    aria-hidden="true"
                />
                <span>{generationLabel}</span>
                <span
                    className="ml-1 mt-1 flex items-center gap-0.5"
                    aria-hidden="true"
                >
                    {[0, 1, 2].map((index) => (
                        <span
                            key={index}
                            className="h-1 w-1 animate-bounce rounded-full bg-current opacity-70"
                            style={{ animationDelay: `${index * 150}ms` }}
                        />
                    ))}
                </span>
            </div>
            <div className="relative z-10 flex flex-1 items-center justify-center">
                <ImageIcon
                    className="h-12 w-12 animate-pulse text-ink-faint"
                    aria-hidden="true"
                />
            </div>
            {percentage !== null && requestedCount === 1 && (
                <span className="absolute bottom-5 right-5 z-10 text-caption tabular-nums text-ink-secondary sm:bottom-6 sm:right-6">
                    {percentage < 100 && (
                        <span>
                            {t("blog.agentChat.imageEstimatedProgress")}{" "}
                        </span>
                    )}
                    <span>{percentage}%</span>
                </span>
            )}
        </div>
    );
};

export const ThinkingIndicator = ({ label, startedAt }) => (
    <div
        className="flex justify-start"
        role="status"
        aria-live="polite"
        aria-label={label}
    >
        <div className="inline-flex min-h-8 items-center gap-2 px-1 text-caption text-ink-muted">
            <span className="inline-flex items-center gap-1" aria-hidden="true">
                {[0, 1, 2].map((index) => (
                    <span
                        key={index}
                        className="h-1.5 w-1.5 animate-bounce rounded-full bg-ink-muted"
                        style={{ animationDelay: `${index * 140}ms` }}
                    />
                ))}
            </span>
            <span>{label}</span>
            {startedAt ? (
                <>
                    <span aria-hidden="true">·</span>
                    <AgentActivityDuration startedAt={startedAt} active />
                </>
            ) : null}
        </div>
    </div>
);

export const QuizMessage = ({
    message,
    onSubmit,
    disabled,
    answered,
    submission,
}) => {
    const payload = parseQuizPayload(message);
    return payload ? (
        <QuizCardStack
            payload={payload}
            onSubmit={onSubmit}
            disabled={disabled}
            answered={answered}
            submission={submission}
        />
    ) : null;
};

const RASTER_IMAGE_MIME = /^image\/(png|jpe?g|webp|gif|avif|bmp)$/i;
const RASTER_IMAGE_PATH = /\.(png|jpe?g|webp|gif|avif|bmp)$/i;

const isStoredRasterImage = (file) => {
    if (!file || (typeof file.content === "string" && file.content.trim())) {
        return false;
    }
    const attachmentId = Number(file.attachmentId);
    const hasRef =
        (Number.isSafeInteger(attachmentId) && attachmentId > 0) ||
        safeImage(file.url);
    if (!hasRef) return false;
    return (
        RASTER_IMAGE_MIME.test(String(file.contentType || "")) ||
        RASTER_IMAGE_PATH.test(String(file.path || ""))
    );
};

const renderImageArtifactGallery = (payload, imageFiles) => {
    const firstId = Number(imageFiles[0]?.attachmentId) || 0;
    const galleryId = payload.id || `artifact-images-${firstId}`;
    return (
        <NativeGallery
            key={galleryId}
            gallery={{
                id: galleryId,
                conversationId: "attachment",
                layout: "stack",
                title: payload.name?.trim() || imageFiles[0]?.path || "",
                subtitle: payload.summary?.trim() || "",
                items: imageFiles.map((file, idx) => {
                    const attachmentId = Number(file.attachmentId);
                    const assetId = Number(file.assetId);
                    return {
                        position: idx + 1,
                        caption: file.path,
                        ...(Number.isSafeInteger(attachmentId) &&
                        attachmentId > 0
                            ? {
                                  attachmentId,
                                  readBlob: async (signal) => {
                                      const bytes =
                                          await agentConversationService.readAttachment(
                                              attachmentId,
                                              {
                                                  signal,
                                                  timeout: 120_000,
                                                  _skipRetry: true,
                                              },
                                          );
                                      return new Blob([bytes], {
                                          type: file.contentType || "image/png",
                                      });
                                  },
                              }
                            : {}),
                        ...(Number.isSafeInteger(assetId) && assetId > 0
                            ? { assetId }
                            : {}),
                        ...(safeImage(file.url) ? { url: file.url } : {}),
                    };
                }),
            }}
        />
    );
};

/** 交付卡消息：正文是 JSON，解析失败就不渲染，绝不把裸 JSON 糊在对话里。 */
export const ArtifactMessage = ({ message }) => {
    const payload = useMemo(() => parseArtifactPayload(message), [message]);
    if (payload?.kind === "gallery")
        return <NativeGallery key={payload.id} gallery={payload} />;
    if (payload?.files?.length) {
        const isZip = (file) =>
            /\.zip$/i.test(file.path) &&
            Number.isSafeInteger(Number(file.attachmentId)) &&
            Number(file.attachmentId) > 0;
        const archives = payload.files.filter(isZip);
        const rest = payload.files.filter((file) => !isZip(file));
        if (archives.length)
            return (
                <>
                    {archives.map((file) => (
                        <ZipArtifact key={file.attachmentId} file={file} />
                    ))}
                    {rest.length > 0 &&
                        (rest.every(isStoredRasterImage) ? (
                            renderImageArtifactGallery(payload, rest)
                        ) : (
                            <ArtifactCard
                                payload={{
                                    ...payload,
                                    entry: rest.some(
                                        (file) => file.path === payload.entry,
                                    )
                                        ? payload.entry
                                        : rest[0].path,
                                    files: rest,
                                }}
                            />
                        ))}
                </>
            );
        if (rest.length > 0 && rest.every(isStoredRasterImage)) {
            return renderImageArtifactGallery(payload, rest);
        }
    }
    return payload ? <ArtifactCard payload={payload} /> : null;
};
