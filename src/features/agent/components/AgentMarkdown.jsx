import React, {
    memo,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
} from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import CodeBlock from "@shared/ui/data-display/CodeBlock";
import Modal from "@shared/ui/overlays/Modal";
import { useAgentImagePreview } from "./AgentImagePreview";
import AgentCodePreview from "./AgentCodePreview";

/** 对话正文无需额外公式边框；展开模型常用的 \boxed{...}，避免流式渲染时出现残缺框线。 */
const unwrapBoxedExpressions = (text) => {
    let result = "";
    let cursor = 0;

    while (cursor < text.length) {
        const start = text.indexOf("\\boxed{", cursor);
        if (start < 0) return result + text.slice(cursor);

        result += text.slice(cursor, start);
        const contentStart = start + "\\boxed{".length;
        let depth = 1;
        let end = contentStart;
        for (; end < text.length && depth > 0; end += 1) {
            if (text[end] === "{") depth += 1;
            else if (text[end] === "}") depth -= 1;
        }
        if (depth > 0) return result + text.slice(start);

        result += text.slice(contentStart, end - 1);
        cursor = end;
    }

    return result;
};

/**
 * 兼容已落库的简写数学文本。模型应输出 TeX；这里只补齐无歧义的纯数字分数和根式分数，
 * 让旧消息与偶发的不规范输出仍能按数学公式展示，而不会把日期、路径或普通斜杠误当公式。
 */
const normalizeSimpleMath = (text) =>
    text
        .replace(
            /(?<![\w$\\])√(\d+)\s*\/\s*(\d+)(?![\w$])/g,
            (_, radicand, denominator) =>
                `$\\frac{\\sqrt{${radicand}}}{${denominator}}$`,
        )
        .replace(
            /(?<![\w$\\])(\d+)\s*\/\s*(\d+)(?![\w$])/g,
            (_, numerator, denominator) =>
                `$\\frac{${numerator}}{${denominator}}$`,
        )
        .replace(
            /(?<![\w$\\])√(\d+)(?![\w$])/g,
            (_, radicand) => `$\\sqrt{${radicand}}$`,
        );

/** 模型常把 Markdown 反引号写成 \` 转义，并用普通括号包裹 TeX；统一为 remark-math 可识别的定界符。 */
const normalizeAnswer = (text) => {
    if (typeof text !== "string") return text;

    // Keep code and URL-bearing Markdown outside the legacy math heuristics.
    const protectedParts = [];
    const protectedText = text.replace(/\\`/g, "`").replace(
        /```[\s\S]*?(?:```|$)|`[^`\n]*`|!?\[[^\]\n]*\]\([^\n]*?\)|https?:\/\/[^\s<>]+/g,
        (part) => {
            const index = protectedParts.push(part) - 1;
            return `\uE000PROTECTED${index}\uE001`;
        },
    );
    return normalizeSimpleMath(unwrapBoxedExpressions(protectedText))
        // A closing ** after punctuation needs a boundary before Chinese prose.
        .replace(/^([ \t]{0,3}(?:(?:[-+*]|\d+[.)])[ \t]+)?\*\*[^*\r\n]{1,80}：\*\*)(?=\p{Script=Han})/gmu, "$1 ")
        .replace(/\\`/g, "`")
        .replace(
            /\\\[([\s\S]*?)\\\]/g,
            (_, formula) => `\n$$\n${formula}\n$$\n`,
        )
        .replace(/\\\(([\s\S]*?)\\\)/g, (_, formula) => `$${formula}$`)
        .replace(
            /(?<!\\left)\(([^()\n]*\\[a-zA-Z]+[^()\n]*)\)/g,
            (_, formula) => `$${formula}$`,
        )
        .replace(
            /\[([^\n]*\\[a-zA-Z]+[^\n]*)\]/g,
            (_, formula) => `$$${formula}$$`,
        )
        .replace(/\uE000PROTECTED(\d+)\uE001/g, (_, index) => protectedParts[Number(index)]);
};

/** 标题统一渲染为 div + 排版 token（display/heading/title → 800，body → 400/600/700），不使用 h1-h6 标签。 */
const HEADING_CLASSES = {
    h1: "mb-3 mt-4 text-display font-black text-ink",
    h2: "mb-2 mt-4 text-heading font-black text-ink",
    h3: "mb-2 mt-3 text-title font-bold text-ink",
    h4: "mb-1 mt-2 text-body font-bold text-ink",
    h5: "mb-1 mt-2 text-body font-semibold text-ink",
    h6: "mb-1 mt-2 text-body font-semibold text-ink",
};

