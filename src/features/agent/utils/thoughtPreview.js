const stripInlineMarkdown = (line) =>
    String(line || "")
        .replace(/^#{1,6}\s+/, "")
        .replace(/^>\s+/, "")
        .replace(/^[-*+]\s+/, "")
        .replace(/^\d+\.\s+/, "")
        .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/(\*\*|__)(.*?)\1/g, "$2")
        .replace(/(\*|_)(.*?)\1/g, "$2")
        .replace(/`([^`]+)`/g, "$1")
        .replace(/\s+/g, " ")
        .trim();

/** 从推理正文中提取单行可读摘要，移除常见 Markdown 标记以便在折叠标题栏展示。 */
export const extractThoughtPreview = (content) => {
    if (typeof content !== "string") return "";
    const lines = content.split(/\r?\n/);
    for (const rawLine of lines) {
        const cleaned = stripInlineMarkdown(rawLine);
        if (!cleaned) continue;
        return cleaned.length > 72 ? `${cleaned.slice(0, 72)}…` : cleaned;
    }
    return "";
};
