export function parseSafeHttpUrl(rawUrl) {
    if (typeof rawUrl !== "string") return null;
    try {
        const parsed = new URL(rawUrl.trim());
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
            return null;
        }
        return parsed;
    } catch {
        return null;
    }
}

export function getSiteHostname(rawUrl) {
    const parsed = parseSafeHttpUrl(rawUrl);
    if (!parsed) return "";
    return parsed.hostname.replace(/^www\./i, "");
}
