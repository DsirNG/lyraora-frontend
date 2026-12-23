import { getPlatformLogoSrc } from "./platformLogos";

export const EXTENSION_FILENAME = "lyraora-platform-connector.zip";
export const EXTENSION_DOWNLOAD_URL =
    import.meta.env.VITE_PLATFORM_EXTENSION_DOWNLOAD_URL ||
    `/downloads/${EXTENSION_FILENAME}`;

export const PUBLISHING_TRACK = {
    CLOUD: "cloud",
    LOCAL: "local",
};

const RAW_PLATFORMS = [
    { id: "csdn", track: PUBLISHING_TRACK.CLOUD, scheduledSupported: true },
    { id: "juejin", track: PUBLISHING_TRACK.CLOUD, scheduledSupported: true },
    { id: "wechat_mp", track: PUBLISHING_TRACK.CLOUD, scheduledSupported: true },
    { id: "zhihu", track: PUBLISHING_TRACK.LOCAL, scheduledSupported: false },
    {
        id: "xiaohongshu",
        track: PUBLISHING_TRACK.LOCAL,
        scheduledSupported: false,
        formats: ["longArticle", "imageText"],
    },
    {
        id: "douyin",
        track: PUBLISHING_TRACK.LOCAL,
        scheduledSupported: false,
        formats: ["longArticle", "imageText"],
    },
    { id: "toutiao", track: PUBLISHING_TRACK.LOCAL, scheduledSupported: false },
    { id: "baijiahao", track: PUBLISHING_TRACK.LOCAL, scheduledSupported: false },
    { id: "weibo", track: PUBLISHING_TRACK.LOCAL, scheduledSupported: false },
    { id: "bilibili", track: PUBLISHING_TRACK.LOCAL, scheduledSupported: false },
    { id: "cnblogs", track: PUBLISHING_TRACK.LOCAL, scheduledSupported: false },
    { id: "51cto", track: PUBLISHING_TRACK.LOCAL, scheduledSupported: false },
    { id: "jianshu", track: PUBLISHING_TRACK.LOCAL, scheduledSupported: false },
    { id: "segmentfault", track: PUBLISHING_TRACK.LOCAL, scheduledSupported: false },
    { id: "oschina", track: PUBLISHING_TRACK.LOCAL, scheduledSupported: false },
    { id: "tencent_dev", track: PUBLISHING_TRACK.LOCAL, scheduledSupported: false },
    { id: "aliyun_dev", track: PUBLISHING_TRACK.LOCAL, scheduledSupported: false },
];

export const PUBLISHING_PLATFORMS = RAW_PLATFORMS.map((item) => ({
    ...item,
    nameKey: `profile.platformConnections.platforms.${item.id}`,
    logoSrc: getPlatformLogoSrc(item.id),
}));

export const CLOUD_PUBLISHING_PLATFORMS = PUBLISHING_PLATFORMS.filter(
    (item) => item.track === PUBLISHING_TRACK.CLOUD,
);

export const LOCAL_PUBLISHING_PLATFORMS = PUBLISHING_PLATFORMS.filter(
    (item) => item.track === PUBLISHING_TRACK.LOCAL,
);

const LOCAL_SYNC_STORAGE_KEY = "dinqorai:localSyncedPlatforms";
const LOCAL_SYNC_DETAILS_KEY = "dinqorai:localSyncDetails";

export const getLocalSyncedPlatforms = (postId) => {
    if (!postId || typeof window === "undefined") return [];
    try {
        const raw = window.localStorage.getItem(LOCAL_SYNC_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        const list = parsed?.[String(postId)];
        return Array.isArray(list) ? list : [];
    } catch {
        return [];
    }
};

export const getLocalSyncDetails = (postId) => {
    if (!postId || typeof window === "undefined") return {};
    try {
        const raw = window.localStorage.getItem(LOCAL_SYNC_DETAILS_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        const details = parsed?.[String(postId)];
        return details && typeof details === "object" && !Array.isArray(details)
            ? details
            : {};
    } catch {
        return {};
    }
};

export const markLocalPlatformSynced = (
    postId,
    platformId,
    { url = null, published = false } = {},
) => {
    if (!postId || !platformId || typeof window === "undefined") return;
    try {
        const raw = window.localStorage.getItem(LOCAL_SYNC_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        const key = String(postId);
        const existing = Array.isArray(parsed[key]) ? parsed[key] : [];
        if (!existing.includes(platformId)) {
            parsed[key] = [...existing, platformId];
            window.localStorage.setItem(
                LOCAL_SYNC_STORAGE_KEY,
                JSON.stringify(parsed),
            );
        }

        const rawDetails = window.localStorage.getItem(LOCAL_SYNC_DETAILS_KEY);
        const parsedDetails = rawDetails ? JSON.parse(rawDetails) : {};
        const postDetails =
            parsedDetails[key] && typeof parsedDetails[key] === "object"
                ? parsedDetails[key]
                : {};
        postDetails[platformId] = {
            url:
                typeof url === "string" && /^https?:\/\//i.test(url)
                    ? url
                    : postDetails[platformId]?.url || null,
            published: Boolean(published),
            syncedAt: Date.now(),
        };
        parsedDetails[key] = postDetails;
        window.localStorage.setItem(
            LOCAL_SYNC_DETAILS_KEY,
            JSON.stringify(parsedDetails),
        );
    } catch {
        // Ignore storage quota or private-mode failures.
    }
};
