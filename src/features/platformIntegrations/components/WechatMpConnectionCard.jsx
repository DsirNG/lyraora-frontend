import { useCallback, useEffect, useState } from "react";
import {
    CircleUserRound,
    Link2,
    LoaderCircle,
    RefreshCw,
    Settings2,
    ShieldAlert,
    ShieldCheck,
    Unplug,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { useToast } from "@shared/hooks/useToast";
import { wechatMpService } from "../services/publishingService";
import WechatMpConfigModal from "./WechatMpConfigModal";

const WechatMpConnectionCard = ({
    displayName,
    logoSrc,
    initialStatus = "NOT_AUTHORIZED",
    initialProfile = null,
}) => {
    const { t, i18n } = useTranslation();
    const toast = useToast();
    const [status, setStatus] = useState(initialStatus);
    const [profile, setProfile] = useState(initialProfile);
    const [authorizedAt, setAuthorizedAt] = useState(
        initialProfile?.authorizedAt || null,
    );
    const [configSummary, setConfigSummary] = useState(null);
    const [verifying, setVerifying] = useState(false);
    const [disconnecting, setDisconnecting] = useState(false);
    const [modalOpen, setModalOpen] = useState(false);

    const loadSummary = useCallback(async () => {
        try {
            const [config, auth] = await Promise.all([
                wechatMpService.getConfig(),
                wechatMpService.getAuthorizationStatus(),
            ]);
            setConfigSummary(config || null);
            if (auth?.status) setStatus(auth.status);
            if (auth?.authorizedAt) setAuthorizedAt(auth.authorizedAt);
            setProfile(
                auth?.profile
                    ? { ...auth.profile, authorizedAt: auth.authorizedAt || null }
                    : null,
            );
        } catch {
            // Retain initial summary from batch status endpoint.
        }
    }, []);

    useEffect(() => {
        setStatus(initialStatus);
        setProfile(initialProfile);
        setAuthorizedAt(initialProfile?.authorizedAt || null);
        if (initialStatus === "AUTHORIZED" || initialStatus === "EXPIRED") {
            void loadSummary();
        }
    }, [initialProfile, initialStatus, loadSummary]);

    const handleVerify = async () => {
        setVerifying(true);
        try {
            const verified = await wechatMpService.testConnection();
            setStatus("AUTHORIZED");
            setProfile((prev) => ({
                ...prev,
                ...verified,
            }));
            toast.success(t("profile.platformConnection.success"));
            await loadSummary();
        } catch (error) {
            const code = error?.response?.status ?? error?.code;
            if (code === 409 && error?.response?.data?.message?.includes("AppSecret")) {
                setStatus("EXPIRED");
            }
            toast.error(
                error?.response?.data?.message ||
                    error?.message ||
                    t("profile.platformConnection.failed", {
                        platform: displayName,
                    }),
            );
        } finally {
            setVerifying(false);
        }
    };

    const handleDisconnect = async () => {
        setDisconnecting(true);
        try {
            await wechatMpService.disconnect();
            setStatus("NOT_AUTHORIZED");
            setProfile(null);
            setAuthorizedAt(null);
            setConfigSummary(null);
            toast.success(t("profile.platformConnections.card.disconnected"));
        } catch (error) {
            toast.error(
                error?.response?.data?.message ||
                    error?.message ||
                    t("profile.platformConnections.card.disconnectFailed"),
            );
        } finally {
            setDisconnecting(false);
        }
    };

    const authorized = status === "AUTHORIZED";
    const expired = status === "EXPIRED";
    const busy = verifying || disconnecting;
    const statusText = authorized
        ? t("profile.platformConnections.card.connected")
        : expired
          ? t("profile.platformConnections.card.sessionExpired")
          : status === "UNAVAILABLE"
            ? t("profile.platformConnections.card.unavailable")
            : t("profile.platformConnections.card.unboundStatus");
    const statusColor = authorized
        ? "text-success"
        : expired
          ? "text-danger"
          : status === "UNAVAILABLE"
            ? "text-warning"
            : "text-ink-muted";

    const formatTime = (value) =>
        value
            ? new Date(value).toLocaleString(i18n.resolvedLanguage, {
                  dateStyle: "short",
                  timeStyle: "short",
              })
            : "—";

    const accountName =
        configSummary?.accountNickname || profile?.nickname || displayName;
    const accountId = configSummary?.appId || profile?.username || "—";

    return (
        <>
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
                                onError={(event) =>
                                    event.currentTarget.remove()
                                }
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
                                {authorized || expired ? (
                                    <>
                                        <button
                                            type="button"
                                            onClick={() => setModalOpen(true)}
                                            disabled={busy}
                                            title={t("profile.wechatMp.configure")}
                                            aria-label={`${t("profile.wechatMp.configure")} ${displayName}`}
                                            className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border-subtle text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-50"
                                        >
                                            <Settings2 className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleVerify}
                                            disabled={busy}
                                            title={t(
                                                "profile.platformConnections.card.verifyStatus",
                                            )}
                                            aria-label={`${t("profile.platformConnections.card.verifyStatus")} ${displayName}`}
                                            className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border-subtle text-success transition-colors hover:bg-success-soft disabled:opacity-50"
                                        >
                                            {verifying ? (
                                                <LoaderCircle className="h-4 w-4 animate-spin" />
                                            ) : (
                                                <RefreshCw className="h-3.5 w-3.5" />
                                            )}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleDisconnect}
                                            disabled={busy}
                                            title={t(
                                                "profile.platformConnections.card.disconnect",
                                            )}
                                            aria-label={`${t("profile.platformConnections.card.disconnect")} ${displayName}`}
                                            className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border-subtle text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger-fg disabled:opacity-50"
                                        >
                                            {disconnecting ? (
                                                <LoaderCircle className="h-4 w-4 animate-spin" />
                                            ) : (
                                                <Unplug className="h-3.5 w-3.5" />
                                            )}
                                        </button>
                                    </>
                                ) : status !== "UNAVAILABLE" ? (
                                    <button
                                        type="button"
                                        onClick={() => setModalOpen(true)}
                                        disabled={busy}
                                        title={t(
                                            "profile.platformConnections.card.connect",
                                        )}
                                        aria-label={`${t("profile.platformConnections.card.connect")} ${displayName}`}
                                        className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand text-brand-contrast transition-opacity hover:opacity-90 disabled:opacity-50"
                                    >
                                        <Link2 className="h-3.5 w-3.5" />
                                    </button>
                                ) : null}
                            </div>
                        </div>
                        <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="max-w-full shrink-0 truncate rounded-full bg-success-soft px-2 py-0.5 text-micro font-medium text-success-fg">
                                {t("profile.wechatMp.draftSyncBadge")}
                            </span>
                            <div
                                className={`flex min-w-0 items-center gap-1 text-caption ${statusColor}`}
                                title={statusText}
                            >
                                <span className="truncate">{statusText}</span>
                                {authorized ? (
                                    <ShieldCheck
                                        className="h-3.5 w-3.5 shrink-0"
                                        aria-label={statusText}
                                    />
                                ) : null}
                                {expired ? (
                                    <ShieldAlert
                                        className="h-3.5 w-3.5 shrink-0"
                                        aria-label={statusText}
                                    />
                                ) : null}
                            </div>
                        </div>
                    </div>
                </div>

                <div className="mt-3 flex min-h-0 flex-1 items-center border-t border-border-subtle pt-2.5">
                    {authorized ? (
                        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-2">
                            <div className="flex min-w-0 items-center gap-2">
                                {profile?.avatarUrl ? (
                                    <img
                                        src={profile.avatarUrl}
                                        alt=""
                                        referrerPolicy="no-referrer"
                                        className="h-8 w-8 shrink-0 rounded-full object-cover"
                                    />
                                ) : (
                                    <CircleUserRound className="h-8 w-8 shrink-0 text-ink-faint" />
                                )}
                                <div className="min-w-0 flex-1">
                                    <div
                                        className="truncate text-caption font-medium text-ink-secondary"
                                        title={accountName}
                                    >
                                        {accountName}
                                    </div>
                                    <div
                                        className="truncate text-micro text-ink-muted"
                                        title={accountId}
                                    >
                                        {configSummary?.configured
                                            ? `${t(
                                                  configSummary.accountType ===
                                                      "verified"
                                                      ? "profile.wechatMp.badgeVerified"
                                                      : "profile.wechatMp.badgePersonal",
                                              )} · ${t(
                                                  configSummary.integrationMode ===
                                                      "publish_and_reply"
                                                      ? configSummary.aiReplyEnabled
                                                          ? "profile.wechatMp.badgeAiReplyMode"
                                                          : "profile.wechatMp.badgeReplyMode"
                                                      : "profile.wechatMp.badgeMenuMode",
                                              )}`
                                            : t(
                                                  "profile.platformConnection.accountId",
                                                  { id: accountId },
                                              )}
                                    </div>
                                </div>
                            </div>
                            <div className="min-w-0 space-y-0.5">
                                <div className="truncate text-micro text-ink-muted">
                                    {t(
                                        "profile.platformConnection.authorizedAt",
                                        { time: formatTime(authorizedAt) },
                                    )}
                                </div>
                                <div className="truncate text-micro text-ink-muted">
                                    {t(
                                        "profile.platformConnection.verifiedAt",
                                        {
                                            time: formatTime(
                                                configSummary?.verifiedAt ||
                                                    profile?.verifiedAt,
                                            ),
                                        },
                                    )}
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div
                            className={`min-w-0 flex-1 truncate text-caption ${statusColor}`}
                        >
                            {t("profile.wechatMp.cardHint")}
                        </div>
                    )}
                </div>
            </div>

            <WechatMpConfigModal
                isOpen={modalOpen}
                onClose={() => setModalOpen(false)}
                onSaved={() => {
                    void loadSummary();
                }}
            />
        </>
    );
};

export default WechatMpConnectionCard;
