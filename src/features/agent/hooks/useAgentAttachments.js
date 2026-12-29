import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { agentConversationService } from "../services/agentConversationService";
import { MAX_ATTACHMENTS } from "../utils/pasteAttachments";

// Local edits survive a failed submission without serializing the pasted document into JSON.
const draftText = new WeakMap();
const MAX_ATTACHMENT_SIZE_BYTES = 20 * 1024 * 1024;

let nextClientId = 1;
const createClientId = () => `att-${Date.now()}-${nextClientId++}`;

const isCanceledError = (error) =>
    error?.code === "ERR_CANCELED" ||
    error?.name === "CanceledError" ||
    error?.name === "AbortError";

const revokePreviewUrl = (url) => {
    if (url && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(url);
    }
};

const toPayloadAttachment = (item) => {
    const payload = {
        id: item.id,
        url: item.url,
        name: item.name,
        contentType: item.contentType,
        size: item.size,
    };
    if (item.mediaAssetId != null) payload.mediaAssetId = item.mediaAssetId;
    if (item.paste) draftText.set(payload, item.paste);
    return payload;
};

/**
 * Shared by the full-screen and workspace agent entry points.
 * Attachment rules are Agent-specific, so this remains inside the Feature.
 */
const useAgentAttachments = ({ t, toast }) => {
    const [items, setItems] = useState([]);
    const itemsRef = useRef([]);
    const controllersRef = useRef(new Map());
    const mountedRef = useRef(true);

    useEffect(() => {
        mountedRef.current = true;
        const controllers = controllersRef.current;
        return () => {
            mountedRef.current = false;
            controllers.forEach((controller) => controller.abort());
            controllers.clear();
            itemsRef.current.forEach((item) => revokePreviewUrl(item.previewUrl));
        };
    }, []);

    const updateItems = useCallback((updater) => {
        // Two paste events may arrive before React renders the first placeholder.
        const next = typeof updater === "function" ? updater(itemsRef.current) : updater;
        itemsRef.current = next;
        setItems(next);
    }, []);

    const startUpload = useCallback(
        (clientId, file) => {
            const controller = new AbortController();
            controllersRef.current.set(clientId, controller);

            const onProgress = (percent) => {
                if (!mountedRef.current || controller.signal.aborted) return;
                const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
                updateItems((current) =>
                    current.map((item) =>
                        item.clientId === clientId && item.status === "uploading"
                            ? { ...item, progress: clamped }
                            : item,
                    ),
                );
            };

            void agentConversationService
                .uploadAttachment(file, onProgress, { signal: controller.signal })
                .then((uploaded) => {
                    controllersRef.current.delete(clientId);
                    if (!mountedRef.current || controller.signal.aborted) return;
                    updateItems((current) =>
                        current.map((item) => {
                            if (item.clientId !== clientId) return item;
                            revokePreviewUrl(item.previewUrl);
                            return {
                                ...uploaded,
                                ...(item.paste && { paste: item.paste }),
                                clientId,
                                status: "ready",
                                progress: 100,
                            };
                        }),
                    );
                })
                .catch((error) => {
                    controllersRef.current.delete(clientId);
                    if (!mountedRef.current || controller.signal.aborted || isCanceledError(error)) {
                        return;
                    }
                    const message =
                        error?.response?.data?.message ||
                        (error?.name === "HttpError" ? error.message : "") ||
                        t("blog.agentChat.attachmentUploadFailed");
                    updateItems((current) =>
                        current.map((item) =>
                            item.clientId === clientId
                                ? { ...item, status: "error", progress: 0, errorMessage: message }
                                : item,
                        ),
                    );
                    toast.error(message);
                });
        },
        [t, toast, updateItems],
    );

    const handleFilesSelected = useCallback(
        (files, paste = null) => {
            const remaining = Math.max(0, MAX_ATTACHMENTS - itemsRef.current.length);
            if (!remaining || (paste && files.length > remaining)) {
                toast.warning(t("blog.agentChat.attachmentLimit"));
                return;
            }

            const selected = files.slice(0, remaining);
            if (files.length > remaining) {
                toast.warning(t("blog.agentChat.attachmentLimit"));
            }

            const valid = selected.filter((file) => {
                if (file.size <= MAX_ATTACHMENT_SIZE_BYTES) return true;
                toast.warning(
                    t("blog.agentChat.attachmentTooLarge", {
                        name: file.name,
                    }),
                );
                return false;
            });
            if (!valid.length || (paste && valid.length !== files.length)) return false;

            const placeholders = valid.map((file) => {
                const clientId = createClientId();
                const contentType = file.type || "application/octet-stream";
                const previewUrl =
                    contentType.startsWith("image/") &&
                    typeof URL !== "undefined" &&
                    typeof URL.createObjectURL === "function"
                        ? URL.createObjectURL(file)
                        : null;
                return {
                    clientId,
                    status: "uploading",
                    name: file.name,
                    contentType,
                    size: file.size,
                    progress: 0,
                    previewUrl,
                    ...(paste && file === files[0] && { paste }),
                    file,
                };
            });

            updateItems((current) => [...current, ...placeholders]);
            placeholders.forEach((placeholder) => {
                startUpload(placeholder.clientId, placeholder.file);
            });
            return true;
        },
        [startUpload, t, toast, updateItems],
    );

    const attachText = useCallback((text, files = [], offset = 0) => {
        const base = t("blog.agentChat.pastedText");
        const names = new Set([...itemsRef.current, ...files].map(item => item.name));
        let name = base + ".txt";
        for (let i = 2; names.has(name); i++) name = base + " (" + i + ").txt";
        const file = new File([text], name, { type: "text/plain" });
        return handleFilesSelected([file, ...files], { text, offset });
    }, [handleFilesSelected, t]);

    const editText = useCallback((clientId, text) => {
        const target = itemsRef.current.find(item => item.clientId === clientId);
        if (!target?.paste || target.status === "uploading" || !text.trim()) return false;
        if (target.paste.text === text) return true;
        const file = new File([text], target.name, { type: "text/plain" });
        if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
            toast.warning(t("blog.agentChat.attachmentTooLarge", { name: file.name }));
            return false;
        }
        const replacement = {
            clientId: createClientId(), name: file.name, contentType: file.type, size: file.size,
            file, paste: { ...target.paste, text }, status: "uploading", progress: 0,
        };
        updateItems(items => items.map(item => item === target ? replacement : item));
        startUpload(replacement.clientId, file);
        return true;
    }, [startUpload, t, toast, updateItems]);

    const handleRemoveAttachment = useCallback(
        (identifier) => {
            const target = itemsRef.current.find(
                (item) => item.clientId === identifier || item.url === identifier,
            );
            if (!target) return;
            const controller = controllersRef.current.get(target.clientId);
            if (controller) {
                controller.abort();
                controllersRef.current.delete(target.clientId);
            }
            revokePreviewUrl(target.previewUrl);
            updateItems((current) =>
                current.filter((item) => item.clientId !== target.clientId),
            );
        },
        [updateItems],
    );

    const handleRetryAttachment = useCallback(
        (clientId) => {
            const target = itemsRef.current.find(
                (item) => item.clientId === clientId && item.status === "error" && item.file,
            );
            if (!target) return;
            const activeCount = itemsRef.current.filter(
                (item) => item.status !== "error",
            ).length;
            if (activeCount >= MAX_ATTACHMENTS) {
                toast.warning(t("blog.agentChat.attachmentLimit"));
                return;
            }
            updateItems((current) =>
                current.map((item) =>
                    item.clientId === clientId
                        ? { ...item, status: "uploading", progress: 0, errorMessage: null }
                        : item,
                ),
            );
            startUpload(clientId, target.file);
        },
        [startUpload, t, toast, updateItems],
    );

    const clearAttachments = useCallback(
        (submitted = null) => {
            if (!submitted) {
                controllersRef.current.forEach((controller) => controller.abort());
                controllersRef.current.clear();
                itemsRef.current.forEach((item) => revokePreviewUrl(item.previewUrl));
                updateItems([]);
                return;
            }
            const urls = new Set(submitted.map((file) => file.url));
            updateItems((current) =>
                current.filter((item) => {
                    if (item.status === "ready" && urls.has(item.url)) {
                        revokePreviewUrl(item.previewUrl);
                        return false;
                    }
                    return true;
                }),
            );
        },
        [updateItems],
    );

    // Already uploaded files can be retried without re-uploading or reviving blob URLs.
    const restoreAttachments = useCallback((files) => {
        const restored = files.map(file => ({ ...file, paste: draftText.get(file), clientId: createClientId(), status: "ready", progress: 100 }));
        updateItems(current => current.length ? current : restored);
    }, [updateItems]);

    const attachments = useMemo(
        () =>
            items
                .filter((item) => item.status === "ready")
                .map(toPayloadAttachment),
        [items],
    );

    const uploadingAttachments = useMemo(
        () => items.some((item) => item.status === "uploading"),
        [items],
    );

    return {
        attachments,
        attachmentItems: items,
        uploadingAttachments,
        handleFilesSelected,
        textActions: { attachText, editText },
        handleRemoveAttachment,
        handleRetryAttachment,
        clearAttachments,
        restoreAttachments,
    };
};

export default useAgentAttachments;
