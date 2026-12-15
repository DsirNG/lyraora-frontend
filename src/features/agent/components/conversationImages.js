import { imageToolResult, liveImageStepResult } from "./imageResult";
import { parseArtifactPayload } from "./artifactPayload";

export function safeImage(url) {
    return (
        typeof url === "string" &&
        (/^(https?:\/\/|\/(?!\/)|blob:)/i.test(url) ||
            (url.length <= 28000100 &&
                /^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/]+=*$/i.test(
                    url,
                )))
    );
}
export function sameImage(a, b) {
    return (
        !!a &&
        !!b &&
        (a.url === b.url ||
            (a.assetId != null && String(a.assetId) === String(b.assetId)) ||
            (a.attachmentId != null &&
                String(a.attachmentId) === String(b.attachmentId)))
    );
}

// Project both restored rows and streaming steps without mutating either source.
export function conversationImages(timeline, steps) {
    const images = [],
        byUrl = new Map(),
        byAsset = new Map(),
        byAttachment = new Map();
    function add(item, source) {
        if (!safeImage(item?.url) || item.status === "failed") return;
        const resolvedAssetId = item.assetId ?? item.mediaAssetId;
        const id = resolvedAssetId == null ? null : String(resolvedAssetId);
        const attId =
            item.attachmentId == null ? null : String(item.attachmentId);
        let image =
            byUrl.get(item.url) ||
            byUrl.get(item.publicUrl) ||
            (id && byAsset.get(id)) ||
            (attId && byAttachment.get(attId));
        if (!image) {
            image = {
                url: item.url,
                publicUrl: safeImage(item.publicUrl)
                    ? item.publicUrl
                    : undefined,
                title: item.title || item.name || item.path,
                assetId: resolvedAssetId,
                ...(item.attachmentId != null
                    ? { attachmentId: item.attachmentId }
                    : {}),
                source,
            };
            images.push(image);
        } else {
            if (image.assetId == null && resolvedAssetId != null)
                image.assetId = resolvedAssetId;
            if (image.attachmentId == null && item.attachmentId != null)
                image.attachmentId = item.attachmentId;
        }
        byUrl.set(item.url, image);
        if (safeImage(item.publicUrl)) byUrl.set(item.publicUrl, image);
        if (id) byAsset.set(id, image);
        if (attId) byAttachment.set(attId, image);
        return image;
    }
    let group, run;
    function project(row) {
        const kind = row.type || row.kind;
        if (
            row.role === "user" ||
            ["user", "answer", "answer_delta", "artifact", "quiz"].includes(
                kind,
            ) ||
            (row.runVersion != null && row.runVersion !== run)
        )
            group = null;
        if (row.runVersion != null) run = row.runVersion;
        for (const file of row.attachments || [])
            if (file.contentType?.startsWith("image/"))
                add({
                    ...file,
                    assetId: file.assetId ?? file.mediaAssetId,
                    attachmentId: file.attachmentId ?? file.id,
                });
        if (kind === "artifact") {
            const source = `gallery-file-${images.length}`;
            for (const file of parseArtifactPayload(row)?.files || [])
                if (
                    file.contentType?.startsWith("image/") ||
                    /\.(png|jpe?g|gif|webp|avif)$/i.test(file.path)
                )
                    add(file, source);
            return { ...row, gallerySource: source };
        }
        if (
            ["answer", "answer_delta"].includes(kind) &&
            typeof row.content === "string"
        )
            for (const [, title, url] of row.content
                .replace(
                    /```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|(`+)[\s\S]*?\1/g,
                    "",
                )
                .matchAll(/!\[([^\]\n]*)\]\(\s*([^\s)]+)(?:\s+[^)]*)?\)/g))
                add({ url, title });
        const result = imageToolResult(row) || liveImageStepResult(row);
        if (!result) return row;
        const items =
            Array.isArray(result.images) && result.images.length
                ? result.images
                : [result];
        if (
            !items.some(
                (item) => safeImage(item?.url) && item.status !== "failed",
            )
        )
            return row;
        const first = !group;
        if (first)
            group = {
                source: `gallery-${images.length}-${row.id ?? row.invocationId ?? "live"}`,
                images: [],
                failed: [],
            };
        items.forEach((item, index) => {
            if (item?.status === "failed") {
                group.failed.push(item.index ?? index);
                return;
            }
            const image = add(
                { ...item, title: item?.title || result.title },
                group.source,
            );
            if (image && !group.images.includes(image))
                group.images.push(image);
        });
        return { ...row, imageGroup: first ? group : null };
    }
    return {
        timeline: timeline.map(project),
        steps: steps.map(project),
        images,
    };
}