const createMarkdownComponents = (codeAppearance) => ({
    h1({ children, ...props }) {
        return (
            <div className={HEADING_CLASSES.h1} {...props}>
                {children}
            </div>
        );
    },
    h2({ children, ...props }) {
        return (
            <div className={HEADING_CLASSES.h2} {...props}>
                {children}
            </div>
        );
    },
    h3({ children, ...props }) {
        return (
            <div className={HEADING_CLASSES.h3} {...props}>
                {children}
            </div>
        );
    },
    h4({ children, ...props }) {
        return (
            <div className={HEADING_CLASSES.h4} {...props}>
                {children}
            </div>
        );
    },
    h5({ children, ...props }) {
        return (
            <div className={HEADING_CLASSES.h5} {...props}>
                {children}
            </div>
        );
    },
    h6({ children, ...props }) {
        return (
            <div className={HEADING_CLASSES.h6} {...props}>
                {children}
            </div>
        );
    },
    p({ children, ...props }) {
        return (
            <div className="my-2 leading-6 text-ink-secondary" {...props}>
                {children}
            </div>
        );
    },
    code({ className, children, ...props }) {
        const match = /language-([\w-]+)/.exec(className || "");
        if (match) {
            const lang = match[1].toLowerCase();
            return (
                <CodeBlock
                    code={String(children).replace(/\n$/, "")}
                    language={match[1]}
                    defaultMode={lang === "abc" ? "preview" : "code"}
                    appearance={codeAppearance}
                    previewComponent={AgentCodePreview}
                />
            );
        }
        return (
            <code
                className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[0.85em] text-ink"
                {...props}
            >
                {children}
            </code>
        );
    },
    a({ href, children, ...props }) {
        const external = /^(https?:)?\/\//i.test(href || "");
        return (
            <a
                href={href}
                className="font-semibold text-ink underline decoration-border-strong underline-offset-2 hover:decoration-ink"
                {...(external
                    ? { target: "_blank", rel: "noopener noreferrer" }
                    : {})}
                {...props}
            >
                {children}
            </a>
        );
    },
    table({ children, ...props }) {
        return (
            <div className="my-3 overflow-x-auto rounded-xl border border-border bg-surface/40">
                <table
                    className="m-0 w-full border-collapse text-left text-body"
                    {...props}
                >
                    {children}
                </table>
            </div>
        );
    },
    thead({ children, ...props }) {
        return (
            <thead className="border-b border-border bg-surface/80" {...props}>
                {children}
            </thead>
        );
    },
    tbody({ children, ...props }) {
        return (
            <tbody className="divide-y divide-border-subtle" {...props}>
                {children}
            </tbody>
        );
    },
    tr({ children, ...props }) {
        return (
            <tr
                className="border-0 transition-colors hover:bg-surface-hover/50"
                {...props}
            >
                {children}
            </tr>
        );
    },
    th({ children, ...props }) {
        return (
            <th
                className="px-3.5 py-2.5 text-caption font-semibold text-ink"
                {...props}
            >
                {children}
            </th>
        );
    },
    td({ children, ...props }) {
        return (
            <td
                className="px-3.5 py-2.5 align-top text-body text-ink-secondary"
                {...props}
            >
                {children}
            </td>
        );
    },
    blockquote({ children, ...props }) {
        return (
            <blockquote
                className="border-l-4 border-border-strong pl-3 text-ink-muted"
                {...props}
            >
                {children}
            </blockquote>
        );
    },
    img({ src, alt, onImageClick, ...props }) {
        return (
            <img
                src={src}
                alt={alt}
                className="my-3 max-h-80 w-auto rounded-xl object-contain shadow-sm cursor-zoom-in transition-transform hover:opacity-90"
                onClick={() => onImageClick?.(src)}
                {...props}
            />
        );
    },
});

/**
 * Markdown 正文渲染。
 *
 * <p>流式回答期间，`content` 每个动画帧都会变长。整段 `ReactMarkdown`
 * （remark-gfm + remark-math + rehype-katex）重复解析是最贵的一次计算，
 * 而它的成本随正文长度线性增长，于是流式过程会退化成 O(n²)。</p>
 *
 * <p>这里用 `isStreaming` 区分两种节奏：流式期间把待解析文本按
 * {@link STREAMING_PARSE_INTERVAL_MS} 节流，正文越长解析越省；
 * 使用固定计时器，持续来字不会重置解析时间。
 * 内容未变时 `useMemo` 仍会直接复用上一份结果。</p>
 */
const STREAMING_PARSE_INTERVAL_MS = 48;

