import { mediaDownloadUrl } from "@shared/utils/mediaDownloadUrl";
import ArchiveButton from "./ArchiveButton";
import { useEffect, createContext, useCallback, useContext, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Action, Stage, Thumbs } from "./GalleryControls";
import { sameImage } from "./conversationImages";
import {
    Download,
    X,
    LayoutGrid,
    Images,
    Locate,
    Maximize2,
} from "lucide-react";
import Button from "@shared/ui/primitives/Button";
import styles from "./AgentPresentationPanel.module.css";

const IMAGE_EXT_BY_MIME = {
    png: "png",
    jpeg: "jpg",
    jpg: "jpg",
    webp: "webp",
    gif: "gif",
    "svg+xml": "svg",
    bmp: "bmp",
    avif: "avif",
};

const inferImageFilename = (image) => {
    const rawTitle = String(image?.title || "")
        .trim()
        .replace(/[\\/:*?"<>|]+/g, "_");
    if (/\.(png|jpe?g|webp|gif|svg|bmp|avif)$/i.test(rawTitle)) {
        return rawTitle;
    }
    const url = String(image?.url || "").trim();
    const dataMatch = url.match(/^data:image\/([a-z0-9+.-]+);/i);
    let ext = dataMatch ? IMAGE_EXT_BY_MIME[dataMatch[1].toLowerCase()] : "";
    if (!ext && url) {
        const pathPart = url.split(/[?#]/)[0];
        const pathMatch = pathPart.match(/\.([a-z0-9]+)$/i);
        if (pathMatch && IMAGE_EXT_BY_MIME[pathMatch[1].toLowerCase()]) {
            ext = IMAGE_EXT_BY_MIME[pathMatch[1].toLowerCase()];
        }
    }
    return `${rawTitle || "image"}.${ext || "png"}`;
};

const ImagePreviewContext = createContext(null);
export const useAgentImagePreview = () => useContext(ImagePreviewContext);

export function AgentImagePreviewProvider({ children }) {
    const [image, setImage] = useState(null);
    const [file, setFile] = useState(null);
    const [artifact, setArtifact] = useState(null);
    const [post, setPost] = useState(null);
    const openImage = useCallback((value) => {
        setFile(null);
        setArtifact(null);
        setPost(null);
        setImage(value);
    }, []);
    const releaseGallery = useCallback((key) => {
        setImage(current => current?.galleryKey === key ? null : current);
    }, []);
    const openFile = useCallback((value) => {
        setImage(null);
        setArtifact(null);
        setPost(null);
        setFile(value);
    }, []);
    const openArtifact = useCallback((value) => {
        setImage(null);
        setFile(null);
        setPost(null);
        setArtifact(value);
    }, []);
    const openPost = useCallback((value) => {
        setImage(null);
        setFile(null);
        setArtifact(null);
        setPost(value);
    }, []);
    return (
        <ImagePreviewContext.Provider
            value={{
                image,
                file,
                artifact,
                post,
                openImage,
                releaseGallery,
                openFile,
                openArtifact,
                openPost,
            }}
        >
            {children}
        </ImagePreviewContext.Provider>
    );
}

export function GalleryEntry({ images }) {
    const { t } = useTranslation();
    const { openImage } = useAgentImagePreview();
    return (
        <div className="flex shrink-0 justify-end px-4">
            <Action
                label={t("gallery.all")}
                className="text-xs text-ink-muted"
                onClick={() => openImage({ ...images[0], overview: true })}
            >
                <Images size={16} />
                {images.length}
            </Action>
        </div>
    );
}
export function AgentImagePreviewPanel({ images = [], chatRef }) {
    const { t } = useTranslation();
    const { image: active, openImage } = useAgentImagePreview();
    const panel = useRef(null);
    const [checked, setChecked] = useState(null);
    const wheelLock = useRef(0);
    const [immersive, setImmersive] = useState(false);
    const [nativeFull, setNativeFull] = useState(false);
    useEffect(()=>{
        const sync=()=>setNativeFull(!!panel.current && document.fullscreenElement===panel.current);
        document.addEventListener('fullscreenchange',sync);
        return ()=>document.removeEventListener('fullscreenchange',sync);
    },[]);
    useEffect(()=>{if (!active || active.galleryKey) setImmersive(false);},[active]);
    async function toggleFull(){
        if(document.fullscreenElement===panel.current && panel.current)return document.exitFullscreen();
        if(immersive)return setImmersive(false);
        try{if(panel.current?.requestFullscreen){await panel.current.requestFullscreen();return;}}catch{/* browser fallback */}
        setImmersive(true);
    }
    const mountGallery = active?.mount;
    if (!active) return null;
    if (active.galleryKey) return (
        <aside key={active.galleryKey} ref={mountGallery} aria-label={active.title}
            className={styles.panel + " bg-canvas text-ink"} />
    );
    const found = images.findIndex((item) => sameImage(item, active));
    const list = found < 0 ? [...images, active] : images;
    const index = found < 0 ? images.length : found;
    const image = list[index];
    const grid = active.overview && list.length > 1;
    function select(item) {
        openImage(item);
        panel.current?.focus({ preventScroll: true });
    }
    function locate() {
        const el =
            (image.source && document.getElementById(image.source)) ||
            Array.from(chatRef?.current?.querySelectorAll("img") || []).find(
                (node) => node.getAttribute("src") === image.url,
            );
        if (!el) return;
        if (window.innerWidth < 1024) openImage(null);
        el.scrollIntoView?.({ block: "center", behavior: "smooth" });
        el.animate?.([{ opacity: 0.45 }, { opacity: 1 }], { duration: 800 });
    }

    const downloadUrl = mediaDownloadUrl(image.publicUrl || (typeof image.url === "string" ? image.url.trim() : ""));
    const isRemoteUrl = /^https?:\/\//i.test(downloadUrl);
    const filename = inferImageFilename(image);
    return (
        <aside
            ref={panel}
            style={immersive?{position:"fixed",inset:0,width:"100%",height:"100%",zIndex:100}:undefined}
            tabIndex={-1}
            aria-label={t("blog.preview")}
            className={styles.panel + " bg-canvas text-ink"}
            onKeyDown={(event) => {
                if (event.key === "Escape" && (immersive || document.fullscreenElement)) {
                    event.stopPropagation(); void toggleFull();
                    return;
                }
                if (!grid && ["ArrowLeft", "ArrowRight"].includes(event.key)) {
                    event.preventDefault();
                    const next =
                        list[index + (event.key === "ArrowLeft" ? -1 : 1)];
                    if (next) select(next);
                }
                if (event.key === "Escape") {
                    event.stopPropagation();
                    openImage(null);
                }
            }}
        >
            <header className="flex min-w-0 shrink-0 items-center gap-2 border-b border-border px-4 py-3">
                <div className="min-w-0 flex-1 truncate text-title">
                    {list.length > 1
                        ? `${index + 1} / ${list.length}`
                        : image.title || t("blog.preview")}
                </div>
                {list.length > 1 && (
                    <Action
                        label={grid ? t("gallery.fold") : t("gallery.grid")}
                        onClick={() => {
                            setChecked(null);
                            openImage({ ...image, overview: !grid });
                        }}
                    >
                        <LayoutGrid size={17} />
                    </Action>
                )}
                {chatRef && !grid && (
                    <Action label={t("gallery.locate")} onClick={locate}>
                        <Locate size={17} />
                    </Action>
                )}
                <Action label={t(immersive||nativeFull?"gallery.exitFull":"gallery.full")} onClick={toggleFull}>
                    <Maximize2 size={17} />
                </Action>
                {downloadUrl && !grid ? (
                    <a
                        href={downloadUrl}
                        download={filename}
                        target={isRemoteUrl ? "_blank" : undefined}
                        rel={isRemoteUrl ? "noopener noreferrer" : undefined}
                        aria-label={t("blog.agentChat.artifactDownloadFile", {
                            name: filename,
                        })}
                        title={t("blog.agentChat.artifactDownload")}
                        className="inline-flex shrink-0 items-center justify-center rounded-control p-2 text-ink-muted transition hover:bg-surface-hover hover:text-ink"
                    >
                        <Download size={18} />
                    </a>
                ) : null}
                <Button
                    size="sm"
                    variant="ghost"
                    aria-label={t("presentation.close")}
                    onClick={() => openImage(null)}
                    autoFocus
                >
                    <X size={18} />
                </Button>
            </header>
            {grid && (
                <div className="flex shrink-0 items-center justify-between border-b border-border px-3 text-xs">
                    <button
                        type="button"
                        className="p-2"
                        onClick={() => setChecked(checked ? null : new Set())}
                    >
                        {checked
                            ? `${t("gallery.cancel")} (${checked.size})`
                            : t("gallery.choose")}
                    </button>
                    <ArchiveButton
                        images={
                            checked
                                ? list.filter((item) => checked.has(item.url))
                                : list
                        }
                    />
                </div>
            )}
            {grid ? (
                <Thumbs
                    images={list}
                    current={image}
                    checked={checked}
                    select={
                        checked
                            ? (item) => {
                                  const next = new Set(checked);
                                  if (next.has(item.url)) next.delete(item.url);
                                  else next.add(item.url);
                                  setChecked(next);
                              }
                            : select
                    }
                />
            ) : (
                <>
                    <Stage
                        key={image.url}
                        images={list}
                        index={index}
                        large
                        dismiss={() => openImage(null)}
                        allowWheel={(now) => {
                            const ready = now - wheelLock.current > 300;
                            wheelLock.current = now;
                            return ready;
                        }}
                        zoomable={!!chatRef || images.length > 0}
                        select={select}
                    />
                    {list.length > 1 && (
                        <Thumbs
                            strip
                            images={list}
                            current={image}
                            select={select}
                        />
                    )}
                </>
            )}
        </aside>
    );
}
