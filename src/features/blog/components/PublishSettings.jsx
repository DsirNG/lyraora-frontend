import React from "react";
import { AlignLeft, FileText, Image as ImageIcon, Images, Layout, Tag as TagIcon, Trash2 } from "lucide-react";
import Drawer from "@shared/ui/overlays/Drawer";
import CustomSelect from "@shared/ui/forms/CustomSelect";
import { formInputCls } from "@shared/ui/forms/formStyles";
import CreatableMultiSelect from "@shared/ui/forms/CreatableMultiSelect";
import Button from "@shared/ui/primitives/Button";
import SegmentedTabs from "@shared/ui/navigation/SegmentedTabs";
import EditorialCover from "./EditorialCover";
import { extractMarkdownImages } from "./PictureStylePreview";

const DEFAULT_COVER_URL = "https://www.lyraora.com/default-cover.svg";
const POST_TYPE_MARKER_RE = /<!--\s*post[_-]?type\s*:\s*(?:article|picture|newspic|gallery)\s*-->\s*/gi;

function detectEditorPostType(content = "") {
    if (/<!--\s*post[_-]?type\s*:\s*article\s*-->/i.test(content)) return "article";
    if (/<!--\s*post[_-]?type\s*:\s*(?:picture|newspic|gallery)\s*-->/i.test(content)) return "picture";
    return extractMarkdownImages(content).length >= 6 ? "picture" : "article";
}

function applyPostTypeMarker(content = "", nextType) {
    const cleaned = String(content || "").replace(POST_TYPE_MARKER_RE, "").replace(/^\s+/, "");
    return `<!-- post_type: ${nextType} -->\n\n${cleaned}`;
}

/**
 * 博客发布页右侧设置抽屉：封面、分类、标签、摘要
 */
const PublishSettings = ({
    t,
    isSettingsOpen,
    categories,
    availableTags,
    values,
    content = "",
    onChange,
    onToggleSettings,
}) => {
    const firstContentImage = extractMarkdownImages(content)[0] || "";
    const coverImage = values.coverImage || "";
    const currentPostType = detectEditorPostType(content);

    return (
        <Drawer
            isOpen={isSettingsOpen}
            onClose={onToggleSettings}
            title={t("blog.publishSettings", "Document settings")}
            side="right"
            width="max-w-sm"
        >
            <div className="space-y-6">
                <section className="space-y-3">
                    <div className="flex items-center gap-2 text-ink-muted">
                        <FileText className="h-4 w-4" aria-hidden="true" />
                        <span className="text-micro font-semibold uppercase tracking-widest">
                            {t("blog.postTypeLabel")}
                        </span>
                    </div>
                    <SegmentedTabs
                        size="sm"
                        mode="group"
                        layoutId="publish-post-type-switch"
                        ariaLabel={t("blog.postTypeLabel")}
                        value={currentPostType}
                        onChange={(nextType) =>
                            onChange("content", applyPostTypeMarker(content, nextType))
                        }
                        items={[
                            {
                                value: "article",
                                icon: FileText,
                                label: t("blog.postTypeArticle"),
                            },
                            {
                                value: "picture",
                                icon: Images,
                                label: t("blog.postTypePicture"),
                            },
                        ]}
                    />
                    <div className="text-micro text-ink-faint">
                        {currentPostType === "picture"
                            ? t("blog.postTypePictureHint")
                            : t("blog.postTypeArticleHint")}
                    </div>
                </section>

                <section className="space-y-3">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-ink-muted">
                            <ImageIcon className="h-4 w-4" aria-hidden="true" />
                            <span className="text-micro font-semibold uppercase tracking-widest">
                                {t("blog.coverLabel")}
                            </span>
                        </div>
                        {coverImage ? (
                            <button
                                type="button"
                                onClick={() => onChange("coverImage", "")}
                                className="inline-flex items-center gap-1 text-micro text-ink-faint transition-colors hover:text-danger-fg"
                            >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                                <span>{t("blog.coverClear")}</span>
                            </button>
                        ) : null}
                    </div>

                    <div className="overflow-hidden rounded-xl border border-border-subtle">
                        <EditorialCover
                            coverImage={coverImage || firstContentImage}
                            title=""
                            variant="card"
                        />
                    </div>

                    <input
                        type="url"
                        value={coverImage}
                        onChange={(e) => onChange("coverImage", e.target.value)}
                        placeholder={t("blog.coverPlaceholder")}
                        className={formInputCls}
                    />

                    <div className="flex flex-wrap gap-2">
                        <Button
                            size="sm"
                            variant="outline"
                            disabled={!firstContentImage}
                            onClick={() =>
                                firstContentImage &&
                                onChange("coverImage", firstContentImage)
                            }
                        >
                            {t("blog.coverUseFirstImage")}
                        </Button>
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                                onChange("coverImage", DEFAULT_COVER_URL)
                            }
                        >
                            {t("blog.coverUseDefault")}
                        </Button>
                    </div>

                    <div className="text-micro text-ink-faint">
                        {t("blog.coverHint")}
                    </div>
                </section>

                <section className="space-y-3">
                    <div className="flex items-center gap-2 text-ink-muted">
                        <Layout className="h-4 w-4" aria-hidden="true" />
                        <span className="text-micro font-semibold uppercase tracking-widest">
                            {t("blog.categoryLabel")}
                        </span>
                    </div>
                    <CustomSelect
                        options={categories}
                        value={values.categoryId}
                        onChange={(val) => onChange("categoryId", val)}
                        placeholder={t("blog.categoryPlaceholder")}
                        className="w-full"
                    />
                </section>

                <section className="relative space-y-3">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-ink-muted">
                            <TagIcon className="h-4 w-4" aria-hidden="true" />
                            <span className="text-micro font-semibold uppercase tracking-widest">
                                {t("blog.tagLabel")}
                            </span>
                        </div>
                        <span className="text-micro font-medium text-ink-faint">
                            Press Enter ↵
                        </span>
                    </div>
                    <CreatableMultiSelect
                        value={values.tags}
                        onChange={(newTags) => onChange("tags", newTags)}
                        options={availableTags}
                    />
                </section>

                <section className="space-y-3">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-ink-muted">
                            <AlignLeft className="h-4 w-4" aria-hidden="true" />
                            <span className="text-micro font-semibold uppercase tracking-widest">
                                {t("blog.summaryLabel")}
                            </span>
                        </div>
                        <span
                            className={`text-micro font-medium tabular-nums ${values.summary.length > 100 ? "text-danger-fg" : "text-ink-faint"}`}
                        >
                            {values.summary.length} / 100
                        </span>
                    </div>
                    <textarea
                        value={values.summary}
                        onChange={(e) => onChange("summary", e.target.value)}
                        placeholder={t("blog.summaryPlaceholder")}
                        className={`${formInputCls} h-40 resize-none leading-relaxed custom-scrollbar`}
                    />
                    <div className="text-micro text-ink-faint">
                        {t("blog.summaryHint")}
                    </div>
                </section>
            </div>
        </Drawer>
    );
};

export default PublishSettings;
