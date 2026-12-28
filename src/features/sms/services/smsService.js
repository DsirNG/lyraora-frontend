import http from "@api";
import { SMS_REGIONS } from "./smsRegions";

const regionNames = {
    en: new Intl.DisplayNames(["en"], { type: "region" }),
    zh: new Intl.DisplayNames(["zh"], { type: "region" }),
};

export const POPULAR_SMS_COUNTRIES = [
    { id: 187, zh: "美国", en: "United States" },
    { id: 12, zh: "美国（虚拟号）", en: "United States (Virtual)" },
    { id: 16, zh: "英国", en: "United Kingdom" },
    { id: 36, zh: "加拿大", en: "Canada" },
    { id: 43, zh: "德国", en: "Germany" },
    { id: 78, zh: "法国", en: "France" },
    { id: 48, zh: "荷兰", en: "Netherlands" },
    { id: 175, zh: "澳大利亚", en: "Australia" },
    { id: 182, zh: "日本", en: "Japan" },
    { id: 190, zh: "韩国", en: "South Korea" },
    { id: 196, zh: "新加坡", en: "Singapore" },
    { id: 14, zh: "中国香港", en: "Hong Kong" },
    { id: 55, zh: "中国台湾", en: "Taiwan" },
    { id: 6, zh: "印度尼西亚", en: "Indonesia" },
    { id: 4, zh: "菲律宾", en: "Philippines" },
    { id: 10, zh: "越南", en: "Vietnam" },
    { id: 52, zh: "泰国", en: "Thailand" },
    { id: 22, zh: "印度", en: "India" },
    { id: 73, zh: "巴西", en: "Brazil" },
    { id: 0, zh: "俄罗斯", en: "Russia" },
];

export const POPULAR_SMS_SERVICES = [
    { code: "tg", zh: "Telegram", en: "Telegram" },
    { code: "wa", zh: "WhatsApp", en: "WhatsApp" },
    { code: "go", zh: "Google / Gmail", en: "Google / Gmail" },
    { code: "dr", zh: "OpenAI / ChatGPT", en: "OpenAI / ChatGPT" },
    { code: "ds", zh: "Discord", en: "Discord" },
    { code: "tw", zh: "X / Twitter", en: "X / Twitter" },
    { code: "ig", zh: "Instagram", en: "Instagram" },
    { code: "fb", zh: "Facebook", en: "Facebook" },
    { code: "lf", zh: "TikTok", en: "TikTok" },
    { code: "wx", zh: "Apple", en: "Apple" },
    { code: "mm", zh: "Microsoft", en: "Microsoft" },
    { code: "am", zh: "Amazon", en: "Amazon" },
    { code: "ot", zh: "其他服务 (Other)", en: "Other Service" },
];

const extraBrands = new Set([
    "netflix", "spotify", "paypal", "linkedin", "snapchat", "reddit", "github", "yahoo",
    "airbnb", "uber", "steam", "pinterest", "twitch", "wechat", "line", "viber",
    "alipay", "ebay", "binance", "baidu", "protonmail", "signal", "perplexity", "claude",
    "anthropic", "deepseek", "tinder", "slack", "zoom", "nike", "adobe", "dropbox",
    "bluesky", "canva", "shopify", "kakaotalk", "vk",
]);
const brandNames = [
    ["tg", /^telegram\b/i], ["wa", /^whatsapp\b/i], ["go", /^google\b|^gmail$/i],
    ["dr", /^(openai|chatgpt)\b/i], ["ds", /^discord\b/i], ["tw", /^(twitter|x)\b/i],
    ["ig", /^instagram\b/i], ["fb", /^facebook\b/i], ["lf", /^tiktok\b/i],
    ["wx", /^apple\b/i], ["mm", /^microsoft\b/i], ["am", /^amazon\b/i],
];

