import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
    CheckCircle2,
    Cloud,
    Download,
    ExternalLink,
    Laptop,
    LoaderCircle,
    LogIn,
    RefreshCw,
} from "lucide-react";
import { isRequestCancelled } from "@api";
import { useToast } from "@shared/hooks/useToast";
import { formInputCls } from "@shared/ui/forms/formStyles";
import Modal from "@shared/ui/overlays/Modal";
import Button from "@shared/ui/primitives/Button";
import SegmentedTabs from "@shared/ui/navigation/SegmentedTabs";
import {
    checkLocalPlatformAuthStatuses,
    EXTENSION_DOWNLOAD_URL,
    EXTENSION_FILENAME,
    getLocalSyncDetails,
    getLocalSyncedPlatforms,
    getPlatformConnectorInfo,
    getPlatformLogoSrc,
    LOCAL_PUBLISHING_PLATFORMS,
    markLocalPlatformSynced,
    openLocalPlatformLogin,
    syncArticleViaLocalConnector,
    wechatMpService,
} from "@features/platformIntegrations";
import { blogService } from "../../services/blogService";

const CLOUD_PLATFORMS = [
    {
        id: "csdn",
        name: "CSDN",
        subtitleKey: "articleSync.csdnSubtitle",
        // 实测控制台保存接口 status=2 落草稿箱、status=0 直接公开，两态都可用。
        defaultDelivery: "published",
        logoSrc: getPlatformLogoSrc("csdn"),
        sync: (...args) => blogService.syncToCsdn(...args),
    },
    {
        id: "juejin",
        labelKey: "blogPlans.juejin",
        defaultDelivery: "published",
        logoSrc: getPlatformLogoSrc("juejin"),
        sync: (...args) => blogService.syncToJuejin(...args),
    },
    {
        id: "wechat_mp",
        labelKey: "profile.platformConnections.platforms.wechat_mp",
        subtitleKey: "articleSync.wechatMpSubtitle",
        defaultDelivery: "draft",
        // 群发接口只对已认证账号开放。
        publishNeedsVerified: true,
        publishUnsupportedKey: "articleSync.wechatPublishUnsupported",
        logoSrc: getPlatformLogoSrc("wechat_mp"),
        sync: (id, delivery, config, force) => blogService.syncToWechatMp(id, delivery, config, force),
    },
];

const LOCAL_IDS = LOCAL_PUBLISHING_PLATFORMS.map((item) => item.id);

const PlatformLogo = ({ src, label }) => (
    <span
        className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-lg border border-border-subtle bg-canvas"
        aria-hidden="true"
    >
        {src ? (
            <img
                src={src}
                alt=""
                onError={(event) => event.currentTarget.remove()}
                className="h-4.5 w-4.5 object-contain"
            />
        ) : (
            <span className="text-micro font-semibold text-ink-muted">
                {String(label || "").slice(0, 1)}
            </span>
        )}
    </span>
);

