import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PropTypes from "prop-types";
import { useTranslation } from "react-i18next";
import {
    CheckCircle2,
    Coins,
    Copy,
    History,
    MessageSquareCode,
    PhoneCall,
    PlusCircle,
    RefreshCw,
    RotateCcw,
    Search,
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
    POPULAR_SMS_COUNTRIES,
    SMS_PROVIDER_CAPABILITIES,
    POPULAR_SMS_SERVICES,
    formatSmsPoints,
    generateSmsRequestId,
    getCountryLabel,
    getOrderCostPoints,
    getServiceLabel,
    isFinalSmsStatus,
    normalizeOffers,
    usdToSmsPoints,
} from "../services/smsService";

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
    const [beeCountries, setBeeCountries] = useState([]);
    const [providerFilter, setProviderFilter] = useState("all");
    const [extendModal, setExtendModal] = useState(null);
    const [otpModal, setOtpModal] = useState(null);

    // Offer query controls
    const [countryChoice, setCountryChoice] = useState(String(POPULAR_SMS_COUNTRIES[0].id));
    const [customCountry, setCustomCountry] = useState("");
    const [serviceChoice, setServiceChoice] = useState(POPULAR_SMS_SERVICES[0].code);
    const [customService, setCustomService] = useState("");
    const [verificationType, setVerificationType] = useState("sms");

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

    const offerPointsPerUsd = useMemo(() => {
        if (!pointsPerUsd) return null;
        return pointsPerUsd * (1 + markupPercent / 100);
    }, [pointsPerUsd, markupPercent]);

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

    const effectiveCountry = useMemo(() => {
        const raw = countryChoice === CUSTOM_OPTION ? customCountry.trim() : countryChoice;
        if (!/^\d{1,3}$/.test(raw)) return null;
        const num = Number(raw);
        return Number.isInteger(num) && num >= 0 && num <= 999 ? num : null;
    }, [countryChoice, customCountry]);

    const effectiveService = useMemo(() => {
        const raw = (serviceChoice === CUSTOM_OPTION ? customService : serviceChoice).trim().toLowerCase();
        return /^[a-z]{2,4}$/.test(raw) ? raw : "";
    }, [serviceChoice, customService]);

    const activeOrder = useMemo(() => {
        if (activeOrderId) {
            const found = activations.find((item) => String(item.id) === String(activeOrderId));
            if (found) return found;
        }
        return activations.find((item) => !isFinalSmsStatus(item.status)) || activations[0] || null;
    }, [activeOrderId, activations]);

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
            if (overview && overview.balance !== undefined && overview.balance !== null) {
                setPointsBalanceMilli(Number(overview.balance));
            }
        } catch (error) {
            if (isRequestCancelled(error)) return;
            // Balance display is auxiliary; ignore silent refresh errors.
        }
    }, []);

    const fetchOffers = useCallback(
        async ({
            country = effectiveCountry,
            service = effectiveService,
            type = verificationType,
            provider = providerTab,
            silent = false,
        } = {}) => {
            if (country === null || !service) {
                if (!silent) toastRef.current.error(tRef.current("smsReceive.invalidSelection"));
                return;
            }
            setOffersLoading(true);
            try {
                const res = await smsService.getOffers(
                    {
                        verificationType: provider === "bee" ? "sms" : type,
                        countries: [country],
                        services: [service],
                        provider,
                    },
                    { _silent: true },
                );
                if (!mountedRef.current) return;
                const list = normalizeOffers(res, { country, service });
                setOffers(list);
                setOffersQueried(true);
            } catch (error) {
                if (isRequestCancelled(error) || !mountedRef.current) return;
                setOffers([]);
                setOffersQueried(true);
                if (!silent) {
                    toastRef.current.error(
                        error?.response?.data?.message || error?.message || tRef.current("smsReceive.offersLoadFailed"),
                    );
                }
            } finally {
                if (mountedRef.current) setOffersLoading(false);
            }
        },
        [effectiveCountry, effectiveService, verificationType, providerTab],
    );

    const fetchOffersRef = useRef(fetchOffers);
    fetchOffersRef.current = fetchOffers;

    const loadBeeCountries = useCallback(async () => {
        try {
            const res = await smsService.getCountries({ provider: "bee" }, { _silent: true });
            if (!mountedRef.current) return;
            const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
            setBeeCountries(list.filter((item) => Number.isInteger(Number(item?.id))));
        } catch {
            // Fall back to the common country list when catalogue loading fails.
        }
    }, []);

    const handleProviderTabChange = (next) => {
        if (next === providerTab || !providerEnabled(next)) return;
        setProviderTab(next);
        pendingBuyRequestRef.current = { key: "", requestId: "" };
        const nextType = next === "bee" ? "sms" : verificationType;
        setVerificationType(nextType);
        setOffers([]);
        setOffersQueried(false);
        if (next === "bee") loadBeeCountries();
        fetchOffersRef.current({
            country: effectiveCountry,
            service: effectiveService,
            type: nextType,
            provider: next,
            silent: true,
        });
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
            if (pointsRes && pointsRes.balance !== undefined && pointsRes.balance !== null) {
                setPointsBalanceMilli(Number(pointsRes.balance));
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
            if (beeOn) loadBeeCountries();
            if (enabled) {
                fetchOffersRef.current({
                    country: POPULAR_SMS_COUNTRIES[0].id,
                    service: POPULAR_SMS_SERVICES[0].code,
                    type: initialProvider === "bee" ? "sms" : cfg?.verificationTypes?.[0] || "sms",
                    provider: initialProvider,
                    silent: true,
                });
            }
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
    }, [loadBeeCountries]);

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
                } else if (!silent) {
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

    const handleBuy = async (offer) => {
        const activeProvider = offer?.provider || providerTab;
        const service = offer?.service || effectiveService;
        const country = offer?.country ?? effectiveCountry;
        const maxPrice = Number(offer?.price);
        if (!service || country === null) {
            toastRef.current.error(tRef.current("smsReceive.invalidSelection"));
            return;
        }
        if (!Number.isFinite(maxPrice) || maxPrice <= 0) {
            toastRef.current.error(tRef.current("smsReceive.missingOfferPrice"));
            return;
        }
        const key = `${activeProvider}:${service}:${country}:${verificationType}:${maxPrice}`;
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
            toastRef.current.error(
                error?.response?.data?.message || error?.message || tRef.current("smsReceive.buyFailed"),
            );
            refreshBalance();
        } finally {
            if (mountedRef.current) setBuyingKey("");
        }
    };

    const handleFinish = useCallback(
        async (id) => {
            setActionLoading((cur) => ({ ...cur, [`finish:${id}`]: true }));
            try {
                const updated = await smsService.finishActivation(id, { _silent: true });
                if (!mountedRef.current) return;
                if (updated) upsertActivation(updated);
                toastRef.current.success(tRef.current("smsReceive.finishSuccess"));
                refreshBalance();
            } catch (error) {
                if (isRequestCancelled(error) || !mountedRef.current) return;
                toastRef.current.error(
                    error?.response?.data?.message || error?.message || tRef.current("smsReceive.finishFailed"),
                );
            } finally {
                if (mountedRef.current) {
                    setActionLoading((cur) => ({ ...cur, [`finish:${id}`]: false }));
                }
            }
        },
        [refreshBalance, upsertActivation],
    );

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

    const countryOptions = useMemo(() => {
        const source =
            providerTab === "bee" && beeCountries.length > 0
                ? beeCountries.map((item) => ({
                      id: Number(item.id),
                      label: `${lang?.startsWith("en") ? item.nameEn || item.name : item.name} (#${item.id})`,
                  }))
                : POPULAR_SMS_COUNTRIES.map((item) => ({
                      id: item.id,
                      label: getCountryLabel(item.id, lang),
                  }));
        const dedup = new Map(source.map((item) => [String(item.id), item]));
        return [
            ...[...dedup.values()].map((item) => ({ value: String(item.id), label: item.label })),
            { value: CUSTOM_OPTION, label: t("smsReceive.customCountryOption") },
        ];
    }, [beeCountries, lang, providerTab, t]);

    const serviceOptions = useMemo(
        () => [
            ...POPULAR_SMS_SERVICES.map((item) => ({
                value: item.code,
                label: getServiceLabel(item.code, lang),
            })),
            { value: CUSTOM_OPTION, label: t("smsReceive.customServiceOption") },
        ],
        [lang, t],
    );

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
                        {getServiceLabel(row.service, lang)}
                    </span>
                ),
            },
            {
                key: "country",
                title: t("smsReceive.columns.country"),
                width: 140,
                render: (row) => (
                    <span className="text-caption text-ink-secondary">
                        {getCountryLabel(row.country, lang)}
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
                                    <Button
                                        size="xs"
                                        variant="ghost"
                                        loading={Boolean(actionLoading[`finish:${row.id}`])}
                                        onClick={() => handleFinish(row.id)}
                                    >
                                        {t("smsReceive.finish")}
                                    </Button>
                                    {row.provider !== "bee" || !row.smsCode ? (
                                        <Button
                                            size="xs"
                                            variant="ghost"
                                            className="text-danger-fg hover:text-danger-fg"
                                            onClick={() => setCancelTarget(row)}
                                        >
                                            {t("smsReceive.cancel")}
                                        </Button>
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
        [actionLoading, copyText, formatOrderPoints, handleFinish, lang, refreshActivation, t],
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
                    <div className="mx-auto mb-4 max-w-6xl">
                        <div
                            role="tablist"
                            aria-label={t("smsReceive.providerTabLabel")}
                            className="grid grid-cols-2 gap-3"
                        >
                            {[
                                { id: "herosms", name: "HeroSMS", desc: t("smsReceive.providerHeroDesc") },
                                { id: "bee", name: "Bee-SMS", desc: t("smsReceive.providerBeeDesc") },
                            ].map((item) => {
                                const enabled = providerEnabled(item.id);
                                const active = providerTab === item.id;
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={active}
                                        disabled={!enabled}
                                        onClick={() => handleProviderTabChange(item.id)}
                                        className={`rounded-card border p-3.5 text-left transition-colors sm:p-4 ${
                                            active
                                                ? "border-ink bg-surface shadow-subtle"
                                                : "border-border-subtle bg-surface hover:bg-surface-hover/60"
                                        } ${!enabled ? "cursor-not-allowed opacity-50" : ""}`}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-title text-ink">{item.name}</span>
                                            <span
                                                className={`rounded-full px-2 py-0.5 text-micro ${
                                                    enabled
                                                        ? "bg-success-soft text-success-fg"
                                                        : "bg-surface-muted text-ink-muted"
                                                }`}
                                            >
                                                {enabled
                                                    ? t("smsReceive.providerEnabled")
                                                    : t("smsReceive.providerDisabled")}
                                            </span>
                                        </div>
                                        <div className="mt-1 text-caption text-ink-muted">{item.desc}</div>
                                    </button>
                                );
                            })}
                        </div>
                        {providerTab === "bee" ? (
                            <div className="mt-2 rounded-control bg-surface-muted px-3 py-2 text-caption text-ink-secondary">
                                {t("smsReceive.beeNotice")}
                            </div>
                        ) : null}
                    </div>
                    <div className="mx-auto grid max-w-6xl gap-4 sm:gap-5 lg:grid-cols-12">
                        {/* Left: Country / Service selector + Offers */}
                        <div className="space-y-4 lg:col-span-7">
                            <div className="rounded-card border border-border-subtle bg-surface p-4 sm:p-5">
                                <div className="text-title text-ink">
                                    {t("smsReceive.selectorTitle")}
                                </div>
                                <div className="mt-1 text-caption text-ink-muted">
                                    {t("smsReceive.selectorHint")}
                                </div>

                                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                                    <FormField label={t("smsReceive.countryLabel")}>
                                        <CustomSelect
                                            size="sm"
                                            value={countryChoice}
                                            options={countryOptions}
                                            onChange={(val) => {
                                                setCountryChoice(val);
                                                if (val !== CUSTOM_OPTION && effectiveService) {
                                                    fetchOffers({
                                                        country: Number(val),
                                                        service: effectiveService,
                                                        type: verificationType,
                                                        silent: true,
                                                    });
                                                }
                                            }}
                                        />
                                    </FormField>

                                    <FormField label={t("smsReceive.serviceLabel")}>
                                        <CustomSelect
                                            size="sm"
                                            value={serviceChoice}
                                            options={serviceOptions}
                                            onChange={(val) => {
                                                setServiceChoice(val);
                                                if (val !== CUSTOM_OPTION && effectiveCountry !== null) {
                                                    fetchOffers({
                                                        country: effectiveCountry,
                                                        service: val,
                                                        type: verificationType,
                                                        silent: true,
                                                    });
                                                }
                                            }}
                                        />
                                    </FormField>

                                    {countryChoice === CUSTOM_OPTION ? (
                                        <FormField
                                            label={t("smsReceive.customCountryCode")}
                                            hint={t("smsReceive.customCountryHint")}
                                        >
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                value={customCountry}
                                                onChange={(e) => setCustomCountry(e.target.value)}
                                                placeholder="187"
                                                className={formInputSmCls}
                                            />
                                        </FormField>
                                    ) : null}

                                    {serviceChoice === CUSTOM_OPTION ? (
                                        <FormField
                                            label={t("smsReceive.customServiceCode")}
                                            hint={t("smsReceive.customServiceHint")}
                                        >
                                            <input
                                                type="text"
                                                value={customService}
                                                onChange={(e) => setCustomService(e.target.value)}
                                                placeholder="tg"
                                                className={formInputSmCls}
                                            />
                                        </FormField>
                                    ) : null}

                                    <FormField label={t("smsReceive.verificationTypeLabel")}>
                                        <CustomSelect
                                            size="sm"
                                            value={verificationType}
                                            options={verificationTypeOptions}
                                            onChange={(val) => {
                                                setVerificationType(val);
                                                if (effectiveCountry !== null && effectiveService) {
                                                    fetchOffers({
                                                        country: effectiveCountry,
                                                        service: effectiveService,
                                                        type: val,
                                                        silent: true,
                                                    });
                                                }
                                            }}
                                        />
                                    </FormField>

                                    <div className="flex items-end">
                                        <Button
                                            variant="secondary"
                                            size="sm"
                                            className="w-full"
                                            loading={offersLoading}
                                            onClick={() => fetchOffers()}
                                        >
                                            <Search className="mr-1.5 h-3.5 w-3.5" />
                                            {t("smsReceive.queryOffers")}
                                        </Button>
                                    </div>
                                </div>
                            </div>

                            {/* Offers List */}
                            <div className="rounded-card border border-border-subtle bg-surface p-4 sm:p-5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="text-title text-ink">
                                        {t("smsReceive.offersTitle")}
                                    </div>
                                    <span className="text-micro text-ink-muted">
                                        {offerPointsPerUsd
                                            ? t("smsReceive.pointsRateNotice", {
                                                  rate: formatSmsPoints(Number(offerPointsPerUsd.toFixed(4))),
                                              })
                                            : t("smsReceive.pointsBillingNotice")}
                                    </span>
                                </div>

                                {offersLoading ? (
                                    <div className="py-10">
                                        <LoadingSpinner text={t("smsReceive.loadingOffers")} />
                                    </div>
                                ) : offers.length > 0 ? (
                                    <div className="mt-3 divide-y divide-border-subtle">
                                        {offers.map((offer, index) => {
                                            const buyKey = `${offer.service}:${offer.country}:${verificationType}:${offer.price}`;
                                            const outOfStock = offer.count !== null && offer.count <= 0;
                                            const offerPoints = usdToSmsPoints(offer.price, offerPointsPerUsd);
                                            const priceText =
                                                offerPoints !== null
                                                    ? t("smsReceive.pointsAmount", {
                                                          points: formatSmsPoints(offerPoints),
                                                      })
                                                    : "-";
                                            return (
                                                <div
                                                    key={`${buyKey}:${offer.operator || index}`}
                                                    className="flex flex-col gap-3 py-3 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                                                >
                                                    <div className="min-w-0">
                                                        <div className="text-body font-medium text-ink">
                                                            {getServiceLabel(offer.service, lang)} ·{" "}
                                                            {getCountryLabel(offer.country, lang)}
                                                        </div>
                                                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-caption text-ink-muted">
                                                            <span>
                                                                {t("smsReceive.stockLabel", {
                                                                    count:
                                                                        offer.count === null
                                                                            ? t("smsReceive.stockUnknown")
                                                                            : offer.count,
                                                                })}
                                                            </span>
                                                            {offer.operator ? (
                                                                <span>· {offer.operator}</span>
                                                            ) : null}
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center justify-between gap-3 sm:justify-end">
                                                        <div className="font-mono text-heading text-ink">
                                                            {priceText}
                                                        </div>
                                                        <Button
                                                            variant="ink"
                                                            size="sm"
                                                            disabled={
                                                                outOfStock ||
                                                                Boolean(buyingKey) ||
                                                                !Number.isFinite(Number(offer.price))
                                                            }
                                                            loading={buyingKey === buyKey}
                                                            onClick={() => handleBuy(offer)}
                                                        >
                                                            <PhoneCall className="mr-1.5 h-3.5 w-3.5" />
                                                            {t("smsReceive.getNumber")}
                                                        </Button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div className="mt-4 rounded-control border border-dashed border-border bg-canvas px-4 py-6 text-center">
                                        <div className="text-body text-ink-secondary">
                                            {offersQueried
                                                ? t("smsReceive.noOffersFound")
                                                : t("smsReceive.selectToQuery")}
                                        </div>
                                    </div>
                                )}
                            </div>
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
                                                <span>{getServiceLabel(activeOrder.service, lang)}</span>
                                                <span>{getCountryLabel(activeOrder.country, lang)}</span>
                                                <span className="font-mono">
                                                    {formatOrderPoints(activeOrder)}
                                                </span>
                                                {activeOrder.expiresAt && !activeIsFinal ? (
                                                    <span>
                                                        {t("smsReceive.expiresAtLabel", {
                                                            time: formatDateTime(activeOrder.expiresAt),
                                                        })}
                                                    </span>
                                                ) : null}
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
                                                {capabilitiesOf(activeOrder.provider).replace ? (
                                                    <Button
                                                        size="sm"
                                                        variant="secondary"
                                                        loading={Boolean(actionLoading[`replace:${activeOrder.id}`])}
                                                        onClick={() => handleReplace(activeOrder.id)}
                                                    >
                                                        <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                                                        {t("smsReceive.replace")}
                                                    </Button>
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
                                                <Button
                                                    size="sm"
                                                    variant="secondary"
                                                    loading={Boolean(actionLoading[`finish:${activeOrder.id}`])}
                                                    onClick={() => handleFinish(activeOrder.id)}
                                                >
                                                    <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                                                    {t("smsReceive.finish")}
                                                </Button>
                                                {activeOrder.provider !== "bee" || !activeOrder.smsCode ? (
                                                    <Button
                                                        size="sm"
                                                        variant="ghost"
                                                        className="text-danger-fg hover:text-danger-fg"
                                                        onClick={() => setCancelTarget(activeOrder)}
                                                    >
                                                        <XCircle className="mr-1.5 h-3.5 w-3.5" />
                                                        {t("smsReceive.cancel")}
                                                    </Button>
                                                ) : null}
                                            </div>
                                        ) : null}
                                        {activeIsFinal ? (
                                            <div className="flex flex-wrap items-center gap-2">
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
                            <LoadingSpinner text={t("smsReceive.loadingOffers")} />
                        ) : extendModal.options.length === 0 ? (
                            <div className="rounded-control border border-dashed border-border p-4 text-caption text-ink-muted">
                                {t("smsReceive.extendEmpty")}
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {extendModal.options.map((opt) => {
                                    const pts = usdToSmsPoints(opt.price, offerPointsPerUsd);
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
                    <LoadingSpinner text={t("smsReceive.loadingOffers")} />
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
