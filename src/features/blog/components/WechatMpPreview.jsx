import React, { useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useTranslation } from "react-i18next";
import { AlertTriangle, Globe, Images, Smartphone } from "lucide-react";
import SegmentedTabs from "@shared/ui/navigation/SegmentedTabs";
import remarkSafeInlineHtml from "./remarkSafeInlineHtml";
import {
    extractNumberedHeading,
    extractPlainCodeText,
    extractWechatPreviewMeta,
    isWechatMpHost,
    MAX_WECHAT_CONTENT_CHARS,
    MAX_WECHAT_INLINE_IMAGES,
    safeRemoteUrl,
} from "./wechatMpPreviewUtils";

const WECHAT_FONT_FAMILY =
    "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif";
const WECHAT_CODE_FONT_FAMILY = "Menlo, Monaco, Consolas, monospace";

/**
 * Compact segmented toggle for switching between Web and WeChat Official Account preview styles.
 */
export function PreviewStyleSwitch({
    value = "web",
    onChange,
    layoutId = "article-preview-style",
    className = "",
}) {
    const { t } = useTranslation();
    const items = [
        {
            value: "web",
            icon: Globe,
            label: t("blog.wechatPreview.webStyle"),
        },
        {
            value: "wechat",
            icon: Smartphone,
            label: t("blog.wechatPreview.wechatStyle"),
        },
        {
            value: "picture",
            icon: Images,
            label: t("blog.wechatPreview.pictureStyle"),
        },
    ];

    return (
        <SegmentedTabs
            size="sm"
            mode="group"
            layoutId={layoutId}
            ariaLabel={t("blog.wechatPreview.switchAria")}
            value={value}
            onChange={onChange}
            items={items}
            className={className}
        />
    );
}

/**
 * Mirrors backend renderWechatMpHtml inline styles inside a phone-width WeChat article frame.
 */
