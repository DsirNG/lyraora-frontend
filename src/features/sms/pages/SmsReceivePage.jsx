import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PropTypes from "prop-types";
import { useTranslation } from "react-i18next";
import {
    Coins,
    Copy,
    History,
    Globe2,
    Plus,
    MessageSquareCode,
    PhoneCall,
    PlusCircle,
    RefreshCw,
    RotateCcw,
    ChevronRight,
    ShoppingCart,
    Smartphone,
    XCircle,
} from "lucide-react";
import { isRequestCancelled } from "@api";
import { getPointsOverview } from "@features/account";
import Button from "@shared/ui/primitives/Button";
import CustomSelect from "@shared/ui/forms/CustomSelect";
import FormField from "@shared/ui/forms/FormField";
import { formInputSmCls } from "@shared/ui/forms/formStyles";
import SegmentedTabs from "@shared/ui/navigation/SegmentedTabs";
import DataTable from "@shared/ui/data-display/DataTable";
import ConfirmModal from "@shared/ui/overlays/ConfirmModal";
import Modal from "@shared/ui/overlays/Modal";
import LoadingSpinner from "@shared/ui/feedback/LoadingSpinner";
import { useToast } from "@shared/hooks/useToast";
import smsService, {
    SMS_PROVIDER_CAPABILITIES,
    formatSmsPoints,
    generateSmsRequestId,
    getCountryLabel,
    getOrderCostPoints,
    getServiceLabel,
    isFinalSmsStatus,
    normalizeOffers,
    serviceDirectory,
    usdToSmsPoints,
} from "../services/smsService";

import regionSprite from "../assets/regions.svg?url";
import serviceSprite from "../assets/services.svg?url";
import { SMS_REGIONS } from "../services/smsRegions";

const localLogos = Object.fromEntries(
    Object.entries(import.meta.glob("../assets/brands/*", { eager: true, import: "default", query: "?url" }))
        .map(([path, url]) => [path.split("/").pop().split(".")[0], url]),
);

const REGIONAL_BRAND_DOMAINS = {
    "2dehands": "2dehands.be",
    "2ememain": "2ememain.be",
    "2гис": "2gis.ru",
    "2gis": "2gis.ru",
};

function thirdPartyLogoUrls(name) {
    const raw = String(name || "")
        .replace(/\s*\([^)]*\)\s*$/, "")
        .trim();
    if (!raw) return [];
    const lower = raw.toLowerCase();
    const urls = [];
    const regionalDomain = REGIONAL_BRAND_DOMAINS[lower];
    if (regionalDomain) {
        urls.push(`https://icons.duckduckgo.com/ip3/${encodeURIComponent(regionalDomain)}.ico`);
    }
    const domainMatch = lower.match(/^([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/);
    if (domainMatch) {
        urls.push(`https://icons.duckduckgo.com/ip3/${encodeURIComponent(domainMatch[1])}.ico`);
    } else {
        const slug = lower.replace(/[^a-z0-9]/g, "");
        if (slug.length >= 2 && slug.length <= 32) {
            urls.push(`https://cdn.simpleicons.org/${encodeURIComponent(slug)}`);
        }
        const host = lower
            .replace(/[^a-z0-9-]+/g, "")
            .replace(/^-+|-+$/g, "");
        if (host.length >= 3 && host.length <= 32 && !regionalDomain) {
            urls.push(`https://icons.duckduckgo.com/ip3/${encodeURIComponent(host)}.com.ico`);
        }
    }
    return [...new Set(urls)];
}

function ServiceLogo({ brand, code, name, provider, large = false }) {
    const [attempt, setAttempt] = useState({ key: "", index: 0 });
    const size = large ? "h-8 w-8" : "h-5 w-5";
    if (brand) return (
        <svg aria-hidden="true" className={`${size} shrink-0 rounded-md dark:bg-white dark:p-0.5`}>
            <use href={`${serviceSprite}#${brand}`} />
        </svg>
    );
    if (!code || code === CUSTOM_OPTION) return <Plus aria-hidden="true" className={size} />;
    const key = encodeURIComponent(code.toLowerCase());
    const heroUrl = localLogos[key] || `https://cdn.hero-sms.io/assets/img/service/${key}0.webp`;
    const urls = [
        heroUrl,
        ...(provider === "bee" ? [`https://bee-sms.com/image/${key}.png`] : []),
        ...thirdPartyLogoUrls(name),
    ];
    const cacheKey = `${provider || ""}:${key}:${name || ""}`;
    const index = attempt.key === cacheKey ? attempt.index : 0;
    const url = urls[index];
    if (url) return (
        <img
            alt=""
            className={`${size} shrink-0 rounded-md object-contain`}
            loading="lazy"
            referrerPolicy="no-referrer"
            src={url}
            onError={() => setAttempt({ key: cacheKey, index: index + 1 })}
        />
    );
    const hue = [...code].reduce((hash, char) => (hash * 31 + char.codePointAt(0)) % 360, 0);
    return (
        <span aria-hidden="true" className={`${size} grid shrink-0 place-items-center rounded-md font-semibold text-white`}
            style={{ backgroundColor: `hsl(${hue} 58% 36%)` }}>
            {[...(name || code).trim()][0]?.toUpperCase()}
        </span>
    );
}
ServiceLogo.propTypes = {
    brand: PropTypes.string, code: PropTypes.string, name: PropTypes.string,
    provider: PropTypes.string, large: PropTypes.bool,
};

function RegionFlag({ country, large = false }) {
    const iso = SMS_REGIONS[Number(country)];
    const size = large ? "h-7 w-7" : "h-5 w-5";
    if (!iso) return <Globe2 aria-hidden="true" className={`${size} shrink-0 text-ink-muted`} />;
    return (
        <svg aria-hidden="true" className={`${size} shrink-0 rounded-full ring-1 ring-border-subtle`}>
            <use href={`${regionSprite}#${iso}`} />
        </svg>
    );
}
RegionFlag.propTypes = { country: PropTypes.oneOfType([PropTypes.string, PropTypes.number]), large: PropTypes.bool };

const HERO_DURATION_MULTIPLIERS = {
    24: 2,
    72: 3.5,
};

const roundOfferUsd = (value) => Math.round(value * 10000) / 10000;

const resolveOfferDurationPrice = (offer, durationHours) => {
    if (!offer) return null;
    if (!durationHours) return offer.price;
    const explicit = Number(offer.durationPrices?.[durationHours]);
    if (Number.isFinite(explicit) && explicit > 0) return explicit;
    const multiplier = HERO_DURATION_MULTIPLIERS[durationHours];
    if (multiplier && Number.isFinite(offer.price) && offer.price > 0) {
        return roundOfferUsd(offer.price * multiplier);
    }
    return offer.price;
};

const POLL_INTERVAL_MS = 5000;
const CUSTOM_OPTION = "__custom__";

const getStatusMeta = (status, t) => {
    const code = Number(status);
    if (code === 6) {
        return {
            label: t("smsReceive.status.completed"),
            className: "bg-success-soft text-success-fg",
        };
    }
    if (code === 8) {
        return {
            label: t("smsReceive.status.cancelled"),
            className: "bg-surface-muted text-ink-muted",
        };
    }
    if (code === 10) {
        return {
            label: t("smsReceive.status.expired"),
            className: "bg-danger-soft text-danger-fg",
        };
    }
    if (code === 2 || code === 3) {
        return {
            label: t("smsReceive.status.retrying"),
            className: "bg-info-soft text-info-fg",
        };
    }
    return {
        label: t("smsReceive.status.waiting"),
        className: "bg-warning-soft text-warning-fg",
    };
};

const formatDateTime = (raw) => {
    if (!raw) return "-";
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) return String(raw);
    return date.toLocaleString();
};

const getHttpStatus = (error) => Number(error?.response?.status ?? error?.status ?? 0);

const normalizeOrderProvider = (order) => (order?.provider === "bee" ? "bee" : "herosms");