export function serviceDirectory(rows, provider, lang) {
    const source = rows?.length ? rows : provider === "herosms" ? POPULAR_SMS_SERVICES : [];
    const options = new Map();
    for (const row of source) {
        const code = row.code.toLowerCase();
        const name = row.name || (lang.startsWith("en") ? row.en : row.zh);
        const firstWord = name.toLowerCase().split(/[^a-z0-9]/, 1)[0];
        const brand = extraBrands.has(firstWord) ? firstWord : brandNames.find(([, pattern]) => pattern.test(name))?.[0];
        const displayName = provider === "herosms" && SERVICE_MAP.has(code)
            ? getServiceLabel(code, lang) : `${name} (${code})`;
        options.set(code, { value: code, label: displayName, name, brand });
    }
    const priority = POPULAR_SMS_SERVICES.map((item) => item.code);
    const rank = (item) => priority.includes(item.brand) ? priority.indexOf(item.brand) : priority.length;
    return [...options.values()].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

const COUNTRY_MAP = new Map(POPULAR_SMS_COUNTRIES.map((item) => [item.id, item]));
const SERVICE_MAP = new Map(POPULAR_SMS_SERVICES.map((item) => [item.code, item]));

export const FINAL_SMS_STATUSES = new Set([6, 8, 10]);

export const isFinalSmsStatus = (status) => FINAL_SMS_STATUSES.has(Number(status));

export const generateSmsRequestId = () => {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        return crypto.randomUUID();
    }
    return `sms-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
};

export const getCountryLabel = (countryId, lang = "zh") => {
    const num = Number(countryId);
    const entry = COUNTRY_MAP.get(num);
    const locale = lang?.startsWith("en") ? "en" : "zh";
    const iso = SMS_REGIONS[num];
    const name = entry?.[locale] || (iso && regionNames[locale].of(iso));
    if (!name) return `#${countryId}`;
    return `${name} (#${num})`;
};

export const getServiceLabel = (code, lang = "zh") => {
    const normalized = String(code || "").toLowerCase();
    const entry = SERVICE_MAP.get(normalized);
    if (!entry) return normalized.toUpperCase();
    const name = lang?.startsWith("en") ? entry.en : entry.zh;
    return `${name} (${normalized})`;
};

/** Formats a points amount supporting up to 3 decimal places without trailing zeros. */
export const formatSmsPoints = (points) => {
    const num = Number(points);
    if (!Number.isFinite(num)) return "-";
    if (Number.isInteger(num)) return String(num);
    return num.toFixed(3).replace(/\.?0+$/, "");
};

/** Converts raw USD offer price to points (rounded up to nearest milli-point, matching backend BigInt arithmetic). */
export const usdToSmsPoints = (usdPrice, pointsPerUsd, markupPercent = 0) => {
    const usd = Number(usdPrice);
    const rate = Number(pointsPerUsd);
    const markup = Number(markupPercent);
    if (!Number.isFinite(usd) || usd <= 0 || !Number.isFinite(rate) || rate <= 0) return null;
    const rawStr = String(usd);
    if (!rawStr.includes("e") && Number.isInteger(rate) && Number.isInteger(markup) && markup >= 0) {
        const parts = rawStr.split(".");
        const decimals = parts[1]?.length ?? 0;
        if (decimals <= 9) {
            const scale = 10n ** BigInt(decimals);
            const baseMilli = Number((BigInt(parts.join("")) * BigInt(rate * 1000) + scale - 1n) / scale);
            return Math.ceil((baseMilli * (100 + markup)) / 100) / 1000;
        }
    }
    const factor = Number.isFinite(markup) && markup > 0 ? 1 + markup / 100 : 1;
    return Math.ceil(Number((usd * rate * factor * 1000).toPrecision(12))) / 1000;
};

/** Computes order points cost: prefers server-settled costMilli / 1000, falls back to legacy price * rate. */
export const getOrderCostPoints = (order, pointsPerUsd) => {
    if (order?.costMilli !== undefined && order?.costMilli !== null) {
        const milli = Number(order.costMilli);
        if (Number.isFinite(milli)) return milli / 1000;
    }
    return usdToSmsPoints(order?.price, pointsPerUsd);
};

const extractDurationPrices = (value) => {
    const map = {};
    const add = (hoursRaw, priceRaw) => {
        const hours = Number(hoursRaw);
        const price = Number(priceRaw);
        if (Number.isInteger(hours) && hours > 0 && hours <= 4320 && Number.isFinite(price) && price > 0) {
            map[hours] = price;
        }
    };
    const visit = (source) => {
        if (!source || typeof source !== "object") return;
        if (Array.isArray(source)) {
            for (const item of source) {
                if (item && typeof item === "object") {
                    add(item.duration?.value ?? item.duration ?? item.durationHours ?? item.hours, item.price ?? item.cost);
                }
            }
            return;
        }
        for (const [k, v] of Object.entries(source)) {
            if (/^\d+$/.test(k)) {
                add(k, typeof v === "object" && v !== null ? (v.price ?? v.cost ?? v.default) : v);
            }
        }
    };
    const prices = value?.prices;
    if (prices && typeof prices === "object") {
        visit(prices);
        visit(prices.durations);
        visit(prices.custom);
        visit(prices.extended);
    }
    visit(value?.durations);
    return map;
};

const positivePrice = (raw) => {
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : null;
};