const AgentMarkdown = memo(
    ({ content, codeAppearance = "conversation", isStreaming = false }) => {
        const [previewSrc, setPreviewSrc] = useState(null);
        const imagePreview = useAgentImagePreview();
        const markdownRef = useRef(null);
        const [streamingCursorPosition, setStreamingCursorPosition] =
            useState(null);
        const rawContent = content || "";
        const latestContentRef = useRef(rawContent);

        // A fixed cadence, rather than a debounce that starves under continuous tokens.
        const [parseContent, setParseContent] = useState(rawContent);
        useEffect(() => {
            latestContentRef.current = rawContent;
            if (!isStreaming) setParseContent(rawContent);
        }, [rawContent, isStreaming]);
        useEffect(() => {
            if (!isStreaming) return undefined;
            const timer = setInterval(
                () => setParseContent(latestContentRef.current),
                STREAMING_PARSE_INTERVAL_MS,
            );
            return () => clearInterval(timer);
        }, [isStreaming]);

        const components = React.useMemo(() => {
            const base = createMarkdownComponents(codeAppearance);
            return {
                ...base,
                img: (props) =>
                    base.img({ ...props, onImageClick: imagePreview ? (url) => imagePreview.openImage({ url, title: props.alt || "" }) : setPreviewSrc }),
            };
        }, [codeAppearance, imagePreview]);

        const rendered = React.useMemo(
            () => normalizeAnswer(parseContent || ""),
            [parseContent],
        );

        useLayoutEffect(() => {
            if (!isStreaming) {
                setStreamingCursorPosition(null);
                return;
            }

            const markdownRoot = markdownRef.current;
            if (!markdownRoot) return;

            const walker = document.createTreeWalker(
                markdownRoot,
                NodeFilter.SHOW_TEXT,
            );
            let lastTextNode = null;
            let lastTextOffset = 0;

            while (walker.nextNode()) {
                const textNode = walker.currentNode;
                const text = textNode.textContent || "";
                for (let offset = text.length; offset > 0; offset -= 1) {
                    if (/\S/u.test(text[offset - 1])) {
                        lastTextNode = textNode;
                        lastTextOffset = offset;
                        break;
                    }
                }
            }

            if (!lastTextNode || typeof document.createRange !== "function") {
                setStreamingCursorPosition(null);
                return;
            }

            const range = document.createRange();
            range.setStart(lastTextNode, lastTextOffset);
            range.collapse(true);
            let caretRect = range.getBoundingClientRect?.();
            let cursorLeft = caretRect?.left;

            // Some browsers return an empty rectangle for a collapsed range.
            // Measure the final character in that case and place the caret just
            // after it, which still keeps it at the rendered text tail.
            if ((!caretRect || caretRect.height === 0) && lastTextOffset > 0) {
                range.setStart(lastTextNode, lastTextOffset - 1);
                range.setEnd(lastTextNode, lastTextOffset);
                caretRect = range.getBoundingClientRect?.();
                cursorLeft = caretRect?.right;
            }

            const rootRect = markdownRoot.getBoundingClientRect();

            if (!caretRect) {
                setStreamingCursorPosition(null);
                return;
            }

            const cursorHeight = 16;
            setStreamingCursorPosition({
                left: cursorLeft - rootRect.left,
                top:
                    caretRect.top -
                    rootRect.top +
                    Math.max(0, (caretRect.height - cursorHeight) / 2),
            });
        }, [isStreaming, rendered]);

        return (
            <>
                <div
                    ref={markdownRef}
                    className="prose prose-sm relative min-w-0 max-w-none break-words prose-li:my-1.5 prose-li:leading-7 prose-li:text-ink-secondary prose-strong:text-ink prose-pre:my-3 prose-pre:bg-transparent prose-pre:p-0 prose-table:my-0 prose-table:text-sm [&_.katex-display]:my-4 [&_.katex-display]:overflow-x-auto [&_.katex-display]:py-1"
                >
                    <ReactMarkdown
                        remarkPlugins={[remarkGfm, remarkMath]}
                        rehypePlugins={[rehypeKatex]}
                        components={components}
                    >
                        {rendered}
                    </ReactMarkdown>
                    {isStreaming ? (
                        <span
                            data-streaming-cursor
                            className="pointer-events-none absolute z-10 h-4 w-[3px] animate-pulse rounded-sm bg-current"
                            style={
                                streamingCursorPosition || { left: 0, top: 0 }
                            }
                            aria-hidden="true"
                        />
                    ) : null}
                </div>
                <Modal
                    isOpen={!!previewSrc}
                    onClose={() => setPreviewSrc(null)}
                    width="max-w-4xl"
                    className="!bg-transparent !shadow-none"
                    hideCloseButton
                >
                    <div
                        className="flex items-center justify-center"
                        onClick={() => setPreviewSrc(null)}
                    >
                        <img
                            src={previewSrc}
                            alt="Preview"
                            className="max-h-[85vh] max-w-full rounded-lg object-contain"
                        />
                    </div>
                </Modal>
            </>
        );
    },
);

AgentMarkdown.displayName = "AgentMarkdown";

export default AgentMarkdown;
