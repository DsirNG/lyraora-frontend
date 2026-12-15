export function mediaDownloadUrl(url) {
    if (!url) return url;
    try {
        const parsed = new URL(url, window.location.origin);
        if (
            [
                window.location.origin,
                "https://api.xiaodongding.dpdns.org",
            ].includes(parsed.origin) &&
            parsed.pathname.startsWith("/api/public/blog/media/")
        ) {
            return new URL(
                parsed.pathname.replace(
                    "/api/public/blog/media/",
                    "/media-original/",
                ),
                window.location.origin,
            ).href;
        }
    } catch {
        /* leave non-platform links unchanged */
    }
    return url;
}
