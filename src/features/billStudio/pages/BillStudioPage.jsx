import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import {
    Coins,
    Download,
    FileImage,
    FileText,
    LogIn,
    RefreshCw,
    RotateCcw,
    Search,
    ShieldCheck,
    Sparkles,
    Stamp,
} from "lucide-react";
import { isRequestCancelled } from "@api";
import { useAuthSession } from "@features/auth/context/authSessionContextValue";
import { useToast } from "@shared/hooks/useToast";
import Button from "@shared/ui/primitives/Button";
import LoadingSpinner from "@shared/ui/feedback/LoadingSpinner";
import { formInputSmCls } from "@shared/ui/forms/formStyles";
import billStudioService, {
    base64ToBlob,
    generateDownloadKey,
    saveBlob,
} from "../services/billStudioService";
import styles from "./BillStudioPage.module.css";

const BillStudioPage = ({ onOpenRecharge }) => {
    const { t, i18n } = useTranslation();
    const toast = useToast();
    const navigate = useNavigate();
    const { isAuthenticated, refresh } = useAuthSession();
    const lang = i18n.language?.startsWith("en") ? "en" : "zh";

    const [templates, setTemplates] = useState([]);
    const [priceMilli, setPriceMilli] = useState(5000);
    const [loadingTemplates, setLoadingTemplates] = useState(true);
    const [entitlement, setEntitlement] = useState(null);

    const [selectedSlug, setSelectedSlug] = useState(null);
    const [fields, setFields] = useState([]);
    const [fieldValues, setFieldValues] = useState({});
    const [fieldFilter, setFieldFilter] = useState("");
    const [tplFilter, setTplFilter] = useState("");
    const [loadingFields, setLoadingFields] = useState(false);

    const [previewUrl, setPreviewUrl] = useState(null);
    const [previewPages, setPreviewPages] = useState(0);
    const [previewBusy, setPreviewBusy] = useState(false);
    const [exportBusy, setExportBusy] = useState(null);
    const previewSeq = useRef(0);
    const previewObjectUrl = useRef(null);

    const selected = useMemo(
        () => templates.find((item) => item.slug === selectedSlug) || null,
        [templates, selectedSlug],
    );

    const loadEntitlement = useCallback(async () => {
        if (!isAuthenticated) {
            setEntitlement(null);
            return;
        }
        try {
            const data = await billStudioService.entitlement({ _silent: true });
            setEntitlement(data || null);
        } catch (error) {
            if (!isRequestCancelled(error)) setEntitlement(null);
        }
    }, [isAuthenticated]);

    useEffect(() => {
        void loadEntitlement();
    }, [loadEntitlement]);

    useEffect(() => {
        let active = true;
        setLoadingTemplates(true);
        billStudioService
            .templates({ _silent: true })
            .then((data) => {
                if (!active) return;
                const list = Array.isArray(data?.templates) ? data.templates : [];
                setTemplates(list);
                if (typeof data?.priceMilli === "number") setPriceMilli(data.priceMilli);
                if (list.length) setSelectedSlug((prev) => prev || list[0].slug);
            })
            .catch((error) => {
                if (active && !isRequestCancelled(error)) {
                    toast.error(error?.message || t("billStudio.loadFailed"));
                }
            })
            .finally(() => {
                if (active) setLoadingTemplates(false);
            });
        return () => {
            active = false;
        };
    }, [t, toast]);

    const releasePreview = useCallback(() => {
        if (previewObjectUrl.current) {
            URL.revokeObjectURL(previewObjectUrl.current);
            previewObjectUrl.current = null;
        }
    }, []);
    useEffect(() => releasePreview, [releasePreview]);

    const renderPreview = useCallback(
        async (slug, values, { silent = false } = {}) => {
            if (!slug) return;
            const seq = ++previewSeq.current;
            setPreviewBusy(true);
            try {
                const fieldsPayload = Object.entries(values).map(([idx, value]) => ({
                    idx: Number(idx),
                    value,
                }));
                const data = await billStudioService.preview(slug, fieldsPayload, { _silent: silent });
                if (seq !== previewSeq.current) return;
                if (!data?.base64) throw new Error("empty preview");
                const blob = base64ToBlob(data.base64, data.mime || "image/png");
                releasePreview();
                const url = URL.createObjectURL(blob);
                previewObjectUrl.current = url;
                setPreviewUrl(url);
                setPreviewPages(Number(data.pages) || 0);
            } catch (error) {
                if (seq !== previewSeq.current || isRequestCancelled(error)) return;
                if (!silent) toast.error(error?.message || t("billStudio.previewFailed"));
            } finally {
                if (seq === previewSeq.current) setPreviewBusy(false);
            }
        },
        [releasePreview, t, toast],
    );

    // 切换模板：读取字段 → 渲染带水印 PNG
    useEffect(() => {
        if (!selectedSlug) return;
        let active = true;
        setLoadingFields(true);
        setPreviewUrl(null);
        releasePreview();
        billStudioService
            .fields(selectedSlug, { _silent: true })
            .then((data) => {
                if (!active) return;
                const list = Array.isArray(data?.fields) ? data.fields : [];
                const initial = {};
                list.forEach((f) => {
                    initial[f.idx] = f.value ?? "";
                });
                setFields(list);
                setFieldValues(initial);
                setFieldFilter("");
                void renderPreview(selectedSlug, initial, { silent: true });
            })
            .catch((error) => {
                if (active && !isRequestCancelled(error)) {
                    toast.error(error?.message || t("billStudio.loadFieldsFailed"));
                }
            })
            .finally(() => {
                if (active) setLoadingFields(false);
            });
        return () => {
            active = false;
        };
    }, [selectedSlug, renderPreview, releasePreview, t, toast]);

    const previewTimer = useRef(null);
    const updateField = useCallback(
        (idx, value) => {
            setFieldValues((prev) => {
                const next = { ...prev, [idx]: value };
                clearTimeout(previewTimer.current);
                previewTimer.current = setTimeout(() => {
                    void renderPreview(selectedSlug, next, { silent: true });
                }, 500);
                return next;
            });
        },
        [selectedSlug, renderPreview],
    );
    useEffect(() => () => clearTimeout(previewTimer.current), []);

    const resetFields = useCallback(() => {
        const initial = {};
        fields.forEach((f) => {
            initial[f.idx] = f.value ?? "";
        });
        setFieldValues(initial);
        void renderPreview(selectedSlug, initial);
    }, [fields, selectedSlug, renderPreview]);

    const handleExport = useCallback(
        async (format) => {
            if (!selectedSlug || exportBusy) return;
            if (!isAuthenticated) {
                toast.info(t("billStudio.loginRequired"));
                navigate("/login");
                return;
            }
            setExportBusy(format);
            const bizKey = generateDownloadKey();
            try {
                const fieldsPayload = Object.entries(fieldValues).map(([idx, value]) => ({
                    idx: Number(idx),
                    value,
                }));
                const data = await billStudioService.export({
                    slug: selectedSlug,
                    fields: fieldsPayload,
                    format,
                    bizKey,
                });
                const mime = data?.mime || (format === "pdf" ? "application/pdf" : "image/png");
                const blob = base64ToBlob(data?.base64, mime);
                const ext = format === "pdf" ? "pdf" : "png";
                const base = (selected?.slug || "statement").replace(/[^a-z0-9-]/gi, "");
                saveBlob(blob, `${base}-${Date.now()}.${ext}`);
                if (data?.free) toast.success(t("billStudio.exportFreeSuccess"));
                else toast.success(t("billStudio.exportSuccess", { points: (data?.charged || priceMilli) / 1000 }));
                void loadEntitlement();
                void refresh();
            } catch (error) {
                if (isRequestCancelled(error)) return;
                toast.error(error?.message || t("billStudio.exportFailed"));
                void loadEntitlement();
            } finally {
                setExportBusy(null);
            }
        },
        [selectedSlug, selected, exportBusy, isAuthenticated, fieldValues, priceMilli,
            loadEntitlement, navigate, refresh, t, toast],
    );

    const regionGroups = useMemo(() => {
        const kw = tplFilter.trim().toLowerCase();
        const list = templates.filter((item) => {
            if (!kw) return true;
            return [item.title, item.org, item.region, item.slug, item.docType]
                .join(" ")
                .toLowerCase()
                .includes(kw);
        });
        const groups = new Map();
        list.forEach((item) => {
            if (!groups.has(item.region)) groups.set(item.region, []);
            groups.get(item.region).push(item);
        });
        return [...groups.entries()];
    }, [templates, tplFilter]);

    const visibleFields = useMemo(() => {
        const kw = fieldFilter.trim().toLowerCase();
        if (!kw) return fields;
        return fields.filter((f) =>
            [f.label, f.value].join(" ").toLowerCase().includes(kw),
        );
    }, [fields, fieldFilter]);

    const pricePoints = priceMilli / 1000;
    const freeAvailable = entitlement?.freeAvailable ?? null;
    const balancePoints =
        entitlement?.balance !== undefined && entitlement?.balance !== null
            ? entitlement.balance / 1000
            : null;

    if (loadingTemplates) {
        return (
            <div className={styles.center}>
                <LoadingSpinner />
            </div>
        );
    }

    return (
        <div className={styles.page}>
            <header className={styles.topbar}>
                <div className={styles.brand}>
                    <span className={styles.mark}>
                        <Stamp size={18} strokeWidth={2} />
                    </span>
                    <div>
                        <h1 className={styles.title}>{t("billStudio.title")}</h1>
                        <p className={styles.subtitle}>{t("billStudio.subtitle")}</p>
                    </div>
                </div>
                <div className={styles.headerRight}>
                    {isAuthenticated ? (
                        <>
                            <span className={styles.balance}>
                                <Coins size={15} />
                                {balancePoints !== null
                                    ? t("billStudio.balance", { points: balancePoints })
                                    : "—"}
                            </span>
                            {freeAvailable && (
                                <span className={styles.freeBadge}>
                                    <Sparkles size={14} />
                                    {t("billStudio.freeFirstHint")}
                                </span>
                            )}
                            {onOpenRecharge && (
                                <Button size="sm" variant="outline" onClick={onOpenRecharge}>
                                    {t("billStudio.recharge")}
                                </Button>
                            )}
                        </>
                    ) : (
                        <Button size="sm" onClick={() => navigate("/login")}>
                            <LogIn size={15} />
                            {t("billStudio.signIn")}
                        </Button>
                    )}
                </div>
            </header>

            <div className={styles.layout}>
                {/* 模板库 */}
                <aside className={styles.tplPanel}>
                    <div className={styles.panelHead}>
                        <div className={styles.panelTitle}>
                            {t("billStudio.templates")}
                            <span>{templates.length}</span>
                        </div>
                        <div className={styles.searchWrap}>
                            <Search size={14} />
                            <input
                                className={formInputSmCls}
                                value={tplFilter}
                                onChange={(e) => setTplFilter(e.target.value)}
                                placeholder={t("billStudio.searchTemplate")}
                            />
                        </div>
                    </div>
                    <div className={styles.tplList}>
                        {regionGroups.map(([region, items]) => (
                            <div key={region}>
                                <div className={styles.groupLabel}>{region}</div>
                                {items.map((item) => (
                                    <button
                                        key={item.slug}
                                        type="button"
                                        className={`${styles.tplItem} ${
                                            selectedSlug === item.slug ? styles.tplItemActive : ""
                                        }`}
                                        onClick={() => setSelectedSlug(item.slug)}
                                    >
                                        <span className={styles.tplTitle}>
                                            {item.flag ? `${item.flag} ` : ""}
                                            {lang === "en" ? item.org || item.title : item.title}
                                        </span>
                                        <span className={styles.tplMeta}>
                                            {item.badge || item.docType} · {item.pages} {t("billStudio.pages")}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        ))}
                        {!regionGroups.length && (
                            <div className={styles.empty}>{t("billStudio.noTemplate")}</div>
                        )}
                    </div>
                </aside>

                {/* 字段表单 */}
                <aside className={styles.fieldPanel}>
                    <div className={styles.panelHead}>
                        <div className={styles.panelTitle}>
                            {t("billStudio.fields")}
                            <span>{fields.length}</span>
                        </div>
                        <div className={styles.searchWrap}>
                            <Search size={14} />
                            <input
                                className={formInputSmCls}
                                value={fieldFilter}
                                onChange={(e) => setFieldFilter(e.target.value)}
                                placeholder={t("billStudio.searchField")}
                            />
                        </div>
                    </div>
                    <div className={styles.fieldList}>
                        {loadingFields ? (
                            <div className={styles.empty}>{t("billStudio.loadingFields")}</div>
                        ) : visibleFields.length ? (
                            visibleFields.map((f) => (
                                <label key={f.idx} className={styles.fieldItem}>
                                    <span className={styles.fieldLabel}>{f.label}</span>
                                    {f.multiline ? (
                                        <textarea
                                            rows={2}
                                            className={formInputSmCls}
                                            value={fieldValues[f.idx] ?? ""}
                                            onChange={(e) => updateField(f.idx, e.target.value)}
                                        />
                                    ) : (
                                        <input
                                            type="text"
                                            className={formInputSmCls}
                                            value={fieldValues[f.idx] ?? ""}
                                            onChange={(e) => updateField(f.idx, e.target.value)}
                                        />
                                    )}
                                </label>
                            ))
                        ) : (
                            <div className={styles.empty}>{t("billStudio.noField")}</div>
                        )}
                    </div>
                </aside>

                {/* 预览与下载 */}
                <section className={styles.previewPane}>
                    <div className={styles.previewBar}>
                        <div className={styles.previewName}>
                            <span className={styles.wmTag}>
                                <ShieldCheck size={13} />
                                {t("billStudio.watermarkPreview")}
                            </span>
                            <span className={styles.previewTitle}>
                                {selected ? (lang === "en" ? selected.org || selected.title : selected.title) : ""}
                            </span>
                            {previewPages > 0 && (
                                <span className={styles.pageCount}>
                                    {previewPages} {t("billStudio.pages")}
                                </span>
                            )}
                        </div>
                        <div className={styles.previewActions}>
                            <Button
                                size="sm"
                                variant="ghost"
                                disabled={!selectedSlug || previewBusy || loadingFields}
                                onClick={resetFields}
                                title={t("billStudio.reset")}
                            >
                                <RotateCcw size={14} />
                            </Button>
                            <Button
                                size="sm"
                                variant="ghost"
                                disabled={!selectedSlug || previewBusy || loadingFields}
                                onClick={() => renderPreview(selectedSlug, fieldValues)}
                                title={t("billStudio.refreshPreview")}
                            >
                                <RefreshCw size={14} className={previewBusy ? styles.spin : ""} />
                            </Button>
                        </div>
                    </div>

                    <div className={styles.previewBody}>
                        {previewUrl ? (
                            <img
                                src={previewUrl}
                                alt={selected?.title || ""}
                                className={styles.previewImage}
                            />
                        ) : (
                            <div className={styles.previewPlaceholder}>
                                <LoadingSpinner />
                                <span>{t("billStudio.generatingPreview")}</span>
                            </div>
                        )}
                    </div>

                    <div className={styles.downloadBar}>
                        <p className={styles.priceHint}>
                            {freeAvailable
                                ? t("billStudio.pricingFirstFree", { points: pricePoints })
                                : t("billStudio.pricing", { points: pricePoints })}
                        </p>
                        <div className={styles.downloadButtons}>
                            <Button
                                disabled={!selectedSlug || Boolean(exportBusy)}
                                onClick={() => handleExport("pdf")}
                            >
                                <FileText size={16} />
                                {exportBusy === "pdf"
                                    ? t("billStudio.exporting")
                                    : t("billStudio.downloadPdf")}
                            </Button>
                            <Button
                                variant="outline"
                                disabled={!selectedSlug || Boolean(exportBusy)}
                                onClick={() => handleExport("png")}
                            >
                                <FileImage size={16} />
                                {exportBusy === "png"
                                    ? t("billStudio.exporting")
                                    : t("billStudio.downloadPng")}
                            </Button>
                        </div>
                    </div>
                </section>
            </div>
        </div>
    );
};

export default BillStudioPage;
