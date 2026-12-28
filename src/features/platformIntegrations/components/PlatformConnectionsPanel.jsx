import Button from "@shared/ui/primitives/Button";
import SegmentedTabs from "@shared/ui/navigation/SegmentedTabs";
import Modal from "@shared/ui/overlays/Modal";
import { useCallback, useEffect, useRef, useState } from "react";
import { Cloud, Download, Info, Laptop, RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useToast } from "@shared/hooks/useToast";
import PageSkeleton from "@shared/ui/feedback/PageSkeleton";
import LocalPlatformAuthorizationPanel from "./LocalPlatformAuthorizationPanel";
import LocalTrackPlatformCard from "./LocalTrackPlatformCard";
import WechatMpConnectionCard from "./WechatMpConnectionCard";
import {
    CLOUD_PUBLISHING_PLATFORMS,
    EXTENSION_DOWNLOAD_URL,
    EXTENSION_FILENAME,
    LOCAL_PUBLISHING_PLATFORMS,
    PUBLISHING_PLATFORMS,
} from "../platformCatalog";
import {
    checkLocalPlatformAuthStatuses,
    createPlatformConnectionService,
    csdnService,
    getPlatformConnectionStatuses,
    getPlatformConnectorInfo,
    juejinService,
} from "../services/publishingService";

const getCloudService = (id) =>
    id === "csdn"
        ? csdnService
        : id === "juejin"
          ? juejinService
          : createPlatformConnectionService(id);

const JuejinCatalogAction = () => {
    const { t } = useTranslation();
    const toast = useToast();
    const [syncing, setSyncing] = useState(false);

    const syncCatalog = async () => {
        setSyncing(true);
        try {
            await juejinService.syncCatalog();
            toast.success(t("profile.juejin.catalogSynced"));
        } catch (error) {
            toast.error(error?.message || t("profile.juejin.catalogSyncFailed"));
        } finally {
            setSyncing(false);
        }
    };

    return (
        <Button
            variant="outline"
            size="sm"
            icon={RefreshCw}
            onClick={syncCatalog}
            loading={syncing}
            className="rounded-full"
        >
            {t("profile.juejin.syncCatalog")}
        </Button>
    );
};

const LOCAL_IDS = LOCAL_PUBLISHING_PLATFORMS.map((item) => item.id);

