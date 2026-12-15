import { get } from "@api";
import {
    galleryPageCacheKey,
    readCachedBinary,
    writeCachedBinary,
} from "./agentMediaCache";

export async function galleryOriginal(gallery, position, signal) {
    const keyInfo = galleryPageCacheKey(
        gallery?.conversationId,
        gallery?.id,
        position,
    );
    if (keyInfo) {
        const cached = await readCachedBinary(keyInfo);
        signal?.throwIfAborted?.();
        if (cached?.bytes && cached.mimeType?.startsWith("image/")) {
            return new Blob([cached.bytes], { type: cached.mimeType });
        }
    }
    const blob = await get(
        `/api/agent/conversations/${gallery.conversationId}/galleries/${gallery.id}/${position}`,
        undefined,
        {
            responseType: "blob",
            timeout: 75000,
            signal,
            _silent: true,
            _skipRetry: true,
            dedupe: false,
        },
    );
    if (
        !(blob instanceof Blob) ||
        !blob.size ||
        !blob.type.startsWith("image/")
    )
        throw new Error("Missing gallery image");
    if (keyInfo) {
        void blob
            .arrayBuffer()
            .then((buf) => writeCachedBinary(keyInfo, buf, blob.type))
            .catch(() => {});
    }
    return blob;
}