const WechatMpPreview = ({
    title,
    coverImage,
    author,
    content = "",
    className = "",
}) => {
    const { t } = useTranslation();
    const [failedCoverUrl, setFailedCoverUrl] = useState(null);
    const coverFailed = Boolean(coverImage) && failedCoverUrl === coverImage;
    const meta = useMemo(() => extractWechatPreviewMeta(content), [content]);
    const overImageLimit = meta.imageCount > MAX_WECHAT_INLINE_IMAGES;
    const overLengthLimit = meta.contentLength > MAX_WECHAT_CONTENT_CHARS;

    const components = {
        h1({ children }) {
            return (
                <div
                    role="heading"
                    aria-level={1}
                    style={{
                        margin: "24px 0 16px",
                        paddingBottom: "10px",
                        borderBottom: "1px solid #e2e8f0",
                        fontSize: "20px",
                        lineHeight: 1.45,
                        fontWeight: 700,
                        color: "#0f172a",
                        letterSpacing: "0.3px",
                    }}
                >
                    {children}
                </div>
            );
        },
        h2({ node, children }) {
            const fallbackIndex =
                meta.h2LineToIndex.get(node?.position?.start?.line) ?? 1;
            const { badge, content: titleContent } = extractNumberedHeading(
                children,
                fallbackIndex,
            );
            return (
                <section
                    role="heading"
                    aria-level={2}
                    style={{
                        margin: "28px 0 14px",
                        paddingBottom: "8px",
                        borderBottom: "1px solid #f1f5f9",
                    }}
                >
                    <span
                        style={{
                            display: "inline-block",
                            marginRight: "8px",
                            padding: "1px 7px",
                            background: "#0f172a",
                            color: "#ffffff",
                            borderRadius: "4px",
                            fontSize: "12px",
                            fontWeight: 700,
                            lineHeight: 1.5,
                            verticalAlign: "middle",
                            letterSpacing: "0.5px",
                        }}
                    >
                        {badge}
                    </span>
                    <span
                        style={{
                            fontSize: "17px",
                            lineHeight: 1.5,
                            fontWeight: 700,
                            color: "#0f172a",
                            verticalAlign: "middle",
                        }}
                    >
                        {titleContent}
                    </span>
                </section>
            );
        },
        h3({ children }) {
            return (
                <div
                    role="heading"
                    aria-level={3}
                    style={{
                        margin: "20px 0 10px",
                        paddingLeft: "10px",
                        borderLeft: "3px solid #71717a",
                        fontSize: "15.5px",
                        lineHeight: 1.5,
                        fontWeight: 600,
                        color: "#18181b",
                    }}
                >
                    {children}
                </div>
            );
        },
        h4({ children }) {
            return (
                <div
                    role="heading"
                    aria-level={4}
                    style={{
                        margin: "20px 0 10px",
                        paddingLeft: "10px",
                        borderLeft: "3px solid #71717a",
                        fontSize: "15.5px",
                        lineHeight: 1.5,
                        fontWeight: 600,
                        color: "#18181b",
                    }}
                >
                    {children}
                </div>
            );
        },
        h5({ children }) {
            return (
                <div
                    role="heading"
                    aria-level={5}
                    style={{
                        margin: "20px 0 10px",
                        paddingLeft: "10px",
                        borderLeft: "3px solid #71717a",
                        fontSize: "15.5px",
                        lineHeight: 1.5,
                        fontWeight: 600,
                        color: "#18181b",
                    }}
                >
                    {children}
                </div>
            );
        },
        h6({ children }) {
            return (
                <div
                    role="heading"
                    aria-level={6}
                    style={{
                        margin: "20px 0 10px",
                        paddingLeft: "10px",
                        borderLeft: "3px solid #71717a",
                        fontSize: "15.5px",
                        lineHeight: 1.5,
                        fontWeight: 600,
                        color: "#18181b",
                    }}
                >
                    {children}
                </div>
            );
        },
        p({ children, style }) {
            return (
                <div
                    style={{
                        margin: "0 0 16px",
                        fontSize: "15px",
                        lineHeight: 1.85,
                        letterSpacing: "0.4px",
                        color: "#27272a",
                        wordBreak: "break-word",
                        textAlign: "justify",
                        ...style,
                    }}
                >
                    {children}
                </div>
            );
        },
        strong({ children, style }) {
            return (
                <strong
                    style={{
                        color: "#18181b",
                        fontWeight: 700,
                        ...style,
                    }}
                >
                    {children}
                </strong>
            );
        },
        blockquote({ children, style }) {
            return (
                <blockquote
                    className="[&>div:last-child]:!mb-0"
                    style={{
                        margin: "20px 0",
                        padding: "4px 0 4px 14px",
                        borderLeft: "3px solid #a1a1aa",
                        color: "#52525b",
                        fontSize: "14.5px",
                        lineHeight: 1.85,
                        ...style,
                    }}
                >
                    {children}
                </blockquote>
            );
        },
        table({ children }) {
            return (
                <section style={{ margin: "20px 0", overflowX: "auto" }}>
                    <table
                        style={{
                            width: "100%",
                            borderCollapse: "collapse",
                            fontSize: "14px",
                            lineHeight: 1.65,
                        }}
                    >
                        {children}
                    </table>
                </section>
            );
        },
        th({ children, style }) {
            return (
                <th
                    style={{
                        padding: "10px 12px",
                        color: "#18181b",
                        fontWeight: 600,
                        borderBottom: "1.5px solid #d4d4d8",
                        textAlign: style?.textAlign || "left",
                    }}
                >
                    {children}
                </th>
            );
        },
        td({ children, style }) {
            return (
                <td
                    style={{
                        padding: "10px 12px",
                        borderBottom: "1px solid #e4e4e7",
                        color: "#3f3f46",
                        verticalAlign: "top",
                        textAlign: style?.textAlign || "left",
                    }}
                >
                    {children}
                </td>
            );
        },
        pre({ children }) {
            const formatted = extractPlainCodeText(children)
                .replace(/\n$/, "")
                .replaceAll("\t", "  ");
            return (
                <pre
                    style={{
                        margin: "18px 0",
                        padding: "14px 16px",
                        background: "#0f172a",
                        color: "#f1f5f9",
                        borderRadius: "8px",
                        overflowX: "auto",
                        fontSize: "13px",
                        lineHeight: 1.65,
                        fontFamily: WECHAT_CODE_FONT_FAMILY,
                        whiteSpace: "pre",
                    }}
                >
                    <code
                        style={{
                            fontFamily: "inherit",
                            fontSize: "inherit",
                            background: "transparent",
                            color: "inherit",
                            padding: 0,
                        }}
                    >
                        {formatted}
                    </code>
                </pre>
            );
        },
        code({ children }) {
            return (
                <code
                    style={{
                        padding: "2px 6px",
                        background: "#f1f5f9",
                        color: "#0f172a",
                        borderRadius: "4px",
                        fontSize: "13px",
                        fontFamily: WECHAT_CODE_FONT_FAMILY,
                    }}
                >
                    {children}
                </code>
            );
        },
        ul({ children }) {
            return (
                <ul
                    style={{
                        margin: "0 0 18px",
                        paddingLeft: "22px",
                        fontSize: "15px",
                        lineHeight: 1.85,
                        color: "#27272a",
                        listStyleType: "disc",
                    }}
                >
                    {children}
                </ul>
            );
        },
        ol({ children }) {
            return (
                <ol
                    style={{
                        margin: "0 0 18px",
                        paddingLeft: "22px",
                        fontSize: "15px",
                        lineHeight: 1.85,
                        color: "#27272a",
                        listStyleType: "decimal",
                    }}
                >
                    {children}
                </ol>
            );
        },
        li({ children }) {
            return (
                <li className="[&>div]:!mb-1" style={{ margin: "6px 0" }}>
                    {children}
                </li>
            );
        },
        hr() {
            return (
                <div
                    style={{
                        margin: "26px 0",
                        textAlign: "center",
                        color: "#cbd5e1",
                        fontSize: "12px",
                        letterSpacing: "8px",
                    }}
                >
                    • • •
                </div>
            );
        },
        img({ src, alt }) {
            const safe = safeRemoteUrl(src);
            if (!safe) {
                return alt ? (
                    <div
                        style={{
                            margin: "10px 0",
                            fontSize: "13px",
                            color: "#64748b",
                            textAlign: "center",
                        }}
                    >
                        [{alt}]
                    </div>
                ) : null;
            }
            return (
                <section style={{ margin: "22px 0", textAlign: "center" }}>
                    <img
                        src={safe}
                        alt={alt || ""}
                        loading="lazy"
                        decoding="async"
                        style={{
                            display: "block",
                            margin: "0 auto",
                            maxWidth: "100%",
                            height: "auto",
                            borderRadius: "10px",
                            border: "1px solid #e2e8f0",
                        }}
                    />
                    {alt?.trim() ? (
                        <div
                            style={{
                                margin: "8px 0 0",
                                fontSize: "12.5px",
                                color: "#64748b",
                                textAlign: "center",
                                lineHeight: 1.5,
                            }}
                        >
                            {alt.trim()}
                        </div>
                    ) : null}
                </section>
            );
        },
        a({ href, children }) {
            const safe = safeRemoteUrl(href);
            if (!safe) return <span>{children}</span>;
            if (isWechatMpHost(safe)) {
                return (
                    <a
                        href={safe}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: "#2563eb", textDecoration: "none" }}
                    >
                        {children}
                    </a>
                );
            }
            const idx = meta.referenceIndex.get(safe);
            return (
                <span
                    title={safe}
                    style={{
                        color: "#0f172a",
                        borderBottom: "1px dashed #64748b",
                    }}
                >
                    {children}
                    {idx ? (
                        <sup style={{ color: "#64748b", fontSize: "11px" }}>
                            [{idx}]
                        </sup>
                    ) : null}
                </span>
            );
        },
    };

    return (
        <div
            className={`mx-auto w-full max-w-[430px] space-y-3 ${className}`}
            data-testid="wechat-mp-preview"
        >
            {(overLengthLimit || overImageLimit) && (
                <div
                    role="status"
                    className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning-soft px-3.5 py-2.5 text-caption text-warning-fg"
                >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div className="space-y-0.5">
                        {overLengthLimit ? (
                            <div>
                                {t("blog.wechatPreview.lengthWarning", {
                                    count: meta.contentLength,
                                    limit: MAX_WECHAT_CONTENT_CHARS,
                                })}
                            </div>
                        ) : null}
                        {overImageLimit ? (
                            <div>
                                {t("blog.wechatPreview.imageLimitWarning", {
                                    count: meta.imageCount,
                                    limit: MAX_WECHAT_INLINE_IMAGES,
                                })}
                            </div>
                        ) : null}
                    </div>
                </div>
            )}

            <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-subtle">
                <div className="flex items-center justify-between border-b border-[#f1f5f9] bg-[#f8fafc] px-4 py-2 text-[11px] text-[#64748b]">
                    <span className="font-medium">
                        {t("blog.wechatPreview.phoneHeader")}
                    </span>
                    <span className="tabular-nums">
                        {t("blog.wechatPreview.stats", {
                            chars: meta.contentLength,
                            images: meta.imageCount,
                        })}
                    </span>
                </div>

                <div
                    style={{
                        padding: "20px 18px 28px",
                        fontFamily: WECHAT_FONT_FAMILY,
                        fontSize: "15px",
                        lineHeight: 1.85,
                        letterSpacing: "0.4px",
                        color: "#27272a",
                        background: "#ffffff",
                    }}
                >
                    {coverImage && !coverFailed ? (
                        <div
                            style={{
                                marginBottom: "18px",
                                overflow: "hidden",
                                borderRadius: "10px",
                                border: "1px solid #e2e8f0",
                            }}
                        >
                            <img
                                src={coverImage}
                                alt={title || ""}
                                onError={() => setFailedCoverUrl(coverImage)}
                                style={{
                                    display: "block",
                                    width: "100%",
                                    aspectRatio: "2.35 / 1",
                                    objectFit: "cover",
                                }}
                            />
                        </div>
                    ) : null}

                    {title ? (
                        <div
                            style={{
                                marginBottom: "10px",
                                fontSize: "22px",
                                lineHeight: 1.4,
                                fontWeight: 700,
                                color: "#0f172a",
                                wordBreak: "break-word",
                            }}
                        >
                            {title}
                        </div>
                    ) : null}

                    <div
                        style={{
                            marginBottom: "22px",
                            display: "flex",
                            alignItems: "center",
                            gap: "10px",
                            fontSize: "13px",
                            color: "#64748b",
                        }}
                    >
                        <span style={{ color: "#2563eb", fontWeight: 500 }}>
                            {author || t("blog.wechatPreview.defaultAccount")}
                        </span>
                        <span>{t("blog.wechatPreview.draftBadge")}</span>
                    </div>

                    <ReactMarkdown
                        remarkPlugins={[remarkGfm, remarkSafeInlineHtml]}
                        components={components}
                    >
                        {content || ""}
                    </ReactMarkdown>

                    {meta.references.length > 0 ? (
                        <section
                            style={{
                                marginTop: "28px",
                                paddingTop: "14px",
                                borderTop: "1px solid #e4e4e7",
                            }}
                        >
                            <div
                                style={{
                                    margin: "0 0 8px",
                                    fontSize: "13px",
                                    fontWeight: 600,
                                    color: "#71717a",
                                }}
                            >
                                {t("blog.wechatPreview.references")}
                            </div>
                            {meta.references.map((item, i) => {
                                const trimmedLabel = String(item.label || "").trim();
                                const showLabel =
                                    trimmedLabel &&
                                    trimmedLabel !== item.href &&
                                    !/^[¹²³⁴⁵⁶⁷⁸⁹⁰\d[\]()]+$/.test(trimmedLabel);
                                return (
                                    <div
                                        key={item.href}
                                        style={{
                                            margin: "4px 0",
                                            fontSize: "12px",
                                            lineHeight: 1.65,
                                            color: "#71717a",
                                            wordBreak: "break-all",
                                        }}
                                    >
                                        [{i + 1}] {showLabel ? `${trimmedLabel}: ${item.href}` : item.href}
                                    </div>
                                );
                            })}
                        </section>
                    ) : null}
                </div>
            </div>
        </div>
    );
};

export default WechatMpPreview;
