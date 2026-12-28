import { useState } from "react";
import {
    CircleUserRound,
    ExternalLink,
    Laptop,
    LoaderCircle,
    LogIn,
    RefreshCw,
    ShieldCheck,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { useToast } from "@shared/hooks/useToast";
import { openLocalPlatformLogin } from "../services/publishingService";

const PLATFORM_CREATOR_FALLBACK_URLS = {
    wechat_mp: "https://mp.weixin.qq.com/",
    weibo: "https://card.weibo.com/article/v5/editor",
    zhihu: "https://zhuanlan.zhihu.com/write",
    baijiahao: "https://baijiahao.baidu.com/builder/rc/edit?type=news",
    cnblogs: "https://i.cnblogs.com/posts/edit",
    douyin: "https://creator.douyin.com/creator-micro/content/publish-article",
    xiaohongshu: "https://creator.xiaohongshu.com/publish/publish?target=article",
    toutiao: "https://mp.toutiao.com/profile_v4/graphic/publish",
    "51cto": "https://blog.51cto.com/blogger/publish",
    jianshu: "https://www.jianshu.com/writer",
    segmentfault: "https://segmentfault.com/write",
    oschina: "https://my.oschina.net/blog/write",
    bilibili: "https://member.bilibili.com/platform/upload/text/edit",
    tencent_dev: "https://cloud.tencent.com/developer/article/write-new",
    aliyun_dev: "https://developer.aliyun.com/article/new#/",
};

const LocalTrackPlatformCard = ({
    platform,
    displayName,
    logoSrc,
    formats = [],
    connectorInfo,
    localAuth,
    probing = false,
    onProbe,
}) => {
    const { t, i18n } = useTranslation();
    const toast = useToast();
    const [opening, setOpening] = useState(false);

    const connectorReady =
        connectorInfo?.available && connectorInfo?.localSyncSupported;
    const authenticated = Boolean(localAuth?.authenticated);

    const handleOpenPlatform = async () => {
        setOpening(true);
        try {
            if (connectorReady) {
                await openLocalPlatformLogin(platform);
            } else {
                const url =
                    PLATFORM_CREATOR_FALLBACK_URLS[platform] ||
                    "https://www.lyraora.com";
                window.open(url, "_blank", "noopener,noreferrer");
            }
            toast.info(
                t("profile.platformConnections.localCard.openedLoginHint", {
                    platform: displayName,
                }),
            );
        } catch {
            const url = PLATFORM_CREATOR_FALLBACK_URLS[platform];
            if (url) window.open(url, "_blank", "noopener,noreferrer");
        } finally {
            setOpening(false);
        }
    };

    const statusLabel = probing
        ? t("profile.platformConnections.localCard.probing")
        : !connectorInfo?.available
          ? t("profile.platformConnections.localCard.extensionMissing")
          : !connectorInfo?.localSyncSupported
            ? t("profile.platformConnections.localCard.extensionUpgradeNeeded")
            : authenticated
              ? t("profile.platformConnections.localCard.browserLoggedIn")
              : t("profile.platformConnections.localCard.browserNotLoggedIn");

    const statusColor = authenticated
        ? "text-success"
        : !connectorReady
          ? "text-warning"
          : "text-ink-muted";

    const checkedTime = localAuth?.checkedAt
        ? new Date(localAuth.checkedAt).toLocaleTimeString(
              i18n.resolvedLanguage,
              { hour: "2-digit", minute: "2-digit" },
          )
        : null;

    return (
        <div className="flex min-h-36 min-w-0 flex-col justify-between overflow-hidden rounded-card border border-border-subtle bg-surface/55 p-4 transition-colors hover:border-border-strong hover:bg-surface-elevated">
            <div className="flex min-w-0 items-start gap-3">
                <span
                    className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl border border-border bg-canvas"
                    aria-hidden="true"
                >
                    {logoSrc ? (
                        <img
                            src={logoSrc}
                            alt=""
                            onError={(event) => event.currentTarget.remove()}
                            className="h-7 w-7 object-contain"
                        />
                    ) : null}
                </span>

                <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center justify-between gap-2">
                        <div
                            className="truncate text-body font-semibold text-ink"
                            title={displayName}
                        >
                            {displayName}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                            {connectorReady ? (
                                <button
                                    type="button"
                                    onClick={() => onProbe?.(true)}
                                    disabled={probing || opening}
                                    title={t("profile.platformConnections.localCard.recheck")}
                                    aria-label={`${t("profile.platformConnections.localCard.recheck")} ${displayName}`}
                                    className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border-subtle text-ink-secondary transition-colors hover:border-border-strong hover:text-ink disabled:opacity-50"
                                >
                                    {probing ? (
                                        <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                        <RefreshCw className="h-3.5 w-3.5" />
                                    )}
                                </button>
                            ) : null}

                            <button
                                type="button"
                                onClick={handleOpenPlatform}
                                disabled={opening}
                                title={
                                    authenticated
                                        ? t("profile.platformConnections.localCard.openCreator")
                                        : t("profile.platformConnections.localCard.goLogin")
                                }
                                aria-label={`${
                                    authenticated
                                        ? t("profile.platformConnections.localCard.openCreator")
                                        : t("profile.platformConnections.localCard.goLogin")
                                } ${displayName}`}
                                className={`grid h-8 w-8 shrink-0 place-items-center rounded-full transition-colors disabled:opacity-50 ${
                                    authenticated
                                        ? "border border-border-subtle text-ink-secondary hover:border-border-strong hover:text-ink"
                                        : "bg-brand text-brand-contrast hover:opacity-90"
                                }`}
                            >
                                {opening ? (
                                    <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                                ) : authenticated ? (
                                    <ExternalLink className="h-3.5 w-3.5" />
                                ) : (
                                    <LogIn className="h-3.5 w-3.5" />
                                )}
                            </button>
                        </div>
                    </div>
                    <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1.5">
                        <span className="inline-flex max-w-full shrink-0 items-center gap-1 truncate rounded-full border border-border-subtle bg-surface-muted px-2 py-0.5 text-micro font-medium text-ink-secondary">
                            <Laptop className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span className="truncate">{t("profile.platformConnections.tracks.localBadge")}</span>
                        </span>
                        {formats.map((fmt) => (
                            <span
                                key={fmt}
                                className="rounded-full bg-canvas px-1.5 py-0.5 text-micro text-ink-muted"
                            >
                                {t(`profile.platformConnections.formats.${fmt}`)}
                            </span>
                        ))}
                    </div>
                    <div
                        className={`mt-1 flex min-w-0 items-center gap-1 text-caption ${statusColor}`}
                        title={statusLabel}
                    >
                        <span className="truncate">{statusLabel}</span>
                        {authenticated ? (
                            <ShieldCheck
                                className="h-3.5 w-3.5 shrink-0"
                                aria-label={statusLabel}
                            />
                        ) : null}
                    </div>
                </div>
            </div>

            <div className="mt-3 flex min-h-0 flex-1 items-center justify-between gap-3 border-t border-border-subtle pt-2.5">
                {authenticated ? (
                    <>
                        <div className="flex min-w-0 items-center gap-2">
                            {localAuth?.avatarUrl ? (
                                <img
                                    src={localAuth.avatarUrl}
                                    alt=""
                                    referrerPolicy="no-referrer"
                                    className="h-7 w-7 shrink-0 rounded-full object-cover"
                                />
                            ) : (
                                <CircleUserRound className="h-7 w-7 shrink-0 text-ink-faint" />
                            )}
                            <div className="min-w-0">
                                <div className="truncate text-caption font-medium text-ink-secondary">
                                    {localAuth?.nickname || displayName}
                                </div>
                                <div className="truncate text-micro text-ink-muted">
                                    {t(
                                        "profile.platformConnections.localCard.zeroUploadNote",
                                    )}
                                </div>
                            </div>
                        </div>
                        {checkedTime ? (
                            <span className="shrink-0 text-micro tabular-nums text-ink-faint">
                                {t(
                                    "profile.platformConnections.localCard.checkedAt",
                                    { time: checkedTime },
                                )}
                            </span>
                        ) : null}
                    </>
                ) : (
                    <div className="min-w-0 flex-1 truncate text-micro text-ink-muted">
                        {connectorReady
                            ? t(
                                  "profile.platformConnections.localCard.loginToEnableHint",
                              )
                            : t(
                                  "profile.platformConnections.localCard.installToProbeHint",
                              )}
                    </div>
                )}
            </div>
        </div>
    );
};

export default LocalTrackPlatformCard;
