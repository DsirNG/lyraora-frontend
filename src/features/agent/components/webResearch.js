import { objectPayload } from "./resultCardModel";

export const isWebResearchTool = (tool) => tool === "search_web" || tool === "read_webpage";

export function safeSourceUrl(value) {
    if (typeof value !== "string" || value.length > 2000) return "";
    try {
        const url = new URL(value);
        return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password
            ? url.href : "";
    } catch {
        return "";
    }
}

export function webResearchResult(raw) {
    const wrapper = objectPayload(raw);
    const result = objectPayload(wrapper.result ?? wrapper);
    const data = objectPayload(result.data ?? result);
    const seen = new Set();
    const sources = (Array.isArray(data.results) ? data.results : []).slice(0, 8).flatMap((source) => {
        const url = safeSourceUrl(source?.url);
        if (!url || seen.has(url)) return [];
        seen.add(url);
        return [{
            url,
            host: new URL(url).hostname.replace(/^www\./i, ""),
            title: typeof source.title === "string" ? source.title.trim().slice(0, 300) : "",
        }];
    });
    return {
        sources,
        failed: wrapper.ok === false || result.ok === false || data.ok === false,
        errorCode: typeof data.errorCode === "string" && /^WEB_[A-Z_]+$/.test(data.errorCode)
            ? data.errorCode : "WEB_PROVIDER_UNAVAILABLE",
        query: typeof data.query === "string" ? data.query.slice(0, 500) : "",
        url: safeSourceUrl(data.url || result.url || wrapper.url),
    };
}