const ProviderBadge = ({ provider, t }) => {
    const normalized = provider === "bee" ? "bee" : "herosms";
    return (
        <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-micro font-medium ${
                normalized === "bee" ? "bg-warning-soft text-warning-fg" : "bg-info-soft text-info-fg"
            }`}
        >
            {t(`smsReceive.providers.${normalized}`)}
        </span>
    );
};

ProviderBadge.propTypes = {
    provider: PropTypes.string,
    t: PropTypes.func.isRequired,
};

function hasReceivedCode(order) {
    return Boolean(order.smsCode || order.otpReceivedAt);
}

function OrderTiming({ order }) {
    const { t } = useTranslation();
    const [now, setNow] = useState(Date.now);
    const expiry = Date.parse(order.expiresAt);
    const seconds = Math.ceil((expiry - now) / 1000);
    const running = seconds > 0 && !isFinalSmsStatus(order.status);
    useEffect(() => {
        if (!running) return;
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [running]);

    if (hasReceivedCode(order)) return <span>{t("smsReceive.noRefund")}</span>;
    if (Number(order.status) === 8) return <span>{t("smsReceive.refundNotice")}</span>;
    if (isFinalSmsStatus(order.status)) return null;
    const remaining = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
        .map((value) => String(value).padStart(2, "0")).join(":");
    return (
        <div className="w-full space-y-1 tabular-nums">
            {Number.isFinite(expiry) ? (
                <div>{running
                    ? t("smsReceive.timeLeft", { remaining, time: formatDateTime(order.expiresAt) })
                    : t("smsReceive.confirmingExpiry")}</div>
            ) : (
                <div>{order.durationHours
                    ? t("smsReceive.orderedHours", { hours: order.durationHours })
                    : t(order.provider === "bee" ? "smsReceive.beeWindow" : "smsReceive.heroWindow")}</div>
            )}
            <div>{t("smsReceive.orderPolicy")}</div>
        </div>
    );
}

function CancelOrderButton({ order, onCancel, compact = false }) {
    const { t } = useTranslation();
    const created = Date.parse(order.createdAt);
    const cooldownSeconds = order.provider === "bee" ? 30 : 120;
    const deadline = Number.isFinite(created) ? created + cooldownSeconds * 1000 : 0;
    const [now, setNow] = useState(Date.now);
    const seconds = Math.ceil((deadline - now) / 1000);
    const waiting = seconds > 0 && seconds <= cooldownSeconds;

    useEffect(() => {
        if (!waiting) return;
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [waiting, deadline]);

    return (
        <Button
            size={compact ? "xs" : "sm"}
            variant="ghost"
            className="text-danger-fg hover:text-danger-fg tabular-nums"
            disabled={waiting}
            onClick={() => onCancel(order)}
        >
            {!compact && <XCircle className="mr-1.5 h-3.5 w-3.5" />}
            {waiting ? t("smsReceive.cancelIn", { seconds }) : t("smsReceive.cancel")}
        </Button>
    );
}

function ReplaceOrderButton({ order, loading = false, onReplace }) {
    const { t } = useTranslation();
    const created = Date.parse(order.createdAt);
    const deadline = Number.isFinite(created) ? created + 120000 : 0;
    const [now, setNow] = useState(Date.now);
    const seconds = Math.ceil((deadline - now) / 1000);
    const waiting = seconds > 0 && seconds <= 120;

    useEffect(() => {
        if (!waiting) return;
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [waiting, deadline]);

    return (
        <Button
            size="sm"
            variant="secondary"
            className="tabular-nums"
            disabled={waiting}
            loading={loading}
            title={waiting ? t("smsReceive.replaceCooldownHint") : undefined}
            onClick={() => onReplace(order.id)}
        >
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
            {waiting ? t("smsReceive.replaceIn", { seconds }) : t("smsReceive.replace")}
        </Button>
    );
}

export default function SmsReceivePage({ onOpenRecharge = null }) {
    const { t, i18n } = useTranslation();
    const toast = useToast();
    const lang = i18n.language || "zh";

    const [loading, setLoading] = useState(true);
    const [config, setConfig] = useState(null);
    const [pointsBalanceMilli, setPointsBalanceMilli] = useState(null);
    const [serviceDisabled, setServiceDisabled] = useState(false);
    const [tab, setTab] = useState("receive");
    const [providerTab, setProviderTab] = useState("herosms");
    const [countries, setCountries] = useState([]);
    const [providerFilter, setProviderFilter] = useState("all");
    const [extendModal, setExtendModal] = useState(null);
    const [otpModal, setOtpModal] = useState(null);

    // Offer query controls
    const isBee = providerTab === "bee";
    const [catalogues, setCatalogues] = useState({});
    const [serviceLimit, setServiceLimit] = useState(60);
    const [serviceSearch, setServiceSearch] = useState("");
    const [heroCountry, setHeroCountry] = useState(null);
    const [countrySearch, setCountrySearch] = useState("");
    const [serviceChoice, setServiceChoice] = useState("");
    const [refreshIndex, setRefreshIndex] = useState(0);
    const [customService, setCustomService] = useState("");
    const [verificationType, setVerificationType] = useState("sms");
    const [selectedDuration, setSelectedDuration] = useState(null);

    const [offersLoading, setOffersLoading] = useState(false);
    const [offers, setOffers] = useState([]);
    const [offersQueried, setOffersQueried] = useState(false);

    // Activations & polling
    const [activations, setActivations] = useState([]);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [statusFilter, setStatusFilter] = useState("all");
    const [activeOrderId, setActiveOrderId] = useState(null);
    const [buyingKey, setBuyingKey] = useState("");
    const [actionLoading, setActionLoading] = useState({});
    const [cancelTarget, setCancelTarget] = useState(null);
    const [cancelling, setCancelling] = useState(false);
    const [rechargePromptOpen, setRechargePromptOpen] = useState(false);

    // Reuse requestId on retry for the same buyKey to prevent duplicate deductions.
    const pendingBuyRequestRef = useRef({ key: "", requestId: "" });
    const pendingExtendRequestRef = useRef({ key: "", requestId: "" });
    // Stores upstream-reported minimum USD floors from WRONG_MAX_PRICE so stale offers don't loop on 422.
    const minPriceFloorsRef = useRef(new Map());

    const mountedRef = useRef(true);
    const toastRef = useRef(toast);
    const tRef = useRef(t);
    toastRef.current = toast;
    tRef.current = t;
    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);

    const pointsPerUsd = useMemo(() => {
        const rate = Number(config?.pointsPerUsd);
        return Number.isFinite(rate) && rate > 0 ? rate : null;
    }, [config?.pointsPerUsd]);

    const markupPercent = useMemo(() => {
        const raw = Number(config?.markupPercent ?? 0);
        return Number.isFinite(raw) && raw >= 0 ? raw : 0;
    }, [config?.markupPercent]);

    const toOfferPoints = useCallback(
        (usdPrice) => (pointsPerUsd ? usdToSmsPoints(usdPrice, pointsPerUsd, markupPercent) : null),
        [pointsPerUsd, markupPercent],
    );

    const providerEnabled = useCallback(
        (id) => {
            if (Array.isArray(config?.providers) && config.providers.length > 0) {
                return Boolean(config.providers.find((item) => item?.id === id)?.enabled);
            }
            return id === "herosms" ? Boolean(config?.enabled) : false;
        },
        [config],
    );

    const capabilitiesOf = useCallback(
        (provider) => {
            const normalized = provider === "bee" ? "bee" : "herosms";
            const remote = Array.isArray(config?.providers)
                ? config.providers.find((item) => item?.id === normalized)?.capabilities
                : null;
            return { ...SMS_PROVIDER_CAPABILITIES[normalized], ...(remote || {}) };
        },
        [config],
    );

    const availablePointsDisplay = useMemo(() => {
        if (pointsBalanceMilli === null || pointsBalanceMilli === undefined) return "-";
        return formatSmsPoints(Number(pointsBalanceMilli) / 1000);
    }, [pointsBalanceMilli]);

    const catalogue = catalogues[providerTab];
    useEffect(() => {
        if (!config?.enabled || catalogue !== undefined) return;
        let current = true;
        smsService.getServices({ provider: providerTab }, { _silent: true })
            .then((res) => {
                if (!current) return;
                const rows = res?.data ?? res;
                setCatalogues((prev) => ({ ...prev, [providerTab]: Array.isArray(rows) ? rows : [] }));
            })
            .catch((error) => {
                if (!current || isRequestCancelled(error)) return;
                setCatalogues((prev) => ({ ...prev, [providerTab]: [] }));
                toastRef.current.error(tRef.current("smsReceive.catalogueFailed"));
            });
        return () => { current = false; };
    }, [config?.enabled, catalogue, providerTab]);

    const effectiveService = useMemo(() => {
        const raw = (serviceChoice === CUSTOM_OPTION ? customService : serviceChoice).trim().toLowerCase();
        if (isBee) return catalogue?.some((row) => row.code === raw) ? raw : "";
        return /^[a-z]{2,4}$/.test(raw) ? raw : "";
    }, [serviceChoice, customService, isBee, catalogue]);

    const activeOrder = useMemo(() => {
        if (activeOrderId) {
            const found = activations.find((item) => String(item.id) === String(activeOrderId));
            if (found && (!isFinalSmsStatus(found.status) || normalizeOrderProvider(found) === providerTab)) {
                return found;
            }
        }
        const providerPending = activations.find(
            (item) => normalizeOrderProvider(item) === providerTab && !isFinalSmsStatus(item.status),
        );
        if (providerPending) return providerPending;
        const anyPending = activations.find((item) => !isFinalSmsStatus(item.status));
        if (anyPending) return anyPending;
        return activations.find((item) => normalizeOrderProvider(item) === providerTab) || null;
    }, [activeOrderId, activations, providerTab]);

    const upsertActivation = useCallback((record) => {
        if (!record?.id) return;
        setActivations((current) => {
            const idx = current.findIndex((item) => String(item.id) === String(record.id));
            if (idx === -1) return [record, ...current];
            const next = [...current];
            next[idx] = { ...next[idx], ...record };
            return next;
        });
    }, []);

    const refreshBalance = useCallback(async () => {
        try {
            const overview = await getPointsOverview({ _silent: true, dedupe: false });
            if (!mountedRef.current) return;
            const smsBalance = overview?.smsEligibleBalance ?? overview?.balance;
            if (smsBalance !== undefined && smsBalance !== null) {
                setPointsBalanceMilli(Number(smsBalance));
            }
        } catch (error) {
            if (isRequestCancelled(error)) return;
            // Balance display is auxiliary; ignore silent refresh errors.
        }
    }, []);

    const hasService = Boolean(effectiveService);
    useEffect(() => {
        if (!hasService) return;
        let current = true;
        smsService.getCountries({ provider: providerTab }, { _silent: true })
            .then((res) => {
                const rows = res?.data ?? res;
                if (current && Array.isArray(rows)) setCountries(rows);
            })
            .catch(() => {
                // Country names are optional. Keep the local labels and numeric IDs.
            });
        return () => {
            current = false;
        };
    }, [providerTab, hasService]);

    useEffect(() => {
        setOffers([]);
        setOffersQueried(false);
        setOffersLoading(Boolean(effectiveService));
        if (!effectiveService) return;

        let current = true;
        const load = async () => {
            try {
                const res = await smsService.getOffers(
                    {
                        verificationType: providerTab === "bee" ? "sms" : verificationType,
                        services: [effectiveService],
                        provider: providerTab,
                    },
                    { _silent: true },
                );
                if (!current) return;
                const list = normalizeOffers(res, { service: effectiveService });
                const effectiveType = providerTab === "bee" ? "sms" : verificationType;
                setOffers(
                    list
                        .filter((offer) => offer.service === effectiveService && offer.country >= 0 && offer.country <= 999)
                        .map((offer) => {
                            const baseKey = `${providerTab}:${offer.service}:${offer.country}:${effectiveType}`;
                            const floor = minPriceFloorsRef.current.get(baseKey);
                            let next = offer;
                            if (Number.isFinite(floor) && (!Number.isFinite(next.price) || next.price < floor)) {
                                next = { ...next, price: floor };
                            }
                            for (const hours of [24, 72]) {
                                const durFloor = minPriceFloorsRef.current.get(`${baseKey}:${hours}`);
                                const curDurPrice = resolveOfferDurationPrice(next, hours);
                                if (Number.isFinite(durFloor) && (!Number.isFinite(curDurPrice) || curDurPrice < durFloor)) {
                                    next = {
                                        ...next,
                                        durationPrices: { ...(next.durationPrices || {}), [hours]: durFloor },
                                    };
                                }
                            }
                            return next;
                        }),
                );
                setOffersQueried(true);
            } catch (error) {
                if (!current || isRequestCancelled(error)) return;
                toastRef.current.error(
                    error?.response?.data?.message || error?.message || tRef.current("smsReceive.offersLoadFailed"),
                );
            } finally {
                if (current) setOffersLoading(false);
            }
        };
        const timer = serviceChoice === CUSTOM_OPTION ? setTimeout(load, 300) : null;
        if (timer === null) load();
        return () => {
            current = false;
            clearTimeout(timer);
        };
    }, [effectiveService, serviceChoice, verificationType, providerTab, refreshIndex]);

    const resetRegion = () => {
        setHeroCountry(null);
        setCountrySearch("");
        setVerificationType(config?.verificationTypes?.[0] || "sms");
        setSelectedDuration(null);
    };

    const changeService = (value) => {
        resetRegion();
        setServiceLimit(60);
        setServiceSearch("");
        setServiceChoice(value);
        setCustomService("");
    };

    const handleProviderTabChange = (next) => {
        if (next === providerTab || !providerEnabled(next)) return;
        setProviderTab(next);
        pendingBuyRequestRef.current = { key: "", requestId: "" };
        setCountries([]);
        changeService("");
    };

    const loadInitial = useCallback(async () => {
        setLoading(true);
        try {
            const [cfg, listRes, pointsRes] = await Promise.all([
                smsService.getConfig({ _silent: true }),
                smsService.listActivations({ limit: 50 }, { _silent: true }).catch(() => ({ data: [] })),
                getPointsOverview({ _silent: true, dedupe: false }).catch(() => null),
            ]);
            if (!mountedRef.current) return;
            setConfig(cfg || null);
            const initialSmsBalance = pointsRes?.smsEligibleBalance ?? pointsRes?.balance;
            if (initialSmsBalance !== undefined && initialSmsBalance !== null) {
                setPointsBalanceMilli(Number(initialSmsBalance));
            }
            const enabled = Boolean(cfg?.enabled);
            setServiceDisabled(!enabled);
            const items = Array.isArray(listRes?.data) ? listRes.data : Array.isArray(listRes) ? listRes : [];
            setActivations(items);
            const pending = items.find((item) => !isFinalSmsStatus(item.status));
            if (pending) setActiveOrderId(pending.id);
            const heroOn = Array.isArray(cfg?.providers)
                ? Boolean(cfg.providers.find((item) => item?.id === "herosms")?.enabled)
                : enabled;
            const beeOn = Array.isArray(cfg?.providers)
                ? Boolean(cfg.providers.find((item) => item?.id === "bee")?.enabled)
                : false;
            const initialProvider = heroOn ? "herosms" : beeOn ? "bee" : "herosms";
            setProviderTab(initialProvider);
            setVerificationType(initialProvider === "bee" ? "sms" : cfg?.verificationTypes?.[0] || "sms");
        } catch (error) {
            if (isRequestCancelled(error) || !mountedRef.current) return;
            if (getHttpStatus(error) === 503) {
                setServiceDisabled(true);
            } else {
                toastRef.current.error(
                    error?.response?.data?.message || error?.message || tRef.current("smsReceive.loadFailed"),
                );
            }
        } finally {
            if (mountedRef.current) setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadInitial();
    }, [loadInitial]);

    const refreshHistory = useCallback(async () => {
        setHistoryLoading(true);
        try {
            const listRes = await smsService.listActivations({ limit: 50 }, { _silent: true });
            if (!mountedRef.current) return;
            const items = Array.isArray(listRes?.data) ? listRes.data : Array.isArray(listRes) ? listRes : [];
            setActivations(items);
        } catch (error) {
            if (isRequestCancelled(error) || !mountedRef.current) return;
            toastRef.current.error(
                error?.response?.data?.message || error?.message || tRef.current("smsReceive.historyLoadFailed"),
            );
        } finally {
            if (mountedRef.current) setHistoryLoading(false);
        }
    }, []);

    const refreshActivation = useCallback(
        async (id, { silent = false } = {}) => {
            if (!id) return;
            if (!silent) {
                setActionLoading((cur) => ({ ...cur, [`refresh:${id}`]: true }));
            }
            try {
                const updated = await smsService.getActivation(id, { refresh: true }, { _silent: true });
                if (!mountedRef.current || !updated) return;
                const previous = activations.find((item) => String(item.id) === String(id));
                upsertActivation(updated);
                if (isFinalSmsStatus(updated.status) && !isFinalSmsStatus(previous?.status)) {
                    refreshBalance();
                }
                if (updated.smsCode && updated.smsCode !== previous?.smsCode) {
                    toastRef.current.success(tRef.current("smsReceive.codeReceived", { code: updated.smsCode }));
                } else if (!silent && !isFinalSmsStatus(updated.status)) {
                    toastRef.current.info(
                        updated.smsCode
                            ? tRef.current("smsReceive.codeAlreadyReceived")
                            : tRef.current("smsReceive.stillWaiting"),
                    );
                }
            } catch (error) {
                if (isRequestCancelled(error) || !mountedRef.current) return;
                if (!silent) {
                    toastRef.current.error(
                        error?.response?.data?.message || error?.message || tRef.current("smsReceive.refreshFailed"),
                    );
                }
            } finally {
                if (mountedRef.current && !silent) {
                    setActionLoading((cur) => ({ ...cur, [`refresh:${id}`]: false }));
                }
            }
        },
        [activations, refreshBalance, upsertActivation],
    );

    // Auto-poll active non-final order every 5 seconds
    useEffect(() => {
        if (!activeOrder || isFinalSmsStatus(activeOrder.status) || serviceDisabled) return undefined;
        const timer = window.setInterval(() => {
            refreshActivation(activeOrder.id, { silent: true });
        }, POLL_INTERVAL_MS);
        return () => window.clearInterval(timer);
    }, [activeOrder, refreshActivation, serviceDisabled]);

    const handleBuy = async (offer, duration = null) => {
        const activeProvider = offer?.provider || providerTab;
        const service = offer?.service || effectiveService;
        const country = offer?.country;
        const activeDuration = activeProvider !== "bee" && Number.isInteger(duration) && duration > 0 ? duration : null;
        const rawPrice = resolveOfferDurationPrice(offer, activeDuration);
        const maxPrice = Number(rawPrice);
        if (!service || !Number.isInteger(country)) {
            toastRef.current.error(tRef.current("smsReceive.invalidSelection"));
            return;
        }
        if (!Number.isFinite(maxPrice) || maxPrice <= 0) {
            toastRef.current.error(tRef.current("smsReceive.missingOfferPrice"));
            return;
        }
        const key = `${activeProvider}:${service}:${country}:${verificationType}:${activeDuration || 0}:${maxPrice}`;
        const requestId =
            pendingBuyRequestRef.current.key === key && pendingBuyRequestRef.current.requestId
                ? pendingBuyRequestRef.current.requestId
                : generateSmsRequestId();
        pendingBuyRequestRef.current = { key, requestId };

        setBuyingKey(key);
        try {
            const payload = {
                provider: activeProvider,
                service,
                country,
                amount: 1,
                verificationType: activeProvider === "bee" ? "sms" : verificationType,
                maxPrice,
                requestId,
                ...(activeDuration ? { duration: activeDuration } : {}),
                ...(activeProvider !== "bee" && offer?.operator ? { operator: offer.operator } : {}),
            };
            const res = await smsService.buyActivation(payload, { _silent: true });
            if (!mountedRef.current) return;
            pendingBuyRequestRef.current = { key: "", requestId: "" };
            const createdList = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
            const first = createdList[0];
            if (first) {
                for (const item of createdList) upsertActivation(item);
                setActiveOrderId(first.id);
                toastRef.current.success(tRef.current("smsReceive.buySuccess", { phone: first.phone || first.id }));
            } else {
                await refreshHistory();
                toastRef.current.success(tRef.current("smsReceive.buySuccessGeneric"));
            }
            refreshBalance();
        } catch (error) {
            if (isRequestCancelled(error) || !mountedRef.current) return;
            const status = getHttpStatus(error);
            if (status === 402) {
                pendingBuyRequestRef.current = { key: "", requestId: "" };
                toastRef.current.error(tRef.current("smsReceive.insufficientPoints"));
                refreshBalance();
                if (onOpenRecharge) setRechargePromptOpen(true);
                return;
            }
            if (status === 409 || status === 503) {
                // Keep requestId for safe retry and immediately reconcile orders + balance.
                toastRef.current.error(tRef.current("smsReceive.reconcileBeforeRetry"));
                refreshHistory();
                refreshBalance();
                return;
            }
            if (status === 400 || status === 404 || status === 422) {
                pendingBuyRequestRef.current = { key: "", requestId: "" };
            }
            const errData = error?.response?.data?.data;
            if (status === 422 && errData?.code === "WRONG_MAX_PRICE") {
                const minUsd = Number(errData.minPriceUsd);
                const effectiveType = activeProvider === "bee" ? "sms" : verificationType;
                if (Number.isFinite(minUsd) && minUsd > 0) {
                    const floorKey = activeDuration
                        ? `${activeProvider}:${service}:${country}:${effectiveType}:${activeDuration}`
                        : `${activeProvider}:${service}:${country}:${effectiveType}`;
                    minPriceFloorsRef.current.set(floorKey, minUsd);
                    const minPoints = Number.isFinite(Number(errData.minPricePoints))
                        ? Number(errData.minPricePoints)
                        : toOfferPoints(minUsd);
                    toastRef.current.error(
                        minPoints !== null
                            ? tRef.current("smsReceive.priceIncreasedWithMin", { points: formatSmsPoints(minPoints) })
                            : error?.response?.data?.message || tRef.current("smsReceive.priceIncreasedRefreshed"),
                    );
                } else {
                    toastRef.current.error(tRef.current("smsReceive.priceIncreasedRefreshed"));
                }
                setRefreshIndex((index) => index + 1);
                refreshBalance();
                return;
            }
            if (status === 404) {
                const effectiveType = activeProvider === "bee" ? "sms" : verificationType;
                const nextTier = !activeDuration && Array.isArray(offer?.priceTiers)
                    ? offer.priceTiers.find((tier) => tier > maxPrice)
                    : null;
                if (Number.isFinite(nextTier) && nextTier > maxPrice) {
                    const floorKey = `${activeProvider}:${service}:${country}:${effectiveType}`;
                    minPriceFloorsRef.current.set(floorKey, nextTier);
                    const nextPoints = toOfferPoints(nextTier);
                    toastRef.current.error(
                        nextPoints !== null
                            ? tRef.current("smsReceive.priceIncreasedWithMin", { points: formatSmsPoints(nextPoints) })
                            : error?.response?.data?.message || tRef.current("smsReceive.priceIncreasedRefreshed"),
                    );
                } else {
                    toastRef.current.error(
                        error?.response?.data?.message || error?.message || tRef.current("smsReceive.buyFailed"),
                    );
                }
                setRefreshIndex((index) => index + 1);
                refreshBalance();
                return;
            }
            toastRef.current.error(
                error?.response?.data?.message || error?.message || tRef.current("smsReceive.buyFailed"),
            );
            refreshBalance();
        } finally {
            if (mountedRef.current) setBuyingKey("");
        }
    };

    const handleReplace = async (id) => {
        setActionLoading((cur) => ({ ...cur, [`replace:${id}`]: true }));
        try {
            const updated = await smsService.replaceActivation(id, { _silent: true });
            if (!mountedRef.current) return;
            if (updated) {
                setActivations((current) => {
                    const filtered = current.filter((item) => String(item.id) !== String(id));
                    return [updated, ...filtered];
                });
                setActiveOrderId(updated.id);
            }
            toastRef.current.success(tRef.current("smsReceive.replaceSuccess"));
            refreshBalance();
        } catch (error) {
            if (isRequestCancelled(error) || !mountedRef.current) return;
            toastRef.current.error(
                error?.response?.data?.message || error?.message || tRef.current("smsReceive.replaceFailed"),
            );
        } finally {
            if (mountedRef.current) {
                setActionLoading((cur) => ({ ...cur, [`replace:${id}`]: false }));
            }
        }
    };

    const handleResend = async (id) => {
        setActionLoading((cur) => ({ ...cur, [`resend:${id}`]: true }));
        try {
            const updated = await smsService.resendActivation(id, { _silent: true });
            if (!mountedRef.current) return;
            if (updated) upsertActivation(updated);
            toastRef.current.success(tRef.current("smsReceive.resendSuccess"));
        } catch (error) {
            if (isRequestCancelled(error) || !mountedRef.current) return;
            toastRef.current.error(
                error?.response?.data?.message || error?.message || tRef.current("smsReceive.resendFailed"),
            );
        } finally {
            if (mountedRef.current) {
                setActionLoading((cur) => ({ ...cur, [`resend:${id}`]: false }));
            }
        }
    };

    const handleConfirmCancel = async () => {
        if (!cancelTarget?.id) return;
        setCancelling(true);
        try {
            const updated = await smsService.cancelActivation(cancelTarget.id, { _silent: true });
            if (!mountedRef.current) return;
            if (updated) upsertActivation(updated);
            setCancelTarget(null);
            toastRef.current.success(tRef.current("smsReceive.cancelSuccess"));
            refreshBalance();
        } catch (error) {
            if (isRequestCancelled(error) || !mountedRef.current) return;
            toastRef.current.error(
                error?.response?.data?.message || error?.message || tRef.current("smsReceive.cancelFailed"),
            );
        } finally {
            if (mountedRef.current) setCancelling(false);
        }
    };

    const openExtend = async (order, kind) => {
        if (!order?.id) return;
        setExtendModal({ kind, order, options: [], loading: true, submitting: false, selected: null });
        try {
            const res =
                kind === "reactivate"
                    ? await smsService.getReactivateOptions(order.id, { _silent: true })
                    : await smsService.getProlongOptions(order.id, { _silent: true });
            if (!mountedRef.current) return;
            const raw = Array.isArray(res)
                ? res
                : Array.isArray(res?.data)
                  ? res.data
                  : Array.isArray(res?.data?.options)
                    ? res.data.options
                    : Array.isArray(res?.options)
                      ? res.options
                      : [];
            const options = raw
                .map((item) => {
                    const duration =
                        typeof item?.duration === "number"
                            ? item.duration
                            : typeof item?.duration?.value === "number"
                              ? item.duration.value
                              : Number(item?.durationHours);
                    const price = Number(item?.price);
                    return { duration, price };
                })
                .filter(
                    (item) =>
                        Number.isInteger(item.duration) &&
                        item.duration > 0 &&
                        Number.isFinite(item.price) &&
                        item.price > 0,
                );
            setExtendModal((cur) =>
                cur && cur.kind === kind && cur.order.id === order.id
                    ? { ...cur, options, loading: false, selected: options[0]?.duration ?? null }
                    : cur,
            );
        } catch (error) {
            if (!mountedRef.current) return;
            setExtendModal(null);
            toastRef.current.error(
                error?.response?.data?.message || error?.message || tRef.current("smsReceive.extendLoadFailed"),
            );
        }
    };

    const submitExtend = async () => {
        if (!extendModal || extendModal.submitting || extendModal.selected === null) return;
        const { kind, order, selected } = extendModal;
        const key = `${kind}:${order.id}:${selected}`;
        const requestId =
            pendingExtendRequestRef.current.key === key && pendingExtendRequestRef.current.requestId
                ? pendingExtendRequestRef.current.requestId
                : generateSmsRequestId();
        pendingExtendRequestRef.current = { key, requestId };
        setExtendModal((cur) => (cur ? { ...cur, submitting: true } : cur));
        try {
            const fn = kind === "reactivate" ? smsService.reactivateActivation : smsService.prolongActivation;
            const updated = await fn(order.id, { duration: selected, requestId }, { _silent: true });
            if (!mountedRef.current) return;
            if (updated) {
                upsertActivation(updated);
                setActiveOrderId(updated.id);
            }
            setExtendModal(null);
            pendingExtendRequestRef.current = { key: "", requestId: "" };
            toastRef.current.success(
                t(kind === "reactivate" ? "smsReceive.reactivateSuccess" : "smsReceive.prolongSuccess"),
            );
            refreshBalance();
        } catch (error) {
            if (!mountedRef.current) return;
            setExtendModal((cur) => (cur ? { ...cur, submitting: false } : cur));
            toastRef.current.error(
                error?.response?.data?.message || error?.message || t("smsReceive.extendFailed"),
            );
            refreshBalance();
        }
    };

    const openOtps = async (order) => {
        if (!order?.id) return;
        setOtpModal({ order, list: [], loading: true });
        try {
            const res = await smsService.listOtps(order.id, {}, { _silent: true });
            if (!mountedRef.current) return;
            const raw = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
            setOtpModal((cur) => (cur ? { ...cur, list: raw, loading: false } : cur));
        } catch (error) {
            if (!mountedRef.current) return;
            setOtpModal(null);
            toastRef.current.error(
                error?.response?.data?.message || error?.message || tRef.current("smsReceive.loadFailed"),
            );
        }
    };

    const copyText = useCallback(async (value, successKey) => {
        if (!value) return;
        try {
            await navigator.clipboard.writeText(String(value));
            toastRef.current.success(tRef.current(successKey));
        } catch {
            toastRef.current.error(tRef.current("smsReceive.copyFailed"));
        }
    }, []);

    const formatOrderPoints = useCallback(
        (order) => {
            const pts = getOrderCostPoints(order, pointsPerUsd);
            if (pts === null) return "-";
            return t("smsReceive.pointsAmount", { points: formatSmsPoints(pts) });
        },
        [pointsPerUsd, t],
    );

    const countryLabels = useMemo(() => {
        const labels = new Map();
        for (const item of countries) {
            const name = lang?.startsWith("en") ? item?.nameEn || item?.name : item?.name;
            if (name && !/^#?\d+$/.test(name.trim())) labels.set(Number(item.id), `${name} (#${item.id})`);
        }
        return labels;
    }, [countries, lang]);

    const regionLabel = useCallback((id) => {
        const label = countryLabels.get(id) || getCountryLabel(id, lang);
        return label.startsWith("#") ? t("smsReceive.unknownRegion", { id }) : label;
    }, [countryLabels, lang, t]);

    const visibleOffers = useMemo(() => {
        if (heroCountry !== null) return offers.filter((offer) => offer.country === heroCountry);
        const query = countrySearch.trim().toLowerCase();
        return offers.filter(({ country }) => {
            return [regionLabel(country), getCountryLabel(country, "en"), getCountryLabel(country, "zh")]
                .some((label) => label.toLowerCase().includes(query));
        });
    }, [offers, countrySearch, regionLabel, heroCountry]);

    const directories = useMemo(() => ({
        herosms: serviceDirectory(catalogues.herosms, "herosms", lang),
        bee: serviceDirectory(catalogues.bee, "bee", lang),
    }), [catalogues, lang]);
    const orderService = useCallback((order) => {
        const provider = normalizeOrderProvider(order);
        const option = directories[provider].find((item) => item.value === order.service);
        return (
            <span className="inline-flex items-center gap-2">
                <ServiceLogo brand={option?.brand} code={order.service} name={option?.name} provider={provider} />
                {option?.label || getServiceLabel(order.service, lang)}
            </span>
        );
    }, [directories, lang]);
    const serviceOptions = useMemo(() => isBee ? directories.bee : [
        ...directories.herosms,
        { value: CUSTOM_OPTION, label: t("smsReceive.customServiceOption") },
    ], [directories, isBee, t]);
    const selectedService = serviceOptions.find((item) => item.value === serviceChoice);
    const beeOptions = useMemo(() => isBee ? serviceOptions.map(({ value, label, brand }) => ({
        value,
        label: <span className="flex items-center gap-2"><ServiceLogo brand={brand} code={value} name={label} provider="bee" />{label}</span>,
    })) : [], [serviceOptions, isBee]);
    const quickServices = ["wa", "tg", "lf", "go", "am", "dr"]
        .map((key) => serviceOptions.find((item) => item.brand === key))
        .filter(Boolean);
    const matchingServices = useMemo(() => {
        const query = serviceSearch.trim().toLowerCase();
        if (!query) return serviceOptions;
        return serviceOptions.filter((item) => item.value === CUSTOM_OPTION || item.label.toLowerCase().includes(query)
            || item.name?.toLowerCase().includes(query));
    }, [serviceOptions, serviceSearch]);
    const choosingRegion = !isBee && heroCountry === null;

    const verificationTypeOptions = useMemo(() => {
        const types =
            providerTab === "bee"
                ? ["sms"]
                : config?.verificationTypes?.length
                  ? config.verificationTypes
                  : ["sms", "call", "voice"];
        return types.map((type) => ({
            value: type,
            label: t(`smsReceive.verificationTypes.${type}`, { defaultValue: type.toUpperCase() }),
        }));
    }, [config?.verificationTypes, providerTab, t]);

    const filteredActivations = useMemo(() => {
        const byProvider = (item) =>
            providerFilter === "all" || normalizeOrderProvider(item) === providerFilter;
        if (statusFilter === "all") return activations.filter(byProvider);
        if (statusFilter === "waiting") {
            return activations.filter((item) => byProvider(item) && !isFinalSmsStatus(item.status));
        }
        if (statusFilter === "completed") {
            return activations.filter((item) => byProvider(item) && Number(item.status) === 6);
        }
        if (statusFilter === "cancelled") {
            return activations.filter(
                (item) => byProvider(item) && (Number(item.status) === 8 || Number(item.status) === 10),
            );
        }
        return activations.filter(byProvider);
    }, [activations, providerFilter, statusFilter]);

    const historyColumns = useMemo(
        () => [
            {
                key: "phone",
                title: t("smsReceive.columns.phone"),
                width: 170,
                render: (row) => (
                    <div className="flex items-center gap-1.5">
                        <span className="font-mono text-body font-medium text-ink">
                            {row.phone || "-"}
                        </span>
                        {row.phone ? (
                            <button
                                type="button"
                                onClick={() => copyText(row.phone, "smsReceive.phoneCopied")}
                                className="rounded p-1 text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
                                title={t("smsReceive.copyPhone")}
                            >
                                <Copy className="h-3.5 w-3.5" />
                            </button>
                        ) : null}
                    </div>
                ),
            },
            {
                key: "provider",
                title: t("smsReceive.columns.provider"),
                width: 110,
                render: (row) => <ProviderBadge provider={normalizeOrderProvider(row)} t={t} />,
            },
            {
                key: "service",
                title: t("smsReceive.columns.service"),
                width: 140,
                render: (row) => (
                    <span className="text-body text-ink">
                        {orderService(row)}
                    </span>
                ),
            },
            {
                key: "country",
                title: t("smsReceive.columns.country"),
                width: 140,
                render: (row) => (
                    <span className="text-caption text-ink-secondary">
                        <span className="inline-flex items-center gap-2"><RegionFlag country={row.country} />{getCountryLabel(row.country, lang)}</span>
                    </span>
                ),
            },
            {
                key: "cost",
                title: t("smsReceive.columns.cost"),
                width: 120,
                render: (row) => (
                    <span className="font-mono text-caption text-ink">
                        {formatOrderPoints(row)}
                    </span>
                ),
            },
            {
                key: "smsCode",
                title: t("smsReceive.columns.code"),
                width: 160,
                render: (row) =>
                    row.smsCode ? (
                        <div className="flex items-center gap-1.5">
                            <span className="rounded-md bg-success-soft px-2 py-0.5 font-mono text-body font-semibold text-success-fg">
                                {row.smsCode}
                            </span>
                            <button
                                type="button"
                                onClick={() => copyText(row.smsCode, "smsReceive.codeCopied")}
                                className="rounded p-1 text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
                                title={t("smsReceive.copyCode")}
                            >
                                <Copy className="h-3.5 w-3.5" />
                            </button>
                        </div>
                    ) : (
                        <span className="text-caption text-ink-muted">-</span>
                    ),
            },
            {
                key: "status",
                title: t("smsReceive.columns.status"),
                width: 110,
                render: (row) => {
                    const meta = getStatusMeta(row.status, t);
                    return (
                        <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-micro font-medium ${meta.className}`}
                        >
                            {meta.label}
                        </span>
                    );
                },
            },
            {
                key: "createdAt",
                title: t("smsReceive.columns.createdAt"),
                width: 170,
                render: (row) => (
                    <span className="text-caption text-ink-muted">
                        {formatDateTime(row.createdAt)}
                    </span>
                ),
            },
            {
                key: "actions",
                title: t("smsReceive.columns.actions"),
                width: 190,
                align: "right",
                sticky: "right",
                render: (row) => {
                    const final = isFinalSmsStatus(row.status);
                    return (
                        <div className="flex items-center justify-end gap-1.5">
                            {!final ? (
                                <>
                                    <Button
                                        size="xs"
                                        variant="secondary"
                                        loading={Boolean(actionLoading[`refresh:${row.id}`])}
                                        onClick={() => refreshActivation(row.id)}
                                    >
                                        {t("smsReceive.checkCode")}
                                    </Button>
                                    {!hasReceivedCode(row) ? (
                                        <CancelOrderButton key={row.id} order={row} onCancel={setCancelTarget} compact />
                                    ) : null}
                                </>
                            ) : (
                                <Button
                                    size="xs"
                                    variant="ghost"
                                    onClick={() => {
                                        setActiveOrderId(row.id);
                                        setTab("receive");
                                    }}
                                >
                                    {t("smsReceive.inspect")}
                                </Button>
                            )}
                        </div>
                    );
                },
            },
        ],
        [actionLoading, copyText, formatOrderPoints, lang, orderService, refreshActivation, t],
    );

    if (loading) {
        return <LoadingSpinner fullScreen text={t("smsReceive.loading")} />;
    }

    if (serviceDisabled) {
        return (
            <div className="flex h-full min-h-0 flex-col items-center justify-center p-4 sm:p-6">
                <div className="w-full max-w-md rounded-card border border-border-subtle bg-surface p-6 text-center shadow-subtle">
                    <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-surface-muted text-ink-secondary">
                        <Smartphone className="h-5 w-5" />
                    </div>
                    <div className="text-title text-ink">{t("smsReceive.disabledTitle")}</div>
                    <div className="mt-1.5 text-caption text-ink-muted">
                        {t("smsReceive.disabledHint")}
                    </div>
                    <div className="mt-4 flex justify-center">
                        <Button variant="secondary" size="sm" onClick={loadInitial}>
                            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                            {t("smsReceive.retry")}
                        </Button>
                    </div>
                </div>
            </div>
        );
    }

    const activeStatus = activeOrder ? getStatusMeta(activeOrder.status, t) : null;
    const activeIsFinal = activeOrder ? isFinalSmsStatus(activeOrder.status) : true;

    return (
        <div className="flex h-full min-h-0 flex-col overflow-hidden bg-canvas">
            {/* Header */}
            <div className="shrink-0 border-b border-border-subtle bg-canvas px-4 py-3.5 sm:px-6 sm:py-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                    <div>
                        <div className="flex items-center gap-2 text-display text-ink">
                            <MessageSquareCode className="h-5 w-5 text-ink-secondary" />
                            <span>{t("smsReceive.title")}</span>
                        </div>
                        <div className="mt-1 text-caption text-ink-muted">
                            {t("smsReceive.subtitle")}
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                        {/* Available Points Pill */}
                        <div className="inline-flex items-center gap-2 rounded-full border border-border-subtle bg-surface px-3 py-1.5">
                            <Coins className="h-3.5 w-3.5 text-ink-secondary" />
                            <span className="text-micro text-ink-muted">
                                {t("smsReceive.availablePoints")}
                            </span>
                            <span className="font-mono text-caption font-semibold text-ink">
                                {availablePointsDisplay}
                            </span>
                            {onOpenRecharge ? (
                                <button
                                    type="button"
                                    onClick={onOpenRecharge}
                                    className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-micro font-medium text-ink transition-colors hover:bg-surface-hover"
                                >
                                    <PlusCircle className="h-3 w-3" />
                                    {t("smsReceive.recharge")}
                                </button>
                            ) : null}
                        </div>

                        <SegmentedTabs
                            ariaLabel={t("smsReceive.tabsLabel")}
                            layoutId="sms-receive-tabs"
                            size="sm"
                            value={tab}
                            onChange={(next) => {
                                setTab(next);
                                if (next === "history") {
                                    refreshHistory();
                                    refreshBalance();
                                }
                            }}
                            items={[
                                {
                                    value: "receive",
                                    label: t("smsReceive.tabReceive"),
                                    icon: Smartphone,
                                },
                                {
                                    value: "history",
                                    label: t("smsReceive.tabHistory"),
                                    icon: History,
                                    count: activations.length,
                                },
                            ]}
                        />
                    </div>
                </div>
            </div>

            {tab === "receive" ? (
                <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
                    <div className="mx-auto mb-4 flex max-w-6xl flex-col gap-2.5 rounded-card border border-border-subtle bg-surface p-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                        <div className="min-w-0">
                            <label htmlFor="sms-provider-select" className="block text-caption font-medium text-ink">
                                {t("smsReceive.providerTabLabel")}
                            </label>
                            <div className="mt-0.5 text-micro text-ink-muted">
                                {t(providerTab === "bee" ? "smsReceive.providerBeeDesc" : "smsReceive.providerHeroDesc")}
                            </div>
                        </div>
                        <div className="w-full shrink-0 sm:w-64">
                            <CustomSelect
                                id="sms-provider-select"
                                value={providerTab}
                                options={[
                                    {
                                        value: "herosms",
                                        label: (
                                            <span className="flex items-center justify-between gap-2">
                                                <span>{t("smsReceive.providers.herosms")}</span>
                                                <span
                                                    className={`rounded-full px-1.5 py-0.5 text-micro ${
                                                        providerEnabled("herosms")
                                                            ? "bg-success-soft text-success-fg"
                                                            : "bg-surface-muted text-ink-muted"
                                                    }`}
                                                >
                                                    {providerEnabled("herosms")
                                                        ? t("smsReceive.providerEnabled")
                                                        : t("smsReceive.providerDisabled")}
                                                </span>
                                            </span>
                                        ),
                                    },
                                    {
                                        value: "bee",
                                        label: (
                                            <span className="flex items-center justify-between gap-2">
                                                <span>{t("smsReceive.providers.bee")}</span>
                                                <span
                                                    className={`rounded-full px-1.5 py-0.5 text-micro ${
                                                        providerEnabled("bee")
                                                            ? "bg-success-soft text-success-fg"
                                                            : "bg-surface-muted text-ink-muted"
                                                    }`}
                                                >
                                                    {providerEnabled("bee")
                                                        ? t("smsReceive.providerEnabled")
                                                        : t("smsReceive.providerDisabled")}
                                                </span>
                                            </span>
                                        ),
                                    },
                                ]}
                                onChange={handleProviderTabChange}
                            />
                        </div>
                    </div>
                    <div className="mx-auto grid max-w-6xl gap-4 sm:gap-5 lg:grid-cols-12">
                        <div className="min-w-0 space-y-4 lg:col-span-7">
                            <div className="rounded-card border border-border-subtle bg-surface p-4 sm:p-5">
                                <h2 className="mb-3 text-title text-ink">{t("smsReceive.selectorTitle")}</h2>
                                {catalogue?.length > 0 && (
                                    <div className="mb-2 text-caption text-ink-muted">
                                        {t("smsReceive.catalogueSize", { count: catalogue.length })}
                                    </div>
                                )}
                                {catalogue?.length === 0 && (
                                    <Button variant="secondary" size="sm" onClick={() => {
                                        setCatalogues((prev) => ({ ...prev, [providerTab]: undefined }));
                                    }}>
                                        {t("smsReceive.retryCatalogue")}
                                    </Button>
                                )}
                                {(!serviceChoice || isBee) && catalogue !== undefined && (
                                    <input
                                        type="search"
                                        className={`${formInputSmCls} mb-2 w-full`}
                                        aria-label={t("smsReceive.searchService")}
                                        placeholder={t("smsReceive.searchService")}
                                        value={serviceSearch}
                                        onChange={(event) => {
                                            setServiceSearch(event.target.value);
                                            setServiceLimit(60);
                                        }}
                                    />
                                )}
                                {catalogue === undefined && config?.enabled ? (
                                    <LoadingSpinner fullScreen={false} text={t("smsReceive.loading")} />
                                ) : isBee && !serviceSearch.trim() ? (
                                    <>
                                        <CustomSelect
                                            placeholder={t("smsReceive.chooseService")}
                                            value={serviceChoice}
                                            options={beeOptions}
                                            onChange={changeService}
                                        />
                                        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                                            {quickServices.map(({ value: code, name, brand }) => (
                                                <button
                                                    key={code}
                                                    type="button"
                                                    aria-pressed={serviceChoice === code}
                                                    onClick={() => changeService(code)}
                                                    className="flex min-h-10 items-center justify-center gap-2 rounded-control border border-border px-2 text-caption font-medium text-ink hover:bg-surface-hover aria-pressed:border-ink aria-pressed:bg-surface-muted"
                                                >
                                                    <ServiceLogo brand={brand} code={code} name={name} provider="bee" />
                                                    <span className="min-w-0 break-words">{name}</span>
                                                </button>
                                            ))}
                                        </div>
                                    </>
                                ) : !isBee && serviceChoice ? (
                                    <div className="flex items-center justify-between gap-2 rounded-full bg-surface-muted py-1 pl-4 pr-1">
                                        <span className="flex min-w-0 items-center gap-2 text-body font-medium text-ink">
                                            <ServiceLogo brand={selectedService?.brand} code={serviceChoice} name={selectedService?.name} provider={providerTab} />
                                            {selectedService?.label}
                                        </span>
                                        <Button size="sm" variant="ghost" onClick={() => changeService("")}>
                                            {t("smsReceive.changeService")}
                                        </Button>
                                    </div>
                                ) : (
                                    <>
                                        <div className="mt-2 max-h-[40dvh] divide-y divide-border-subtle overflow-y-auto">
                                            {matchingServices.slice(0, serviceLimit).map(({ value, label, brand }) => (
                                                <button
                                                    key={value}
                                                    type="button"
                                                    onClick={() => changeService(value)}
                                                    className="flex w-full items-center gap-3 rounded-control px-2 py-2.5 text-left text-body font-medium text-ink hover:bg-surface-hover"
                                                >
                                                    <ServiceLogo brand={brand} code={value} name={label} provider={providerTab} large />
                                                    <span className="flex-1">{label}</span>
                                                    <ChevronRight className="h-4 w-4 text-ink-muted" />
                                                </button>
                                            ))}
                                            {matchingServices.length > serviceLimit && (
                                                <Button variant="ghost" className="w-full" onClick={() => setServiceLimit((n) => n + 60)}>
                                                    {t("smsReceive.moreServices", { count: matchingServices.length - serviceLimit })}
                                                </Button>
                                            )}
                                            {!matchingServices.length && <div className="text-caption text-ink-muted">{t("smsReceive.noService")}</div>}
                                        </div>
                                    </>
                                )}
                                {serviceChoice === CUSTOM_OPTION ? (
                                    <div className="mt-3">
                                        <FormField
                                            label={t("smsReceive.customServiceCode")}
                                            hint={t("smsReceive.customServiceHint")}
                                        >
                                            <input
                                                type="text"
                                                value={customService}
                                                onChange={(e) => {
                                                    setCustomService(e.target.value);
                                                    resetRegion();
                                                }}
                                                placeholder="tg"
                                                className={formInputSmCls}
                                            />
                                        </FormField>
                                    </div>
                                ) : null}
                            </div>

                            {isBee || hasService ? (
                                <div className="rounded-card border border-border-subtle bg-surface p-4 sm:p-5">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <h2 className="text-title text-ink">
                                            {isBee && hasService
                                                ? t("smsReceive.beeRegions", { service: selectedService?.label })
                                                : t("smsReceive.offersTitle")}
                                        </h2>
                                        {hasService && (
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                loading={offersLoading}
                                                onClick={() => {
                                                    minPriceFloorsRef.current.clear();
                                                    setRefreshIndex((index) => index + 1);
                                                }}
                                            >
                                                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                                                {t("smsReceive.queryOffers")}
                                            </Button>
                                        )}
                                    </div>
                                    {heroCountry !== null && (
                                        <>
                                            <div className="mt-3 flex items-center justify-between gap-2 rounded-full bg-surface-muted py-1 pl-4 pr-1">
                                                <span className="flex min-w-0 items-center gap-2 text-body font-medium text-ink">
                                                    <RegionFlag country={heroCountry} />
                                                    {regionLabel(heroCountry)}
                                                </span>
                                                <Button size="sm" variant="ghost" onClick={resetRegion}>
                                                    {t("smsReceive.changeRegion")}
                                                </Button>
                                            </div>
                                            <fieldset className="mt-5 border-t border-border-subtle pt-3">
                                                <legend className="pr-3 text-title text-ink">{t("smsReceive.heroPurchase")}</legend>
                                                <div className="mb-2 text-caption text-ink-muted">{t("smsReceive.verificationTypeLabel")}</div>
                                                <div className="flex flex-wrap gap-2">
                                                    {verificationTypeOptions.map(({ value, label }) => (
                                                        <label key={value} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-control border border-border px-3 text-caption text-ink has-checked:border-ink has-checked:bg-surface-muted">
                                                            <input
                                                                type="radio"
                                                                name="sms-verification"
                                                                value={value}
                                                                checked={value === verificationType}
                                                                onChange={() => {
                                                                    setVerificationType(value);
                                                                    setSelectedDuration(null);
                                                                }}
                                                            />
                                                            {label}
                                                        </label>
                                                    ))}
                                                </div>
                                                {(() => {
                                                    const primaryOffer = visibleOffers[0];
                                                    if (!primaryOffer || !Number.isFinite(primaryOffer.price) || primaryOffer.price <= 0) {
                                                        return null;
                                                    }
                                                    const extraHours = new Set([24, 72]);
                                                    if (primaryOffer.durationPrices) {
                                                        for (const [hours, price] of Object.entries(primaryOffer.durationPrices)) {
                                                            const h = Number(hours);
                                                            if (Number.isInteger(h) && h > 0 && Number.isFinite(Number(price)) && Number(price) > 0) {
                                                                extraHours.add(h);
                                                            }
                                                        }
                                                    }
                                                    const sortedHours = [...extraHours].sort((a, b) => a - b);
                                                    const formatDurLabel = (hours) =>
                                                        hours % 24 === 0
                                                            ? t("smsReceive.durationDays", { days: hours / 24 })
                                                            : t("smsReceive.durationHours", { hours });
                                                    const durationChoices = [
                                                        { value: null, label: t("smsReceive.durationStandard"), price: primaryOffer.price },
                                                        ...sortedHours.map((hours) => ({
                                                            value: hours,
                                                            label: formatDurLabel(hours),
                                                            price: resolveOfferDurationPrice(primaryOffer, hours),
                                                        })),
                                                    ];
                                                    return (
                                                        <div className="mt-4">
                                                            <div className="mb-2 text-caption text-ink-muted">{t("smsReceive.durationLabel")}</div>
                                                            <div className="flex flex-wrap gap-2">
                                                                {durationChoices.map((choice) => {
                                                                    const pts = toOfferPoints(choice.price);
                                                                    const active = selectedDuration === choice.value;
                                                                    return (
                                                                        <button
                                                                            key={choice.value ?? "standard"}
                                                                            type="button"
                                                                            aria-pressed={active}
                                                                            onClick={() => setSelectedDuration(choice.value)}
                                                                            className={`flex min-h-10 items-center gap-2 rounded-control border px-3 text-caption transition-colors ${
                                                                                active
                                                                                    ? "border-ink bg-surface-muted font-medium text-ink"
                                                                                    : "border-border text-ink hover:bg-surface-hover"
                                                                            }`}
                                                                        >
                                                                            <span>{choice.label}</span>
                                                                            {pts !== null && (
                                                                                <span className="font-mono text-ink-muted">
                                                                                    {t("smsReceive.pointsAmount", { points: formatSmsPoints(pts) })}
                                                                                </span>
                                                                            )}
                                                                        </button>
                                                                    );
                                                                })}
                                                            </div>
                                                        </div>
                                                    );
                                                })()}
                                            </fieldset>
                                        </>
                                    )}
                                    {heroCountry === null && offers.length > 0 ? (
                                        <input
                                            type="search"
                                            aria-label={t("smsReceive.countryLabel")}
                                            placeholder={t("smsReceive.searchCountry")}
                                            className={`${formInputSmCls} mt-3 w-full`}
                                            value={countrySearch}
                                            onChange={(event) => setCountrySearch(event.target.value)}
                                        />
                                    ) : null}
                                    {offersLoading ? (
                                        <div className="py-10">
                                            <LoadingSpinner fullScreen={false} text={t("smsReceive.loadingOffers")} />
                                        </div>
                                    ) : visibleOffers.length > 0 ? (
                                        <div className="mt-3 max-h-[50dvh] divide-y divide-border-subtle overflow-y-auto">
                                            {visibleOffers.map((offer, index) => {
                                                const activeDuration = !isBee && heroCountry !== null && selectedDuration ? selectedDuration : null;
                                                const effectivePrice = resolveOfferDurationPrice(offer, activeDuration);
                                                const buyKey = `${providerTab}:${offer.service}:${offer.country}:${verificationType}:${activeDuration || 0}:${effectivePrice}`;
                                                const outOfStock = offer.count !== null && offer.count <= 0;
                                                const offerPoints = toOfferPoints(effectivePrice);
                                                const priceText =
                                                    offerPoints !== null
                                                        ? t("smsReceive.pointsAmount", {
                                                              points: formatSmsPoints(offerPoints),
                                                          })
                                                        : "-";
                                                const key = `${buyKey}:${offer.operator || index}`;
                                                const details = (
                                                    <span className="flex min-w-0 flex-1 items-center gap-3 text-left">
                                                        <RegionFlag country={offer.country} large />
                                                        <span className="min-w-0">
                                                            <span className="block break-words text-body font-medium text-ink">
                                                                {regionLabel(offer.country)}
                                                            </span>
                                                            <span className="block text-caption text-ink-muted">
                                                                {t("smsReceive.stockLabel", { count: offer.count ?? t("smsReceive.stockUnknown") })}
                                                                {offer.operator && ` · ${offer.operator}`}
                                                            </span>
                                                        </span>
                                                    </span>
                                                );
                                                if (choosingRegion) {
                                                    return (
                                                        <button
                                                            key={key}
                                                            type="button"
                                                            className="flex w-full items-center gap-3 rounded-control px-2 py-3 hover:bg-surface-hover"
                                                            onClick={() => setHeroCountry(offer.country)}
                                                        >
                                                            {details}
                                                            <span className="font-mono text-body text-ink">{priceText}</span>
                                                            <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" />
                                                        </button>
                                                    );
                                                }
                                                return (
                                                    <div key={key} className={isBee ? "flex flex-wrap items-center gap-3 py-3" : "space-y-3 py-3"}>
                                                        {isBee ? details : (
                                                            <div className="flex items-center justify-between gap-2">
                                                                {details}
                                                                <span className="font-mono text-heading text-ink">{priceText}</span>
                                                            </div>
                                                        )}
                                                        <Button
                                                            variant="ink"
                                                            size={isBee ? "sm" : "md"}
                                                            className={isBee ? "shrink-0" : "w-full"}
                                                            disabled={outOfStock || Boolean(buyingKey) || !Number.isFinite(effectivePrice) || effectivePrice <= 0}
                                                            loading={buyingKey === buyKey}
                                                            onClick={() => handleBuy(offer, activeDuration)}
                                                        >
                                                            {isBee ? (
                                                                <>
                                                                    <ShoppingCart className="mr-1.5 h-4 w-4" />
                                                                    <span className="sr-only">{t("smsReceive.getNumber")}</span>
                                                                    {priceText}
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <PhoneCall className="mr-1.5 h-4 w-4" />
                                                                    {t("smsReceive.getNumber")}
                                                                </>
                                                            )}
                                                        </Button>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        <div className="mt-4 rounded-control border border-dashed border-border bg-canvas px-4 py-6 text-center">
                                            <div className="text-body text-ink-secondary">
                                                {heroCountry !== null
                                                    ? t("smsReceive.noVerificationOffer")
                                                    : offers.length > 0
                                                    ? t("smsReceive.noMatchingCountry")
                                                    : offersQueried
                                                    ? t("smsReceive.noOffersFound")
                                                    : t("smsReceive.selectToQuery")}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            ) : null}
                        </div>

                        {/* Right: Active Number & Live SMS Code */}
                        <div className="space-y-4 lg:col-span-5">
                            <div className="rounded-card border border-border-subtle bg-surface p-4 sm:p-5">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 text-title text-ink">
                                        {t("smsReceive.activePanelTitle")}
                                        {activeOrder ? (
                                            <ProviderBadge provider={normalizeOrderProvider(activeOrder)} t={t} />
                                        ) : null}
                                    </div>
                                    {activeStatus ? (
                                        <span
                                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-micro font-medium ${activeStatus.className}`}
                                        >
                                            {activeStatus.label}
                                        </span>
                                    ) : null}
                                </div>

                                {activeOrder ? (
                                    <div className="mt-4 space-y-4">
                                        <div className="rounded-control border border-border-subtle bg-canvas p-3.5">
                                            <div className="text-micro text-ink-muted">
                                                {t("smsReceive.phoneNumberLabel")}
                                            </div>
                                            <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                                                <span className="break-all font-mono text-heading text-ink">
                                                    {activeOrder.phone || "-"}
                                                </span>
                                                <Button
                                                    size="xs"
                                                    variant="secondary"
                                                    onClick={() =>
                                                        copyText(activeOrder.phone, "smsReceive.phoneCopied")
                                                    }
                                                >
                                                    <Copy className="mr-1 h-3 w-3" />
                                                    {t("smsReceive.copy")}
                                                </Button>
                                            </div>
                                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-ink-muted">
                                                {orderService(activeOrder)}
                                                <span className="inline-flex items-center gap-2"><RegionFlag country={activeOrder.country} />{getCountryLabel(activeOrder.country, lang)}</span>
                                                <span className="font-mono">
                                                    {formatOrderPoints(activeOrder)}
                                                </span>
                                                <OrderTiming key={activeOrder.id} order={activeOrder} />
                                            </div>
                                        </div>

                                        <div className="rounded-control border border-border-subtle bg-canvas p-3.5">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-micro text-ink-muted">
                                                    {t("smsReceive.codeLabel")}
                                                </span>
                                                {!activeIsFinal ? (
                                                    <span className="text-micro text-ink-muted">
                                                        {t("smsReceive.autoPollingHint")}
                                                    </span>
                                                ) : null}
                                            </div>

                                            {activeOrder.smsCode ? (
                                                <div className="mt-2">
                                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                                        <span className="font-mono text-display text-success-fg">
                                                            {activeOrder.smsCode}
                                                        </span>
                                                        <Button
                                                            size="xs"
                                                            variant="ink"
                                                            onClick={() =>
                                                                copyText(
                                                                    activeOrder.smsCode,
                                                                    "smsReceive.codeCopied",
                                                                )
                                                            }
                                                        >
                                                            <Copy className="mr-1 h-3 w-3" />
                                                            {t("smsReceive.copyCode")}
                                                        </Button>
                                                    </div>
                                                    {activeOrder.smsText ? (
                                                        <div className="mt-2 rounded-lg bg-surface p-2.5 text-caption text-ink-secondary">
                                                            {activeOrder.smsText}
                                                        </div>
                                                    ) : null}
                                                </div>
                                            ) : (
                                                <div className="mt-2 py-2 text-caption text-ink-muted">
                                                    {activeIsFinal
                                                        ? t("smsReceive.noCodeFinal")
                                                        : t("smsReceive.waitingForSms")}
                                                </div>
                                            )}
                                        </div>

                                        {!activeIsFinal ? (
                                            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                                                <Button
                                                    size="sm"
                                                    variant="secondary"
                                                    loading={Boolean(actionLoading[`refresh:${activeOrder.id}`])}
                                                    onClick={() => refreshActivation(activeOrder.id)}
                                                >
                                                    <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                                                    {t("smsReceive.checkCode")}
                                                </Button>
                                                {capabilitiesOf(activeOrder.provider).replace && !hasReceivedCode(activeOrder) ? (
                                                    <ReplaceOrderButton
                                                        key={`replace:${activeOrder.id}`}
                                                        order={activeOrder}
                                                        loading={Boolean(actionLoading[`replace:${activeOrder.id}`])}
                                                        onReplace={handleReplace}
                                                    />
                                                ) : null}
                                                {capabilitiesOf(activeOrder.provider).prolong ? (
                                                    <Button
                                                        size="sm"
                                                        variant="secondary"
                                                        onClick={() => openExtend(activeOrder, "prolong")}
                                                    >
                                                        {t("smsReceive.prolong")}
                                                    </Button>
                                                ) : null}
                                                {!hasReceivedCode(activeOrder) ? (
                                                    <CancelOrderButton key={`cancel:${activeOrder.id}`} order={activeOrder} onCancel={setCancelTarget} />
                                                ) : null}
                                            </div>
                                        ) : null}
                                        {activeIsFinal ? (
                                            <div className="flex flex-wrap items-center gap-2">
                                                {Number(activeOrder.status) === 6 &&
                                                capabilitiesOf(activeOrder.provider).multiSms &&
                                                (!activeOrder.expiresAt || Date.parse(activeOrder.expiresAt) > Date.now()) ? (
                                                    <Button
                                                        size="sm"
                                                        variant="secondary"
                                                        loading={Boolean(actionLoading[`resend:${activeOrder.id}`])}
                                                        onClick={() => handleResend(activeOrder.id)}
                                                    >
                                                        <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                                                        {t("smsReceive.resend")}
                                                    </Button>
                                                ) : null}
                                                {Number(activeOrder.status) === 6 &&
                                                capabilitiesOf(activeOrder.provider).reactivate ? (
                                                    <Button
                                                        size="sm"
                                                        variant="secondary"
                                                        onClick={() => openExtend(activeOrder, "reactivate")}
                                                    >
                                                        <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                                                        {t("smsReceive.reactivate")}
                                                    </Button>
                                                ) : null}
                                                {activeOrder.smsCode ? (
                                                    <Button
                                                        size="sm"
                                                        variant="ghost"
                                                        onClick={() => openOtps(activeOrder)}
                                                    >
                                                        {t("smsReceive.otpHistory")}
                                                    </Button>
                                                ) : null}
                                            </div>
                                        ) : null}
                                    </div>
                                ) : (
                                    <div className="mt-4 rounded-control border border-dashed border-border bg-canvas px-4 py-8 text-center">
                                        <div className="text-body text-ink-secondary">
                                            {t("smsReceive.noActiveOrderTitle")}
                                        </div>
                                        <div className="mt-1 text-caption text-ink-muted">
                                            {t("smsReceive.noActiveOrderHint")}
                                        </div>
                                    </div>
                                )}
                            </div>
                            {(() => {
                                const guideProvider = providerTab;
                                const guideKeys =
                                    guideProvider === "bee"
                                        ? [
                                              "smsReceive.usageGuide.pointsRuleTip",
                                              "smsReceive.usageGuide.beeCancel",
                                              "smsReceive.usageGuide.beeOneShot",
                                              "smsReceive.usageGuide.networkTip",
                                              "smsReceive.usageGuide.refundTip",
                                              "smsReceive.usageGuide.securityTip",
                                          ]
                                        : [
                                              "smsReceive.usageGuide.pointsRuleTip",
                                              "smsReceive.usageGuide.heroWindow",
                                              "smsReceive.usageGuide.heroReplaceCancel",
                                              "smsReceive.usageGuide.networkTip",
                                              "smsReceive.usageGuide.heroExtend",
                                              "smsReceive.usageGuide.securityTip",
                                          ];
                                return (
                                    <div className="rounded-card border border-border-subtle bg-surface p-4 sm:p-5">
                                        <div className="mb-2.5 flex items-center justify-between gap-2">
                                            <h3 className="text-body font-semibold text-ink">
                                                {t("smsReceive.usageGuide.title")}
                                            </h3>
                                            <ProviderBadge provider={guideProvider} t={t} />
                                        </div>
                                        <ul className="space-y-1.5 text-caption text-ink-secondary">
                                            {guideKeys.map((key) => (
                                                <li key={key} className="flex items-start gap-2">
                                                    <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-ink-muted" />
                                                    <span>{t(key)}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                );
                            })()}
                        </div>
                    </div>
                </div>
            ) : (
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-4 py-4 sm:px-6">
                    <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                        <SegmentedTabs
                            ariaLabel={t("smsReceive.providerFilterLabel")}
                            layoutId="sms-history-provider-filter"
                            size="sm"
                            mode="group"
                            value={providerFilter}
                            onChange={setProviderFilter}
                            items={[
                                { value: "all", label: t("smsReceive.filterAllProviders") },
                                { value: "herosms", label: "HeroSMS" },
                                { value: "bee", label: "Bee-SMS" },
                            ]}
                        />
                        <SegmentedTabs
                            ariaLabel={t("smsReceive.statusFilterLabel")}
                            layoutId="sms-history-filter"
                            size="sm"
                            mode="group"
                            value={statusFilter}
                            onChange={setStatusFilter}
                            items={[
                                { value: "all", label: t("smsReceive.filterAll") },
                                { value: "waiting", label: t("smsReceive.filterWaiting") },
                                { value: "completed", label: t("smsReceive.filterCompleted") },
                                { value: "cancelled", label: t("smsReceive.filterCancelled") },
                            ]}
                        />
                        </div>
                        <Button
                            size="sm"
                            variant="secondary"
                            loading={historyLoading}
                            onClick={() => {
                                refreshHistory();
                                refreshBalance();
                            }}
                        >
                            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                            {t("smsReceive.refreshHistory")}
                        </Button>
                    </div>
                    <div className="min-h-0 flex-1">
                        <DataTable
                            columns={historyColumns}
                            rows={filteredActivations}
                            loading={historyLoading}
                            minWidth={980}
                            emptyTitle={t("smsReceive.emptyHistoryTitle")}
                            emptyHint={t("smsReceive.emptyHistoryHint")}
                        />
                    </div>
                </div>
            )}

            <ConfirmModal
                isOpen={Boolean(cancelTarget)}
                onClose={() => !cancelling && setCancelTarget(null)}
                onConfirm={handleConfirmCancel}
                confirming={cancelling}
                title={t("smsReceive.cancelConfirmTitle")}
                message={t("smsReceive.cancelConfirmMessage", {
                    phone: cancelTarget?.phone || cancelTarget?.id || "",
                })}
                confirmText={t("smsReceive.cancelConfirmAction")}
            />

            <ConfirmModal
                isOpen={rechargePromptOpen}
                onClose={() => setRechargePromptOpen(false)}
                onConfirm={() => {
                    setRechargePromptOpen(false);
                    onOpenRecharge?.();
                }}
                danger={false}
                title={t("smsReceive.insufficientPointsTitle")}
                message={t("smsReceive.insufficientPointsHint", {
                    balance: availablePointsDisplay,
                })}
                confirmText={t("smsReceive.goRecharge")}
            />

            <Modal
                isOpen={Boolean(extendModal)}
                onClose={() => !extendModal?.submitting && setExtendModal(null)}
                title={t(
                    extendModal?.kind === "reactivate"
                        ? "smsReceive.reactivateTitle"
                        : "smsReceive.prolongTitle",
                )}
                width="max-w-lg"
                height={460}
                footer={
                    <div className="flex justify-end gap-2">
                        <Button
                            size="sm"
                            variant="ghost"
                            disabled={Boolean(extendModal?.submitting)}
                            onClick={() => setExtendModal(null)}
                        >
                            {t("common.cancel", { defaultValue: "取消" })}
                        </Button>
                        <Button
                            size="sm"
                            variant="ink"
                            loading={Boolean(extendModal?.submitting)}
                            disabled={!extendModal || extendModal.selected === null || extendModal.loading}
                            onClick={submitExtend}
                        >
                            {t("smsReceive.extendConfirm")}
                        </Button>
                    </div>
                }
            >
                {extendModal ? (
                    <div className="space-y-3 text-body text-ink">
                        <p className="text-caption text-ink-muted">
                            {extendModal.kind === "reactivate"
                                ? t("smsReceive.reactivateHint")
                                : t("smsReceive.prolongHint")}
                        </p>
                        {extendModal.loading ? (
                            <LoadingSpinner fullScreen={false} text={t("smsReceive.loadingOffers")} />
                        ) : extendModal.options.length === 0 ? (
                            <div className="rounded-control border border-dashed border-border p-4 text-caption text-ink-muted">
                                {t("smsReceive.extendEmpty")}
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {extendModal.options.map((opt) => {
                                    const pts = toOfferPoints(opt.price);
                                    const active = extendModal.selected === opt.duration;
                                    return (
                                        <button
                                            key={opt.duration}
                                            type="button"
                                            onClick={() =>
                                                setExtendModal((cur) => (cur ? { ...cur, selected: opt.duration } : cur))
                                            }
                                            className={`flex w-full items-center justify-between rounded-control border px-3 py-2.5 text-left ${
                                                active
                                                    ? "border-ink bg-surface"
                                                    : "border-border-subtle bg-canvas hover:bg-surface-hover"
                                            }`}
                                        >
                                            <span>{t("smsReceive.durationHours", { hours: opt.duration })}</span>
                                            <span className="font-mono text-caption">
                                                {pts !== null
                                                    ? t("smsReceive.pointsAmount", {
                                                          points: formatSmsPoints(pts),
                                                      })
                                                    : `${opt.price} USD`}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                ) : null}
            </Modal>

            <Modal
                isOpen={Boolean(otpModal)}
                onClose={() => setOtpModal(null)}
                title={t("smsReceive.otpHistoryTitle")}
                width="max-w-lg"
                height={480}
            >
                {otpModal?.loading ? (
                    <LoadingSpinner fullScreen={false} text={t("smsReceive.loadingOffers")} />
                ) : !otpModal || otpModal.list.length === 0 ? (
                    <div className="rounded-control border border-dashed border-border p-6 text-center text-caption text-ink-muted">
                        {t("smsReceive.otpHistoryEmpty")}
                    </div>
                ) : (
                    <div className="space-y-2">
                        {otpModal.list.map((item, idx) => (
                            <div
                                key={item.id || idx}
                                className="rounded-control border border-border-subtle bg-canvas p-3"
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <span className="font-mono text-body font-medium text-success-fg">
                                        {item.smsCode || "-"}
                                    </span>
                                    <span className="text-micro text-ink-muted">
                                        {formatDateTime(item.receivedAt)}
                                    </span>
                                </div>
                                {item.smsText ? (
                                    <div className="mt-1 text-caption text-ink-secondary">{item.smsText}</div>
                                ) : null}
                            </div>
                        ))}
                    </div>
                )}
            </Modal>
        </div>
    );
}

SmsReceivePage.propTypes = {
    onOpenRecharge: PropTypes.func,
};
