import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { FileArchive, Download, Loader2 } from "lucide-react";
import { agentConversationService } from "../services/agentConversationService";
import { zipReader } from "../services/zipReader";
import NativeGallery from "./NativeGallery";
import ArtifactCard from "./ArtifactCard";

const DetailedModel = lazy(() => import("./DetailedModel"));

function save(blob, name) {
    const a = document.createElement("a");
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = name.split("/").pop();
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function size(n) {
    return n >= 1048576
        ? `${(n / 1048576).toFixed(2)} MB`
        : `${Math.ceil(n / 1024)} KB`;
}
export default function ZipArtifact({ file, inPanel = false, onOriginalReady }) {
    const { t } = useTranslation();
    const root = useRef(null);
    const [visible, setVisible] = useState(inPanel);
    const [archive, setArchive] = useState(null);
    const [failed, setFailed] = useState(false);
    const [attempt, retry] = useState(0);
    const [text, setText] = useState(null);
    const [error, setError] = useState(false);
    const id = Number(file.attachmentId);
    const name = file.path;
    useEffect(() => {
        if (typeof IntersectionObserver === "undefined") {
            setVisible(true);
            return;
        }
        const observer = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting) {
                setVisible(true);
                observer.disconnect();
            }
        });
        observer.observe(root.current);
        return () => observer.disconnect();
    }, []);
    useEffect(() => {
        if (!visible) return;
        const controller = new AbortController();
        let reader;
        async function load() {
            const bytes = await agentConversationService.readAttachment(id, {
                signal: controller.signal,
                timeout: 120000,
                _skipRetry: true,
            });
            controller.signal.throwIfAborted();
            const original = new Blob([bytes], { type: "application/zip" });
            reader = zipReader();
            const files = await reader.index(bytes);
            controller.signal.throwIfAborted();
            const items = files
                .filter((item) => item.type.startsWith("image/"))
                .map((item, i) => ({
                    position: i + 1,
                    caption: item.path,
                    readBlob: (signal) => reader.read(item.path, signal),
                }));
            setArchive({ files, reader, original, items });
        }
        load().catch(() => {
            reader?.close();
            if (!controller.signal.aborted) setFailed(true);
        });
        return () => {
            controller.abort();
            reader?.close();
        };
    }, [visible, id, attempt]);
    async function entry(item, preview) {
        setError(false);
        try {
            const blob = await archive.reader.read(item.path);
            if (preview)
                setText({ path: item.path, content: await blob.text() });
            else save(blob, item.path);
        } catch {
            setError(true);
        }
    }
    useEffect(() => {
        if (!archive?.original || !onOriginalReady) return undefined;
        const url = URL.createObjectURL(archive.original);
        onOriginalReady(url);
        return () => {
            onOriginalReady(null);
            URL.revokeObjectURL(url);
        };
    }, [archive, onOriginalReady]);
    const originalButton = archive && (
        <button
            type="button"
            onClick={() => save(archive.original, name)}
            className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-xs hover:bg-ink/10"
        >
            <FileArchive size={16} />
            {t("gallery.originalZip")}
        </button>
    );
    return (
        <div ref={root} className="my-2 min-w-0 max-w-full">
            {failed ? (
                <>
                    {!inPanel ? (
                        <ArtifactCard
                            payload={{
                                kind: "document",
                                name,
                                entry: name,
                                files: [file],
                            }}
                        />
                    ) : null}
                    <p role="status" className="text-sm text-ink-muted">
                        {t("gallery.zipError")}{" "}
                        <button
                            type="button"
                            className="underline"
                            onClick={() => {
                                setFailed(false);
                                retry((n) => n + 1);
                            }}
                        >
                            {t("gallery.retry")}
                        </button>
                    </p>
                </>
            ) : !archive ? (
                <div
                    role="status"
                    className="flex items-center gap-2 py-3 text-sm"
                >
                    <Loader2 className="animate-spin" size={16} />
                    <span className="truncate">{name}</span>
                    {t("gallery.zipLoading")}
                </div>
            ) : (
                <>
                    {archive.files.some(file => file.path === "model.glb") &&
                        (archive.files.some(file => file.path === "preview.jpg") || /[.]lyraform[.]zip$/i.test(name)) &&
                        <Suspense fallback={null}><DetailedModel key={id} archive={archive} save={save} /></Suspense>}
                    {archive.items.length ? (
                        <NativeGallery
                            gallery={{
                                id: `zip-${id}`,
                                conversationId: "attachment",
                                layout: "stack",
                                title: name,
                                subtitle: `${archive.items.length} ${t("gallery.zipImages")} · ${size(archive.original.size)}`,
                                items: archive.items,
                            }}
                            originalButton={originalButton}
                        />
                    ) : (
                        <div className="flex items-center gap-2">
                            <span className="truncate">{name}</span>
                            {originalButton}
                        </div>
                    )}
                    <details
                        className="max-w-lg text-sm"
                        open={!archive.items.length || undefined}
                    >
                        <summary className="cursor-pointer py-1 text-ink-muted">
                            {t("gallery.zipFiles")} ({archive.files.length})
                        </summary>
                        <div className="max-h-64 overflow-auto">
                            {archive.files.map((item) => (
                                <div
                                    key={item.path}
                                    className="flex items-center gap-2 border-b border-border py-1"
                                >
                                    {item.type === "text/plain" ? (
                                        <button
                                            type="button"
                                            className="min-w-0 flex-1 truncate text-left underline"
                                            onClick={() => entry(item, true)}
                                        >
                                            {item.path}
                                        </button>
                                    ) : (
                                        <span
                                            title={item.path}
                                            className="min-w-0 flex-1 truncate"
                                        >
                                            {item.path}
                                        </span>
                                    )}
                                    <small>{size(item.size)}</small>
                                    <button
                                        type="button"
                                        className="p-2"
                                        aria-label={`${t("gallery.download")} ${item.path}`}
                                        onClick={() => entry(item, false)}
                                    >
                                        <Download size={15} />
                                    </button>
                                </div>
                            ))}
                        </div>
                        {error && <p role="alert">{t("gallery.failed")}</p>}
                        {text && (
                            <>
                                <strong>{text.path}</strong>
                                <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all">
                                    {text.content}
                                </pre>
                            </>
                        )}
                    </details>
                </>
            )}
        </div>
    );
}
