const prefix = '#topic-board=';

// Treat fragments as untrusted, even when they look like connector output.
export function parseBoardDraft(hash, now = Date.now()) {
    if (!hash.startsWith(prefix) || hash.length > 24000) return null;
    try {
        const { platform, observedAt, items } = JSON.parse(decodeURIComponent(hash.slice(prefix.length)));
        if (!['zhihu', 'xiaohongshu'].includes(platform) || !Number.isSafeInteger(observedAt)
            || observedAt > now + 60000 || now - observedAt > 1800000
            || !Array.isArray(items) || !items.length || items.length > 10) return null;
        const rows = [];
        for (const { rank, title, url } of items) {
            if (!Number.isInteger(rank) || rank < 1 || rank > 100 || rows.some(row => row.rank === rank)
                || typeof title !== 'string' || !title.trim() || title.length > 140
                || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(title)) return null;
            // Avoid activating mentions from an external title.
            const row = { rank, title: title.replaceAll('@', '＠') };
            if (platform === 'zhihu') {
                if (typeof url !== 'string' || !/^https:\/\/www\.zhihu\.com\/question\/\d{1,24}$/.test(url)) return null;
                row.url = url;
            }
            rows.push(row);
        }
        return JSON.stringify({ platform, observedAt: new Date(observedAt).toISOString(), items: rows });
    } catch {
        return null;
    }
}
