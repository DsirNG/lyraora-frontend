import { get } from "@api";

export async function galleryOriginal(gallery, position, signal) {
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
    return blob;
}
