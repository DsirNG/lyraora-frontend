import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bookmark, ExternalLink, RefreshCw, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { isRequestCancelled } from "@api";
import { useToast } from "@shared/hooks/useToast";
import PageSkeleton from "@shared/ui/feedback/PageSkeleton";
import Button from "@shared/ui/primitives/Button";
import SegmentedTabs from "@shared/ui/navigation/SegmentedTabs";
import { formInputCls } from "@shared/ui/forms/formStyles";
import SiteFavicon from "../components/SiteFavicon";
import { getSiteHostname, parseSafeHttpUrl } from "../utils/url";
import { quickLinksService } from "../services/quickLinksService";

const ALL_CATEGORY = "__all__";
const UNCATEGORIZED = "__uncategorized__";

const QuickLinksPage = () => {
    const { t } = useTranslation();
    const toast = useToast();
    const [records, setRecords] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [loadError, setLoadError] = useState(false);
    const [search, setSearch] = useState("");
    const [selectedCategory, setSelectedCategory] = useState(ALL_CATEGORY);
    const abortRef = useRef(null);

    const loadLinks = useCallback(
        async ({ isRefresh = false } = {}) => {
            abortRef.current?.abort();
            const controller = new AbortController();
            abortRef.current = controller;

            if (isRefresh) setRefreshing(true);
            else setLoading(true);
            setLoadError(false);

            try {
                const data = await quickLinksService.listPublic({
                    signal: controller.signal,
                    _silent: true,
                });
                if (controller.signal.aborted) return;
                setRecords(Array.isArray(data?.records) ? data.records : []);
            } catch (error) {
                if (controller.signal.aborted || isRequestCancelled(error)) return;
                setLoadError(true);
                toast.error(error?.message || t("quickLinks.loadFailed"));
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                    setRefreshing(false);
                }
            }
        },
        [t, toast],
    );

    useEffect(() => {
        void loadLinks();
        return () => abortRef.current?.abort();
    }, [loadLinks]);

    const safeRecords = useMemo(
        () =>
            records.filter((item) => {
                return Boolean(parseSafeHttpUrl(item?.url));
            }),
        [records],
    );

    const categories = useMemo(() => {
        const seen = new Map();
        let hasUncategorized = false;
        for (const item of safeRecords) {
            const cat = String(item.category || "").trim();
            if (!cat) {
                hasUncategorized = true;
                continue;
            }
            seen.set(cat, (seen.get(cat) || 0) + 1);
        }
        const items = [
            {
                value: ALL_CATEGORY,
                label: t("quickLinks.allCategories"),
                count: safeRecords.length,
            },
            ...[...seen.entries()].map(([name, count]) => ({
                value: name,
                label: name,
                count,
            })),
        ];
        if (hasUncategorized && seen.size > 0) {
            items.push({
                value: UNCATEGORIZED,
                label: t("quickLinks.uncategorized"),
                count: safeRecords.filter((item) => !String(item.category || "").trim()).length,
            });
        }
        return items;
    }, [safeRecords, t]);

    useEffect(() => {
        if (
            selectedCategory !== ALL_CATEGORY &&
            !categories.some((cat) => cat.value === selectedCategory)
        ) {
            setSelectedCategory(ALL_CATEGORY);
        }
    }, [categories, selectedCategory]);

    const filteredRecords = useMemo(() => {
        const query = search.trim().toLowerCase();
        return safeRecords.filter((item) => {
            const cat = String(item.category || "").trim();
            if (selectedCategory === UNCATEGORIZED && cat) return false;
            if (
                selectedCategory !== ALL_CATEGORY &&
                selectedCategory !== UNCATEGORIZED &&
                cat !== selectedCategory
            ) {
                return false;
            }
            if (!query) return true;
            const haystack = `${item.title || ""} ${item.description || ""} ${item.url || ""} ${cat}`.toLowerCase();
            return haystack.includes(query);
        });
    }, [safeRecords, search, selectedCategory]);

    const groups = useMemo(() => {
        const map = new Map();
        for (const item of filteredRecords) {
            const cat = String(item.category || "").trim() || t("quickLinks.uncategorized");
            if (!map.has(cat)) map.set(cat, []);
            map.get(cat).push(item);
        }
        return [...map.entries()];
    }, [filteredRecords, t]);

    const showGroupHeadings = selectedCategory === ALL_CATEGORY && groups.length > 1;

    if (loading && records.length === 0) {
        return <PageSkeleton variant="cards" />;
    }

    const renderCard = (item) => {
        const safeUrl = parseSafeHttpUrl(item.url)?.toString();
        if (!safeUrl) return null;
        const hostname = getSiteHostname(safeUrl);
        return (
            <a
                key={item.id}
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex min-w-0 items-start gap-3 rounded-xl border border-border-subtle bg-surface px-4 py-3.5 text-left transition-colors duration-150 hover:border-border-strong hover:bg-surface-hover"
            >
                <SiteFavicon url={safeUrl} iconUrl={item.iconUrl} title={item.title} />
                <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-body font-medium text-ink">
                            {item.title}
                        </span>
                        <ExternalLink
                            className="h-3.5 w-3.5 shrink-0 text-ink-faint transition-colors duration-150 group-hover:text-ink-muted"
                            aria-hidden="true"
                        />
                    </div>
                    {hostname ? (
                        <div className="mt-0.5 truncate text-micro text-ink-faint">
                            {hostname}
                        </div>
                    ) : null}
                    {item.description ? (
                        <p className="mt-1.5 line-clamp-2 text-caption text-ink-muted">
                            {item.description}
                        </p>
                    ) : null}
                </div>
            </a>
        );
    };

    return (
        <div className="flex h-full min-h-0 flex-col overflow-y-auto bg-canvas">
            <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-5 sm:px-6 lg:py-7">
                <header className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <Bookmark
                                className="h-5 w-5 shrink-0 text-brand"
                                aria-hidden="true"
                            />
                            <h1 className="text-display font-semibold tracking-tight text-ink">
                                {t("quickLinks.title")}
                            </h1>
                        </div>
                        <p className="mt-1 text-caption text-ink-muted">
                            {t("quickLinks.description")}
                        </p>
                    </div>
                    <Button
                        variant="outline"
                        size="sm"
                        loading={refreshing}
                        onClick={() => void loadLinks({ isRefresh: true })}
                    >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t("quickLinks.refresh")}</span>
                    </Button>
                </header>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative w-full sm:max-w-xs">
                        <Search
                            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
                            aria-hidden="true"
                        />
                        <input
                            type="search"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder={t("quickLinks.searchPlaceholder")}
                            aria-label={t("quickLinks.searchPlaceholder")}
                            className={`${formInputCls} h-9 pl-9 text-caption`}
                        />
                    </div>
                    {categories.length > 2 ? (
                        <SegmentedTabs
                            items={categories}
                            value={selectedCategory}
                            onChange={setSelectedCategory}
                            ariaLabel={t("quickLinks.categoryFilter")}
                            mode="group"
                            size="sm"
                        />
                    ) : null}
                </div>

                {loadError && safeRecords.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-border-subtle bg-surface px-6 py-14 text-center">
                        <p className="text-body text-ink-muted">{t("quickLinks.loadFailed")}</p>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => void loadLinks()}
                        >
                            {t("quickLinks.retry")}
                        </Button>
                    </div>
                ) : filteredRecords.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-border-subtle bg-surface px-6 py-14 text-center">
                        <Bookmark className="h-6 w-6 text-ink-faint" aria-hidden="true" />
                        <p className="text-body text-ink-muted">
                            {safeRecords.length === 0
                                ? t("quickLinks.empty")
                                : t("quickLinks.noMatch")}
                        </p>
                    </div>
                ) : showGroupHeadings ? (
                    <div className="space-y-6">
                        {groups.map(([groupName, items]) => (
                            <section key={groupName} className="space-y-3">
                                <h2 className="px-0.5 text-caption font-medium text-ink-muted">
                                    {groupName}
                                </h2>
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                    {items.map(renderCard)}
                                </div>
                            </section>
                        ))}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {filteredRecords.map(renderCard)}
                    </div>
                )}
            </div>
        </div>
    );
};

export default QuickLinksPage;