const ArticleSyncModal = ({ post, onClose, onSynced, onCompleted, onWechatReceipt }) => {
    const { t } = useTranslation();
    const sourceIsPublic = post?.status === 1;
    const [includeSourceLink, setIncludeSourceLink] = useState(false);
    const [selected, setSelected] = useState([]);
    const [completed, setCompleted] = useState(() =>
        Object.fromEntries(
            getLocalSyncedPlatforms(post?.id).map((id) => [id, true]),
        ),
    );
    const [syncUrls, setSyncUrls] = useState(() => {
        const details = getLocalSyncDetails(post?.id);
        return Object.fromEntries(
            Object.entries(details)
                .filter(([, item]) => item?.url)
                .map(([id, item]) => [id, item.url]),
        );
    });
    // 本次会话刚同步出来的形态；列表还没重载时 platformSync 是旧的，靠它才不会把新草稿误判成已发布。
    const [syncedDelivery, setSyncedDelivery] = useState({});
    const [syncPublished, setSyncPublished] = useState(() => {
        const details = getLocalSyncDetails(post?.id);
        return Object.fromEntries(
            Object.entries(details)
                .filter(([, item]) => item?.published)
                .map(([id]) => [id, true]),
        );
    });
    const [progressNotes, setProgressNotes] = useState({});
    const [activeSyncId, setActiveSyncId] = useState("");
    const [localDeliveryMode, setLocalDeliveryMode] = useState("draft");
    const [localFormats, setLocalFormats] = useState({ douyin: "imageText" });
    const [cloudDelivery, setCloudDelivery] = useState(() =>
        Object.fromEntries(
            CLOUD_PLATFORMS.map((item) => [item.id, item.defaultDelivery]),
        ),
    );
    // 公众号只有认证账号能直接群发；未认证时把「直接发布」置灰。
    const [wechatVerified, setWechatVerified] = useState(false);
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);
    const [probing, setProbing] = useState(false);
    const [connectorInfo, setConnectorInfo] = useState({
        available: false,
        version: null,
        localSyncSupported: false,
    });
    const [localAuthMap, setLocalAuthMap] = useState({});
    const syncingRef = useRef(false);
    const toast = useToast();
    const [savingLink, setSavingLink] = useState(false);
    const [wechatRecord, setWechatRecord] = useState(() =>
        post?.platformSync?.find((item) => item.platform === "wechat_mp"),
    );
    const [publishedUrl, setPublishedUrl] = useState(() =>
        wechatRecord?.kind === "published" ? wechatRecord.url || "" : "",
    );
    const saveLink = async (event) => {
        event.preventDefault();
        if (syncingRef.current || !publishedUrl.trim() || !wechatRecord?.externalId) return;
        syncingRef.current = true;
        setSavingLink(true);
        try {
            await blogService.updateBlog(post.id, {
                wechatPublishedUrl: publishedUrl.trim(),
                wechatExternalId: wechatRecord.externalId,
            }, { _silent: true });
            setSyncedDelivery((current) => ({ ...current, wechat_mp: "published" }));
            setSelected((current) => current.filter((id) => id !== "wechat_mp"));
            onWechatReceipt?.({ ...wechatRecord, platform: "wechat_mp", url: publishedUrl.trim(), kind: "published" });
            toast.success(t("articleSync.linkSaved"));
            await onCompleted?.();
            onClose();
        } catch (error) {
            if (!isRequestCancelled(error)) toast.error(error?.response?.data?.message || t("articleSync.linkFailed"));
        } finally {
            syncingRef.current = false;
            setSavingLink(false);
        }
    };
    const abortControllerRef = useRef(null);

    const cancelSync = useCallback(() => {
        abortControllerRef.current?.abort();
    }, []);

    const probeConnector = useCallback(async (forceRefresh = false) => {
        setProbing(true);
        try {
            const info = await getPlatformConnectorInfo();
            setConnectorInfo(info);
            if (info.available && info.localSyncSupported) {
                const statuses = await checkLocalPlatformAuthStatuses(
                    LOCAL_IDS,
                    { forceRefresh },
                );
                setLocalAuthMap(statuses || {});
            }
        } catch {
            // Connector may not be installed in the current browser.
        } finally {
            setProbing(false);
        }
    }, []);

    useEffect(() => {
        void probeConnector(false);
    }, [probeConnector]);

    useEffect(() => {
        let active = true;
        wechatMpService
            .getConfig()
            .then((data) => {
                if (!active) return;
                const verified = data?.accountType === "verified";
                setWechatVerified(verified);
                // 已配置为群发的账号默认沿用「直接发布」，其余默认存草稿。
                setCloudDelivery((current) => ({
                    ...current,
                    wechat_mp:
                        verified && data?.publishAction === "freepublish"
                            ? "published"
                            : "draft",
                }));
            })
            .catch(() => {
                // 读不到配置就按未认证处理，避免把文章误发出去。
            });
        return () => {
            active = false;
        };
    }, []);

    // 账本给的 platformSync 才是权威来源，旧布尔标记只作兜底；否则弹窗会把已同步的平台当成没同步过。
    const isSynced = (id) => {
        if (
            Array.isArray(post?.platformSync) &&
            post.platformSync.some((item) => item.platform === id)
        ) {
            return true;
        }
        return Boolean(
            post[`${id}Synced`] ||
                (id === "wechat_mp" && post.wechatMpSynced) ||
                completed[id],
        );
    };
    // 账本里记的投放形态决定能不能原地覆盖：草稿可以，已发布文章没有可复用标识。
    const syncedKind = (id) => {
        if (syncedDelivery[id] === "draft" || syncedDelivery[id] === "published")
            return syncedDelivery[id];
        const entry = Array.isArray(post?.platformSync)
            ? post.platformSync.find((item) => item.platform === id)
            : null;
        if (entry?.kind === "draft" || entry?.kind === "published")
            return entry.kind;
        return id === "wechat_mp" ? "draft" : "published";
    };
    // CSDN 保存接口没有可复用的文章标识，重复同步只会再发一篇公开文章。
    const canResync = (id) => id !== "csdn" && syncedKind(id) === "draft";
    // 锁死的原因不一样：CSDN 是多发一篇，掘金已发布是改不回草稿。
    const resyncBlockedKey = (id) =>
        id === "csdn" ? "articleSync.resyncUnsupported" : "articleSync.resyncPublishedUnsupported";
    const pending = selected.filter((id) => !isSynced(id) || canResync(id));
    const connectorReady =
        connectorInfo.available && connectorInfo.localSyncSupported;

    const loggedInLocalIds = useMemo(
        () =>
            LOCAL_IDS.filter(
                (id) =>
                    localAuthMap[id]?.authenticated &&
                    !(post[`${id}Synced`] || completed[id]),
            ),
        [completed, localAuthMap, post],
    );

    const toggleSelection = (id, checked) => {
        setSelected((current) =>
            checked
                ? current.includes(id)
                    ? current
                    : [...current, id]
                : current.filter((value) => value !== id),
        );
    };

    const selectAllLoggedInLocal = () => {
        setSelected((current) => [
            ...new Set([...current, ...loggedInLocalIds]),
        ]);
    };

    const close = () => {
        if (!syncingRef.current) onClose();
    };

    const handleGoLogin = async (event, platformId) => {
        event.preventDefault();
        event.stopPropagation();
        try {
            await openLocalPlatformLogin(platformId);
        } catch {
            // Ignored if connector closed.
        }
    };

    const confirm = async () => {
        if (syncingRef.current || !pending.length) return;
        syncingRef.current = true;
        const controller = new AbortController();
        abortControllerRef.current = controller;
        setBusy(true);
        let changed = false;
        let resolvedArticle = null;

        const ensureArticleContent = async () => {
            if (resolvedArticle) return resolvedArticle;
            if (post?.content || post?.markdown) {
                resolvedArticle = post;
                return resolvedArticle;
            }
            if (typeof blogService.getMyBlogById === "function" && post?.id) {
                try {
                    const detail = await blogService.getMyBlogById(post.id, {
                        _silent: true,
                    });
                    resolvedArticle = detail || post;
                    return resolvedArticle;
                } catch {
                    resolvedArticle = post;
                    return resolvedArticle;
                }
            }
            resolvedArticle = post;
            return resolvedArticle;
        };

        try {
            for (const id of pending) {
                if (controller.signal.aborted) break;
                const cloudPlatform = CLOUD_PLATFORMS.find(
                    (item) => item.id === id,
                );
                setErrors((current) => ({ ...current, [id]: "" }));

                if (cloudPlatform) {
                    // 已同步的草稿走覆盖：形态锁定为账本里记的那一态，避免把已发布文章改回草稿。
                    const resync = isSynced(id) && canResync(id);
                    const delivery = id === "wechat_mp" && isPicturePost
                        ? "draft" : resync ? syncedKind(id) : cloudDelivery[id];
                    if (
                        cloudPlatform.publishNeedsVerified &&
                        delivery === "published" &&
                        !wechatVerified
                    ) {
                        setErrors((current) => ({
                            ...current,
                            [id]: t("articleSync.wechatPublishUnsupported"),
                        }));
                        continue;
                    }
                    try {
                        const res = await cloudPlatform.sync(
                            post.id,
                            delivery,
                            {
                                _silent: true,
                            },
                            resync,
                            ...(sourceIsPublic && includeSourceLink && (id === "csdn" || id === "juejin") ? [true] : []),
                        );
                        setCompleted((current) => ({ ...current, [id]: true }));
                        if (id === "wechat_mp") {
                            setWechatRecord(res);
                            if (res?.externalId) onWechatReceipt?.({
                                ...res, platform: "wechat_mp", kind: res.delivery || delivery,
                            });
                            setPublishedUrl(res?.delivery === "published" ? res.url || "" : "");
                        }
                        setSyncedDelivery((current) => ({
                            ...current,
                            [id]:
                                res?.delivery === "draft" ||
                                res?.delivery === "published"
                                    ? res.delivery
                                    : delivery,
                        }));
                        if (res?.url) {
                            setSyncUrls((current) => ({
                                ...current,
                                [id]: res.url,
                            }));
                        }
                        changed = true;
                        onSynced?.(id);
                    } catch (error) {
                        setErrors((current) => ({
                            ...current,
                            [id]:
                                error?.response?.data?.message ||
                                error?.message ||
                                t("articleSync.failed"),
                        }));
                    }
                    continue;
                }

                // High-risk platform -> Browser extension local-browser delivery
                if (!connectorReady) {
                    setErrors((current) => ({
                        ...current,
                        [id]: t("articleSync.localExtensionRequired"),
                    }));
                    continue;
                }

                try {
                    setActiveSyncId(id);
                    setProgressNotes((current) => ({
                        ...current,
                        [id]: t("articleSync.syncingStage"),
                    }));
                    const fullArticle = await ensureArticleContent();
                    const result = await syncArticleViaLocalConnector(
                        id,
                        fullArticle,
                        {
                            mode: localDeliveryMode,
                            format: localFormats[id],
                            signal: controller.signal,
                            onProgress: (evt) => {
                                if (evt?.message) {
                                    setProgressNotes((current) => ({
                                        ...current,
                                        [id]: evt.message,
                                    }));
                                }
                            },
                        },
                    );
                    setCompleted((current) => ({ ...current, [id]: true }));
                    if (result?.url) {
                        setSyncUrls((current) => ({
                            ...current,
                            [id]: result.url,
                        }));
                    }
                    if (result?.draftOnly === false) {
                        setSyncPublished((current) => ({
                            ...current,
                            [id]: true,
                        }));
                    }
                    setProgressNotes((current) => ({ ...current, [id]: "" }));
                    markLocalPlatformSynced(post.id, id, {
                        url: result?.url || null,
                        published: result?.draftOnly === false,
                    });
                    changed = true;
                    onSynced?.(id);
                } catch (error) {
                    const code = error?.code || error?.message;
                    if (
                        code === "LOCAL_SYNC_CANCELLED" ||
                        controller.signal.aborted
                    ) {
                        setProgressNotes((current) => ({
                            ...current,
                            [id]: "",
                        }));
                        setErrors((current) => ({
                            ...current,
                            [id]: t("articleSync.localSyncCancelled"),
                        }));
                        break;
                    }
                    const msg =
                        code === "LOCAL_SESSION_MISSING"
                            ? t("articleSync.localSessionMissing")
                            : error?.message &&
                                error.message !== "LOCAL_SYNC_FAILED" &&
                                error.message !==
                                    "Browser connector is not available"
                              ? error.message
                              : t("articleSync.localSyncFailed");
                    setProgressNotes((current) => ({ ...current, [id]: "" }));
                    setErrors((current) => ({
                        ...current,
                        [id]: msg,
                    }));
                } finally {
                    setActiveSyncId("");
                }
            }
            if (changed) await onCompleted?.();
        } finally {
            abortControllerRef.current = null;
            syncingRef.current = false;
            setBusy(false);
        }
    };

    const isPicturePost = post?.postType === "picture" ||
        (!post?.postType && /<!--\s*post[_-]?type\s*:\s*(?:picture|newspic|gallery)\s*-->/i.test(post?.content || ""));
    return (
        <Modal
            isOpen
            onClose={close}
            title={t("articleSync.title")}
            width="max-w-2xl"
            height={580}
            footer={
                <>
                    {busy ? (
                        <Button
                            variant="ghost"
                            onClick={cancelSync}
                            className="text-danger-fg hover:text-danger-fg"
                        >
                            {t("articleSync.cancelSync")}
                        </Button>
                    ) : (
                        <Button variant="ghost" onClick={close}>
                            {t("common.close")}
                        </Button>
                    )}
                    <Button
                        variant="ink"
                        loading={busy}
                        disabled={savingLink || !pending.length}
                        onClick={confirm}
                    >
                        {t("articleSync.confirm")}
                    </Button>
                </>
            }
        >
            <div
                className="truncate text-body font-semibold text-ink"
                title={post.title}
            >
                {post.title}
            </div>
            <div className="mt-1 text-caption text-ink-muted">
                {t("articleSync.dualTrackHint")}
            </div>

            {wechatRecord?.externalId && (
                <form onSubmit={saveLink} className="mt-4 flex flex-wrap items-end gap-2">
                    <label className="min-w-0 flex-1 basis-56 text-caption font-medium text-ink">
                        {t("articleSync.wechatPublishedLink")}
                        <input
                            type="url"
                            required
                            maxLength={2048}
                            disabled={busy || savingLink}
                            value={publishedUrl}
                            onChange={(event) => setPublishedUrl(event.target.value)}
                            className={formInputCls}
                            placeholder="https://mp.weixin.qq.com/s/…"
                        />
                    </label>
                    <Button type="submit" loading={savingLink} disabled={busy || !publishedUrl.trim()}>
                        {t("articleSync.saveLink")}
                    </Button>
                </form>
            )}
            <div className="mt-4 space-y-5">
                {/* Track 1: Low-risk Cloud Delivery */}
                <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-caption font-semibold text-ink">
                            <Cloud
                                className="h-3.5 w-3.5 text-success"
                                aria-hidden="true"
                            />
                            <span>{t("articleSync.cloudSectionTitle")}</span>
                        </div>
                        <span className="rounded-full bg-success-soft px-2 py-0.5 text-micro font-medium text-success-fg">
                            {t("articleSync.cloudSectionBadge")}
                        </span>
                    </div>

                    {pending.some((id) => id === "csdn" || id === "juejin") && (
                        <label className="mb-3 flex items-center gap-2 text-sm">
                            <input
                                type="checkbox"
                                checked={sourceIsPublic && includeSourceLink}
                                disabled={busy || !sourceIsPublic}
                                onChange={(event) => setIncludeSourceLink(event.target.checked)}
                            />
                            {t("articleSync.includeSourceLink")}
                        </label>
                    )}
                    <div className="grid gap-2.5 sm:grid-cols-2">
                        {CLOUD_PLATFORMS.map(({
                            id, name, labelKey, subtitleKey, logoSrc,
                            draftUnsupportedKey, publishNeedsVerified, publishUnsupportedKey,
                        }) => {
                            const synced = isSynced(id);
                            const resyncable = synced && canResync(id);
                            // 已同步且不可覆盖的平台锁死；可覆盖的草稿允许重新勾选，走原地更新。
                            const locked = synced && !resyncable;
                            const checked = synced
                                ? !resyncable || selected.includes(id)
                                : selected.includes(id);
                            const label = name || t(labelKey);
                            const syncUrl = syncUrls[id];
                            const restrictionKey = draftUnsupportedKey
                                || (publishNeedsVerified && !wechatVerified ? publishUnsupportedKey : null);
                            return (
                                <div key={id}>
                                    <label
                                        className={`flex items-center gap-2.5 rounded-card border px-3.5 py-3 transition-colors ${
                                            locked
                                                ? "cursor-default border-border-subtle bg-surface-muted/70 text-ink-muted"
                                                : checked
                                                  ? "cursor-pointer border-border-strong bg-surface text-ink shadow-subtle"
                                                  : "cursor-pointer border-border bg-canvas text-ink hover:border-border-strong hover:bg-surface/60"
                                        }`}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={checked}
                                            disabled={locked || busy}
                                            onChange={(event) =>
                                                toggleSelection(
                                                    id,
                                                    event.target.checked,
                                                )
                                            }
                                            className="h-4 w-4 rounded border-border accent-ink"
                                        />
                                        <PlatformLogo
                                            src={logoSrc}
                                            label={label}
                                        />
                                        <div className="min-w-0 flex-1">
                                            <div className="flex min-w-0 items-center gap-1.5">
                                                <span className="truncate text-body font-medium">
                                                    {label}
                                                </span>
                                            </div>
                                            {subtitleKey ? (
                                                <div className="truncate text-micro text-ink-muted">
                                                    {id === "wechat_mp" && isPicturePost
                                                        ? t("articleSync.wechatMpPictureSubtitle")
                                                        : t(subtitleKey)}
                                                </div>
                                            ) : null}
                                        </div>
                                        {synced ? (
                                            syncUrl ? (
                                                <a
                                                    href={syncUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    onClick={(e) =>
                                                        e.stopPropagation()
                                                    }
                                                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-micro font-medium text-success-fg hover:underline"
                                                >
                                                    <ExternalLink className="h-3 w-3" />
                                                    {t("articleSync.openDraft")}
                                                </a>
                                            ) : (
                                                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-micro font-medium text-success-fg">
                                                    <CheckCircle2
                                                        className="h-3 w-3"
                                                        aria-hidden="true"
                                                    />
                                                    {t("articleSync.synced")}
                                                </span>
                                            )
                                        ) : null}
                                    </label>
                                    {resyncable ? (
                                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 pl-1">
                                            <span className="rounded-full bg-warning-soft px-1.5 py-0.5 text-micro font-medium text-warning-fg">
                                                {t(
                                                    "articleSync.resyncBadge",
                                                    "重新同步",
                                                )}
                                            </span>
                                            <span className="text-micro text-ink-faint">
                                                {t(
                                                    id === "wechat_mp" && isPicturePost
                                                        ? "articleSync.pictureResync"
                                                        : "articleSync.resyncOverwriteHint",
                                                    "勾选后覆盖平台上现有的草稿",
                                                )}
                                            </span>
                                        </div>
                                    ) : null}
                                    {locked ? (
                                        <div className="mt-1.5 pl-1 text-micro text-ink-faint">
                                            {t(
                                                resyncBlockedKey(id),
                                                "重复同步会新增一篇公开文章，暂不支持覆盖",
                                            )}
                                        </div>
                                    ) : null}
                                    {!synced ? (
                                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 pl-1">
                                            <span className="text-micro text-ink-faint">
                                                {t("articleSync.deliveryLabel")}
                                            </span>
                                            <SegmentedTabs
                                                mode="group"
                                                size="sm"
                                                layoutId={`cloud-sync-delivery-${id}`}
                                                ariaLabel={t("articleSync.deliveryLabel")}
                                                value={id === "wechat_mp" && isPicturePost ? "draft" : cloudDelivery[id]}
                                                onChange={(next) =>
                                                    setCloudDelivery(
                                                        (current) => ({
                                                            ...current,
                                                            [id]: next,
                                                        }),
                                                    )
                                                }
                                                items={[
                                                    {
                                                        value: "draft",
                                                        label: t(
                                                            "articleSync.localModeDraft",
                                                        ),
                                                        disabled:
                                                            Boolean(
                                                                draftUnsupportedKey,
                                                            ) || busy,
                                                    },
                                                    {
                                                        value: "published",
                                                        label: t(
                                                            "articleSync.localModePublish",
                                                        ),
                                                        disabled:
                                                            (id === "wechat_mp" && isPicturePost) ||
                                                            (publishNeedsVerified &&
                                                                !wechatVerified) ||
                                                            busy,
                                                    },
                                                ]}
                                            />
                                            {restrictionKey ? (
                                                <span className="text-micro text-ink-faint">
                                                    {t(restrictionKey)}
                                                </span>
                                            ) : null}
                                        </div>
                                    ) : null}
                                    {errors[id] ? (
                                        <div
                                            role="alert"
                                            className="mt-1.5 text-caption text-danger-fg"
                                        >
                                            {errors[id]}
                                        </div>
                                    ) : null}
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* Track 2: High-risk Local Browser Extension Delivery */}
                <div className="space-y-2.5 border-t border-border-subtle pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-caption font-semibold text-ink">
                            <Laptop
                                className="h-3.5 w-3.5 text-ink-secondary"
                                aria-hidden="true"
                            />
                            <span>{t("articleSync.localSectionTitle")}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                            <SegmentedTabs
                                mode="group"
                                size="sm"
                                layoutId="local-sync-delivery-mode"
                                ariaLabel={t("articleSync.localSectionTitle")}
                                value={localDeliveryMode}
                                onChange={setLocalDeliveryMode}
                                items={[
                                    {
                                        value: "draft",
                                        label: t("articleSync.localModeDraft"),
                                    },
                                    {
                                        value: "publish",
                                        label: t(
                                            "articleSync.localModePublish",
                                        ),
                                    },
                                ]}
                            />
                            {connectorReady && loggedInLocalIds.length > 0 ? (
                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={selectAllLoggedInLocal}
                                    className="rounded-full border border-border-subtle bg-surface px-2.5 py-0.5 text-micro font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink disabled:opacity-50"
                                >
                                    {t("articleSync.selectLoggedIn", {
                                        count: loggedInLocalIds.length,
                                    })}
                                </button>
                            ) : null}
                            <button
                                type="button"
                                disabled={probing || busy}
                                onClick={() => probeConnector(true)}
                                className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface px-2.5 py-0.5 text-micro font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink disabled:opacity-50"
                            >
                                <RefreshCw
                                    className={`h-3 w-3 ${
                                        probing ? "animate-spin" : ""
                                    }`}
                                />
                                {t("articleSync.refreshLocalAuth")}
                            </button>
                            {!connectorReady ? (
                                <a
                                    href={EXTENSION_DOWNLOAD_URL}
                                    download={EXTENSION_FILENAME}
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 rounded-full bg-brand px-2.5 py-0.5 text-micro font-medium text-brand-contrast transition-opacity hover:opacity-90"
                                >
                                    <Download className="h-3 w-3" />
                                    {t(
                                        "profile.platformConnections.downloadExtension",
                                    )}
                                </a>
                            ) : null}
                        </div>
                    </div>

                    <div className="text-micro text-ink-muted">
                        {connectorReady
                            ? t("articleSync.localReadyBanner")
                            : t("articleSync.localMissingBanner")}
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2">
                        {LOCAL_PUBLISHING_PLATFORMS.map(
                            ({ id, nameKey, logoSrc }) => {
                                const synced = isSynced(id);
                                const checked = synced || selected.includes(id);
                                const label = t(nameKey);
                                const auth = localAuthMap[id];
                                const loggedIn = Boolean(auth?.authenticated);
                                const syncUrl = syncUrls[id];

                                return (
                                    <div key={id}>
                                        <label
                                            className={`flex cursor-pointer items-center gap-2.5 rounded-card border px-3 py-2.5 transition-colors ${
                                                synced
                                                    ? "cursor-default border-border-subtle bg-surface-muted/70 text-ink-muted"
                                                    : checked
                                                      ? "border-border-strong bg-surface text-ink shadow-subtle"
                                                      : "border-border bg-canvas text-ink hover:border-border-strong hover:bg-surface/60"
                                            }`}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={checked}
                                                disabled={synced || busy}
                                                onChange={(event) =>
                                                    toggleSelection(
                                                        id,
                                                        event.target.checked,
                                                    )
                                                }
                                                className="h-4 w-4 rounded border-border accent-ink"
                                            />
                                            <PlatformLogo
                                                src={logoSrc}
                                                label={label}
                                            />
                                            <div className="min-w-0 flex-1">
                                                <div className="truncate text-caption font-medium">
                                                    {label}
                                                </div>
                                                <div className="truncate text-micro text-ink-muted">
                                                    {progressNotes[id]
                                                        ? progressNotes[id]
                                                        : connectorReady
                                                          ? loggedIn
                                                              ? auth?.nickname ||
                                                                t(
                                                                    "articleSync.localLoggedIn",
                                                                )
                                                              : t(
                                                                    "articleSync.localNotLoggedIn",
                                                                )
                                                          : t(
                                                                "articleSync.localNeedExtension",
                                                            )}
                                                </div>
                                            </div>
                                            {activeSyncId === id ? (
                                                <LoaderCircle className="h-4 w-4 shrink-0 animate-spin text-ink-secondary" />
                                            ) : synced ? (
                                                syncUrl ? (
                                                    <a
                                                        href={syncUrl}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        onClick={(e) =>
                                                            e.stopPropagation()
                                                        }
                                                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-micro font-medium text-success-fg hover:underline"
                                                    >
                                                        <ExternalLink className="h-3 w-3" />
                                                        {t(
                                                            syncPublished[id]
                                                                ? "articleSync.openPublished"
                                                                : "articleSync.openDraft",
                                                        )}
                                                    </a>
                                                ) : (
                                                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-micro font-medium text-success-fg">
                                                        <CheckCircle2
                                                            className="h-3 w-3"
                                                            aria-hidden="true"
                                                        />
                                                        {t("articleSync.synced")}
                                                    </span>
                                                )
                                            ) : connectorReady && !loggedIn ? (
                                                <button
                                                    type="button"
                                                    onClick={(e) =>
                                                        handleGoLogin(e, id)
                                                    }
                                                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border-subtle bg-surface px-2 py-0.5 text-micro font-medium text-ink-secondary hover:border-border-strong hover:text-ink"
                                                >
                                                    <LogIn className="h-3 w-3" />
                                                    {t("articleSync.goLogin")}
                                                </button>
                                            ) : connectorReady && loggedIn ? (
                                                <span className="h-2 w-2 shrink-0 rounded-full bg-success" />
                                            ) : null}
                                        </label>
                                        {id === "douyin" &&
                                        checked &&
                                        !synced ? (
                                            <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface/60 px-2.5 py-1.5 text-micro">
                                                <span className="text-ink-muted">
                                                    {t(
                                                        "articleSync.formatLabel",
                                                    )}
                                                </span>
                                                <div className="inline-flex rounded-full border border-border-subtle bg-canvas p-0.5">
                                                    {[
                                                        {
                                                            value: "imageText",
                                                            label: t(
                                                                "articleSync.formatImageText",
                                                            ),
                                                        },
                                                        {
                                                            value: "longArticle",
                                                            label: t(
                                                                "articleSync.formatLongArticle",
                                                            ),
                                                        },
                                                    ].map((opt) => {
                                                        const active =
                                                            (localFormats[id] ||
                                                                "imageText") ===
                                                            opt.value;
                                                        return (
                                                            <button
                                                                key={opt.value}
                                                                type="button"
                                                                disabled={busy}
                                                                onClick={() =>
                                                                    setLocalFormats(
                                                                        (
                                                                            cur,
                                                                        ) => ({
                                                                            ...cur,
                                                                            [id]: opt.value,
                                                                        }),
                                                                    )
                                                                }
                                                                className={`rounded-full px-2.5 py-0.5 font-medium transition-colors ${
                                                                    active
                                                                        ? "bg-ink text-canvas"
                                                                        : "text-ink-muted hover:text-ink"
                                                                }`}
                                                            >
                                                                {opt.label}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        ) : null}
                                        {errors[id] ? (
                                            <div
                                                role="alert"
                                                className="mt-1 text-micro text-danger-fg"
                                            >
                                                {errors[id]}
                                            </div>
                                        ) : null}
                                    </div>
                                );
                            },
                        )}
                    </div>
                </div>
            </div>
        </Modal>
    );
};

export default ArticleSyncModal;