const analyzePriceMap = (priceMap) => {
    if (!priceMap || typeof priceMap !== "object" || Array.isArray(priceMap)) {
        return { stablePrice: null, maxPrice: null, priceTiers: [] };
    }
    const entries = [];
    for (const [priceKey, countRaw] of Object.entries(priceMap)) {
        const price = Number(priceKey);
        const count = Number(countRaw);
        if (!Number.isFinite(price) || price <= 0) continue;
        if (Number.isFinite(count) && count <= 0) continue;
        entries.push({ price, count: Number.isFinite(count) ? count : 1 });
    }
    if (!entries.length) {
        return { stablePrice: null, maxPrice: null, priceTiers: [] };
    }
    entries.sort((a, b) => a.price - b.price);
    const total = entries.reduce((sum, item) => sum + item.count, 0);
    // Avoid picking a depleted/scarce lowest tier (e.g. 1-9 numbers) when bulk stock sits in higher tiers.
    let stablePrice = entries[0].price;
    if (entries.length > 1 && entries[0].count < 10 && total >= 10) {
        let cumulative = 0;
        for (const item of entries) {
            cumulative += item.count;
            if (cumulative >= 10) {
                stablePrice = item.price;
                break;
            }
        }
    }
    return {
        stablePrice,
        maxPrice: entries[entries.length - 1].price,
        priceTiers: entries.map((item) => item.price),
    };
};

const extractPriceAndCount = (value) => {
    if (!value || typeof value !== "object") return null;
    const { stablePrice, maxPrice: maxMapPrice, priceTiers } = analyzePriceMap(value.map);
    const retailPrice = positivePrice(value.prices?.retail);
    const defaultPrice = positivePrice(value.prices?.default);
    const minPrice = positivePrice(value.prices?.min);
    let rawPrice = null;
    if (stablePrice !== null) {
        rawPrice =
            retailPrice !== null && maxMapPrice !== null && retailPrice <= maxMapPrice
                ? Math.max(stablePrice, retailPrice)
                : stablePrice;
    } else {
        rawPrice =
            retailPrice ??
            defaultPrice ??
            minPrice ??
            positivePrice(value.price) ??
            positivePrice(value.cost) ??
            positivePrice(value.retailPrice) ??
            positivePrice(value.minPrice) ??
            positivePrice(value.amount);
    }
    const rawCount =
        value.counts?.total ??
        value.count ??
        value.quantity ??
        value.available ??
        value.phones ??
        value.total;
    const price = rawPrice === null ? NaN : Number(rawPrice);
    const count = rawCount === undefined || rawCount === null ? null : Number(rawCount);
    if (!Number.isFinite(price) && !Number.isFinite(count)) return null;
    const durationPrices = extractDurationPrices(value);
    const mergedTiers = [...new Set([...priceTiers, ...(retailPrice ? [retailPrice] : []), ...(defaultPrice ? [defaultPrice] : [])])]
        .filter((p) => Number.isFinite(p) && p > 0)
        .sort((a, b) => a - b);
    return {
        price: Number.isFinite(price) ? price : null,
        count: Number.isFinite(count) ? count : null,
        operator: typeof value.operator === "string" ? value.operator : "",
        ...(mergedTiers.length > 1 ? { priceTiers: mergedTiers } : {}),
        ...(Object.keys(durationPrices).length ? { durationPrices } : {}),
    };
};

/**
 * Normalizes HeroSMS offer responses across nested map shapes or flat arrays,
 * including `prices.default` and `counts.total` fields.
 */