const PlatformConnectionsPanel = () => {
    const { t } = useTranslation();
    const [trackFilter, setTrackFilter] = useState("all");
    const [statuses, setStatuses] = useState(null);
    const [profiles, setProfiles] = useState({});
    const [connectorInfo, setConnectorInfo] = useState({
        available: false,
        version: null,
        localSyncSupported: false,
    });
    const [localAuthMap, setLocalAuthMap] = useState({});
    const [probingLocal, setProbingLocal] = useState(false);
    const [securityModalOpen, setSecurityModalOpen] = useState(false);
    const probingRef = useRef(false);

    const probeLocalExtension = useCallback(async (forceRefresh = false) => {
        if (probingRef.current) return;
        probingRef.current = true;
        setProbingLocal(true);
        try {
            const info = await getPlatformConnectorInfo();
            setConnectorInfo(info);
            if (info.available && info.localSyncSupported) {
                const map = await checkLocalPlatformAuthStatuses(LOCAL_IDS, {
                    forceRefresh,
                });
                setLocalAuthMap(map || {});
            } else {
                setLocalAuthMap({});
            }
        } catch {
            // Keep previous state if browser connector is busy.
        } finally {
            probingRef.current = false;
            setProbingLocal(false);
        }
    }, []);

    useEffect(() => {
        let active = true;
        getPlatformConnectionStatuses()
            .then((result) => {
                if (active) {
                    setStatuses(result?.connections || {});
                    setProfiles(result?.profiles || {});
                }
            })
            .catch(() => {
                if (active) {
                    setStatuses(
                        Object.fromEntries(
                            PUBLISHING_PLATFORMS.map(({ id }) => [
                                id,
                                "UNAVAILABLE",
                            ]),
                        ),
                    );
                }
            });
        void probeLocalExtension(false);
        return () => {
            active = false;
        };
    }, [probeLocalExtension]);

    useEffect(() => {
        const onWindowVisible = () => {
            if (document.visibilityState === "visible") {
                void probeLocalExtension(true);
            }
        };
        window.addEventListener("focus", onWindowVisible);
        document.addEventListener("visibilitychange", onWindowVisible);
        return () => {
            window.removeEventListener("focus", onWindowVisible);
            document.removeEventListener("visibilitychange", onWindowVisible);
        };
    }, [probeLocalExtension]);

    const localReadyCount = LOCAL_IDS.filter(
        (id) => localAuthMap[id]?.authenticated,
    ).length;

    const connectorReady =
        connectorInfo.available && connectorInfo.localSyncSupported;

    const filterItems = [
        {
            value: "all",
            label: t("profile.platformConnections.tracks.filterAll", {
                count: PUBLISHING_PLATFORMS.length,
            }),
        },
        {
            value: "cloud",
            label: t("profile.platformConnections.tracks.filterCloud", {
                count: CLOUD_PUBLISHING_PLATFORMS.length,
            }),
        },
        {
            value: "local",
            label: t("profile.platformConnections.tracks.filterLocal", {
                count: LOCAL_PUBLISHING_PLATFORMS.length,
            }),
        },
    ];

    const showCloud = trackFilter === "all" || trackFilter === "cloud";
    const showLocal = trackFilter === "all" || trackFilter === "local";

    return (
        <section className="@container space-y-5">
            <div className="flex flex-col gap-3">
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <div className="text-title font-semibold tracking-tight text-ink">
                            {t("profile.platformConnections.title")}
                        </div>
                        <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-micro font-medium ${
                                connectorReady
                                    ? "border-border-subtle bg-success-soft text-success-fg"
                                    : connectorInfo.available
                                      ? "border-border-subtle bg-warning-soft text-warning-fg"
                                      : "border-border-subtle bg-surface-muted text-ink-muted"
                            }`}
                        >
                            <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                    connectorReady
                                        ? "bg-success"
                                        : connectorInfo.available
                                          ? "bg-warning"
                                          : "bg-ink-faint"
                                }`}
                                aria-hidden="true"
                            />
                            {connectorReady
                                ? t(
                                      "profile.platformConnections.connectorStatus.ready",
                                      {
                                          version:
                                              connectorInfo.version || "0.4.0",
                                      },
                                  )
                                : connectorInfo.available
                                  ? t(
                                        "profile.platformConnections.connectorStatus.upgradeNeeded",
                                    )
                                  : t(
                                        "profile.platformConnections.connectorStatus.notInstalled",
                                    )}
                        </span>
                    </div>
                    <div className="mt-1 text-caption text-ink-muted">
                        {t("profile.platformConnections.dualTrackSubtitle")}
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => probeLocalExtension(true)}
                        disabled={probingLocal}
                        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-border-subtle bg-surface px-3 text-caption font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink disabled:opacity-50"
                    >
                        <RefreshCw
                            className={`h-3.5 w-3.5 shrink-0 ${
                                probingLocal ? "animate-spin" : ""
                            }`}
                        />
                        {t("profile.platformConnections.probeLocalAuth")}
                    </button>
                    <a
                        href={EXTENSION_DOWNLOAD_URL}
                        download={EXTENSION_FILENAME}
                        rel="noopener noreferrer"
                        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-brand px-3 text-caption font-medium text-brand-contrast transition-opacity hover:opacity-90"
                    >
                        <Download className="h-3.5 w-3.5 shrink-0" />
                        {t("profile.platformConnections.downloadExtension")}
                    </a>
                    <button
                        type="button"
                        onClick={() => setSecurityModalOpen(true)}
                        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-border-subtle bg-surface px-3 text-caption font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
                    >
                        <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {t("profile.platformConnections.securityDetails")}
                    </button>
                </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
                <SegmentedTabs
                    mode="group"
                    size="sm"
                    layoutId="platform-connections-track-tabs"
                    ariaLabel={t("profile.platformConnections.tracks.ariaLabel")}
                    value={trackFilter}
                    onChange={setTrackFilter}
                    items={filterItems}
                />
            </div>

            {statuses === null ? (
                <PageSkeleton variant="cards" compact />
            ) : (
                <div className="space-y-6">
                    {showCloud ? (
                        <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-border-subtle bg-surface/40 px-4 py-3">
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2 text-body font-semibold text-ink">
                                        <Cloud
                                            className="h-4 w-4 shrink-0 text-success"
                                            aria-hidden="true"
                                        />
                                        <span>
                                            {t(
                                                "profile.platformConnections.tracks.cloudTitle",
                                            )}
                                        </span>
                                    </div>
                                    <div className="mt-0.5 text-caption text-ink-muted">
                                        {t(
                                            "profile.platformConnections.tracks.cloudDescription",
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-3.5 @[560px]:grid-cols-2">
                                {CLOUD_PUBLISHING_PLATFORMS.map((platform) =>
                                    platform.id === "wechat_mp" ? (
                                        <WechatMpConnectionCard
                                            key={platform.id}
                                            displayName={t(platform.nameKey)}
                                            logoSrc={platform.logoSrc}
                                            initialStatus={
                                                statuses[platform.id] ||
                                                "NOT_AUTHORIZED"
                                            }
                                            initialProfile={
                                                profiles[platform.id] || null
                                            }
                                        />
                                    ) : (
                                        <LocalPlatformAuthorizationPanel
                                            key={platform.id}
                                            platform={platform.id}
                                            service={getCloudService(
                                                platform.id,
                                            )}
                                            displayName={t(platform.nameKey)}
                                            logoSrc={platform.logoSrc}
                                            badgeLabel={t(
                                                "profile.platformConnections.tracks.cloudBadge",
                                            )}
                                            initialStatus={
                                                statuses[platform.id] ||
                                                "NOT_AUTHORIZED"
                                            }
                                            initialProfile={
                                                profiles[platform.id] || null
                                            }
                                            compact
                                            commonCopy
                                            extraActions={
                                                platform.id === "juejin"
                                                    ? () => (
                                                          <JuejinCatalogAction />
                                                      )
                                                    : undefined
                                            }
                                        />
                                    ),
                                )}
                            </div>
                        </div>
                    ) : null}

                    {showLocal ? (
                        <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-border-subtle bg-surface/40 px-4 py-3">
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2 text-body font-semibold text-ink">
                                        <Laptop
                                            className="h-4 w-4 shrink-0 text-ink-secondary"
                                            aria-hidden="true"
                                        />
                                        <span>
                                            {t(
                                                "profile.platformConnections.tracks.localTitle",
                                            )}
                                        </span>
                                    </div>
                                    <div className="mt-0.5 text-caption text-ink-muted">
                                        {t(
                                            "profile.platformConnections.tracks.localDescription",
                                        )}
                                    </div>
                                </div>
                                {connectorReady ? (
                                    <span className="rounded-full bg-surface-muted px-2.5 py-1 text-micro font-medium tabular-nums text-ink-secondary">
                                        {t(
                                            "profile.platformConnections.tracks.localReadyCount",
                                            {
                                                ready: localReadyCount,
                                                total: LOCAL_PUBLISHING_PLATFORMS.length,
                                            },
                                        )}
                                    </span>
                                ) : null}
                            </div>

                            <div className="grid grid-cols-1 gap-3.5 @[560px]:grid-cols-2">
                                {LOCAL_PUBLISHING_PLATFORMS.map((platform) => (
                                    <LocalTrackPlatformCard
                                        key={platform.id}
                                        platform={platform.id}
                                        displayName={t(platform.nameKey)}
                                        logoSrc={platform.logoSrc}
                                        formats={platform.formats}
                                        connectorInfo={connectorInfo}
                                        localAuth={localAuthMap[platform.id]}
                                        probing={probingLocal}
                                        onProbe={probeLocalExtension}
                                    />
                                ))}
                            </div>
                        </div>
                    ) : null}
                </div>
            )}

            <Modal
                isOpen={securityModalOpen}
                onClose={() => setSecurityModalOpen(false)}
                title={t("profile.platformConnections.securityDetails")}
                width="max-w-lg"
                height={340}
                footer={
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSecurityModalOpen(false)}
                    >
                        {t("common.aria.close")}
                    </Button>
                }
            >
                <div className="space-y-3 text-body leading-6 text-ink-secondary">
                    <p>{t("profile.platformConnections.extensionHint")}</p>
                    <p>{t("profile.platformConnections.installGuide")}</p>
                    <p className="rounded-xl border border-border-subtle bg-surface p-3 text-caption leading-5 text-ink-muted">
                        {t("profile.platformConnections.securityNote")}
                    </p>
                </div>
            </Modal>
        </section>
    );
};

export default PlatformConnectionsPanel;