export const normalizeOffers = (payload, fallback = {}) => {
    const root = payload?.data ?? payload;
    if (!root) return [];
    const results = [];

    if (Array.isArray(root)) {
        for (const item of root) {
            const metrics = extractPriceAndCount(item);
            if (!metrics) continue;
            const service = String(item.service || fallback.service || "").toLowerCase();
            const country = Number(item.country ?? fallback.country);
            if (!service || !Number.isInteger(country)) continue;
            results.push({ service, country, ...metrics });
        }
        return results;
    }

    if (typeof root !== "object") return [];

    const direct = extractPriceAndCount(root);
    if (direct && fallback.service && Number.isInteger(Number(fallback.country))) {
        return [{ service: String(fallback.service).toLowerCase(), country: Number(fallback.country), ...direct }];
    }

    for (const [outerKey, outerVal] of Object.entries(root)) {
        if (!outerVal || typeof outerVal !== "object") continue;

        if (Array.isArray(outerVal)) {
            for (const item of outerVal) {
                const metrics = extractPriceAndCount(item);
                if (!metrics) continue;
                const outerIsCountry = /^\d+$/.test(outerKey);
                const service = String(item.service || (outerIsCountry ? fallback.service : outerKey) || "").toLowerCase();
                const country = Number(item.country ?? (outerIsCountry ? outerKey : fallback.country));
                if (!service || !Number.isInteger(country)) continue;
                results.push({ service, country, ...metrics });
            }
            continue;
        }

        const directOuter = extractPriceAndCount(outerVal);
        if (directOuter) {
            const outerIsCountry = /^\d+$/.test(outerKey);
            const service = String(outerIsCountry ? fallback.service || "" : outerKey).toLowerCase();
            const country = Number(outerIsCountry ? outerKey : fallback.country);
            if (service && Number.isInteger(country)) {
                results.push({ service, country, ...directOuter });
            }
            continue;
        }

        for (const [innerKey, innerVal] of Object.entries(outerVal)) {
            const metrics = extractPriceAndCount(innerVal);
            if (!metrics) continue;
            const outerIsCountry = /^\d+$/.test(outerKey);
            const innerIsCountry = /^\d+$/.test(innerKey);
            let service = "";
            let country = NaN;
            if (outerIsCountry && !innerIsCountry) {
                country = Number(outerKey);
                service = innerKey.toLowerCase();
            } else if (!outerIsCountry && innerIsCountry) {
                service = outerKey.toLowerCase();
                country = Number(innerKey);
            } else {
                service = String(innerVal.service || fallback.service || outerKey).toLowerCase();
                country = Number(innerVal.country ?? fallback.country ?? innerKey);
            }
            if (!service || !Number.isInteger(country)) continue;
            results.push({ service, country, ...metrics });
        }
    }

    return results.sort((a, b) => {
        const pa = a.price ?? Number.POSITIVE_INFINITY;
        const pb = b.price ?? Number.POSITIVE_INFINITY;
        return pa - pb;
    });
};

export const SMS_PROVIDER_CAPABILITIES = {
    herosms: {
        replace: true,
        prolong: true,
        reactivate: true,
        voice: true,
        multiSms: true,
        cancelAfterCode: false,
    },
    bee: {
        replace: false,
        prolong: false,
        reactivate: false,
        voice: false,
        multiSms: false,
        cancelAfterCode: false,
    },
};

export const smsService = {
    getConfig: (config) => http.get("/api/sms/config", {}, config),

    getServices: ({ provider }, config) => http.get("/api/sms/services", { provider }, config),

    getCountries: ({ provider = "herosms" } = {}, config) =>
        http.get("/api/sms/countries", { provider }, config),

    getOffers: ({ verificationType = "sms", services, countries, provider } = {}, config) => {
        const params = { verificationType };
        if (provider) params.provider = provider;
        if (services?.length) params.services = services.join(",");
        if (countries?.length) params.countries = countries.join(",");
        return http.get("/api/sms/offers", params, config);
    },

    buyActivation: (payload, config) => http.post("/api/sms/activations", payload, config),

    listActivations: ({ status, limit = 50 } = {}, config) => {
        const params = { limit };
        if (status !== undefined && status !== null && status !== "") params.status = status;
        return http.get("/api/sms/activations", params, config);
    },

    getActivation: (id, { refresh = true } = {}, config) =>
        http.get(`/api/sms/activations/${encodeURIComponent(id)}`, { refresh: refresh ? "true" : "false" }, config),

    cancelActivation: (id, config) =>
        http.post(`/api/sms/activations/${encodeURIComponent(id)}/cancel`, {}, config),

    finishActivation: (id, config) =>
        http.post(`/api/sms/activations/${encodeURIComponent(id)}/finish`, {}, config),

    replaceActivation: (id, config) =>
        http.post(`/api/sms/activations/${encodeURIComponent(id)}/replace`, {}, config),

    resendActivation: (id, config) =>
        http.post(`/api/sms/activations/${encodeURIComponent(id)}/resend`, {}, config),

    getProlongOptions: (id, config) =>
        http.get(`/api/sms/activations/${encodeURIComponent(id)}/prolong/options`, {}, config),

    getReactivateOptions: (id, config) =>
        http.get(`/api/sms/activations/${encodeURIComponent(id)}/reactivate/options`, {}, config),

    prolongActivation: (id, payload, config) =>
        http.post(`/api/sms/activations/${encodeURIComponent(id)}/prolong`, payload, config),

    reactivateActivation: (id, payload, config) =>
        http.post(`/api/sms/activations/${encodeURIComponent(id)}/reactivate`, payload, config),

    listOtps: (id, params = {}, config) =>
        http.get(`/api/sms/activations/${encodeURIComponent(id)}/otp`, params, config),
};

export default smsService;
