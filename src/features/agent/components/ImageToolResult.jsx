import React, { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight, LayoutGrid, Maximize2, X } from "lucide-react";
import Modal from "@shared/ui/overlays/Modal";
import AgentMarkdown from "./AgentMarkdown";
import { useAgentImagePreview } from "./AgentImagePreview";

/**
 * 图片工具结果的展示：把地址渲染成图片本身。
 *
 * <p>单独成文件是为了让分享页这类公共页面能只依赖这一小块——
 * 它此前从 AgentChat 整页导入，会把整个对话页的依赖拖进公开链接的 chunk。</p>
 */
const SingleImageToolResult = ({ url, title = "", storageStatus }) => {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const imagePreview = useAgentImagePreview();
    // Inline previews are accepted only as bounded raster image data, never arbitrary data URLs.
    const inline = typeof url === "string" && url.length <= 28_000_100 && /^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/]+=*$/i.test(url);
    return <div>
        {inline ? <>
            <button type="button" onClick={() => imagePreview ? imagePreview.openImage({ url, title }) : setOpen(true)} className="block max-w-full cursor-zoom-in rounded-xl">
                <img src={url} alt={title} className="my-3 max-h-80 max-w-full rounded-xl object-contain" />
            </button>
            <Modal isOpen={open} onClose={() => setOpen(false)} title={title}>
                <img src={url} alt={title} className="max-h-full max-w-full object-contain" />
            </Modal>
        </> : <AgentMarkdown content={`![${title.replaceAll("[", "").replaceAll("]", "")}](${url})`} />}
        {storageStatus ? <div role="status" className="text-caption text-ink-muted">{t(storageStatus === "failed" ? "blog.agentChat.imageSaveFailed" : "blog.agentChat.imageSaving")}</div> : null}
    </div>;
};

const control = "absolute z-10 flex h-9 min-w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm transition hover:bg-black/75 disabled:opacity-30";

const ImageStack = ({ images, title }) => {
    const { t } = useTranslation();
    const [page, setPage] = useState(0);
    const [grid, setGrid] = useState(false);
    const [failed, setFailed] = useState(new Set());
    const [expanded, setExpanded] = useState(false);
    const dialog = useRef(null);
    const touch = useRef(null);
    const index = Math.min(page, images.length - 1);
    const current = images[index];
    const src = (image) => image?.status !== "failed" && !failed.has(image?.url) &&
        /^(https?:\/\/|\/|data:image\/(png|jpeg|webp|gif);base64,)/i.test(image?.url) ? image.url : null;
    const error = (url) => setFailed(prev => new Set(prev).add(url));
    const move = delta => setPage(Math.max(0, Math.min(images.length - 1, index + delta)));
    const count = `${index + 1}/${images.length}`;
    const keys = event => {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            move(event.key === "ArrowLeft" ? -1 : 1);
        }
    };
    const gestures = {
        onKeyDown: keys,
        onTouchStart: e => { touch.current = e.touches.length === 1 ? e.touches[0] : null; },
        onTouchEnd: e => {
            const start = touch.current;
            touch.current = null;
            if (!start || !e.changedTouches.length) return;
            const dx = e.changedTouches[0].clientX - start.clientX;
            const dy = e.changedTouches[0].clientY - start.clientY;
            if (Math.abs(dx) > Math.max(40, Math.abs(dy) * 1.5)) move(dx < 0 ? 1 : -1);
        },
    };
    const reader = full => (
        <div {...gestures} className={`relative isolate w-fit ${full ? "max-w-full" : "mx-2 my-3 max-w-[calc(100%-1rem)]"}`}>
            {!full && [2, 1].map(offset => {
                const back = images[(index + offset) % images.length];
                return offset < images.length && src(back) ? (
                    <img key={offset} alt="" aria-hidden="true" src={src(back)} onError={() => error(back.url)}
                        className={`pointer-events-none absolute inset-0 -z-10 size-full rounded-2xl object-cover shadow-md ${offset === 1 ? "rotate-2" : "-rotate-2"}`} />
                ) : null;
            })}
            {src(current) ? (
                <img key={current.url} src={current.url} alt={current.title || title || count} onError={() => error(current.url)}
                    className={`block h-auto w-auto max-w-full ${full ? "max-h-[100dvh]" : "max-h-[min(72dvh,36rem)] rounded-2xl shadow-md"}`} />
            ) : <div role="status" className="flex h-64 w-64 max-w-full items-center justify-center rounded-2xl bg-neutral-900 text-white">{t("imageStack.missing", { index: index + 1 })}</div>}
            <button type="button" className={`${control} left-2 top-2 gap-1 px-2.5 text-sm`} aria-label={t("imageStack.grid")}
                onClick={() => { if (full) dialog.current.close(); setGrid(true); }}><LayoutGrid size={16} /><span aria-live="polite">{count}</span></button>
            <button type="button" className={`${control} right-2 top-2`} aria-label={t(full ? "imageStack.close" : "imageStack.expand")}
                onClick={() => { if (full) dialog.current.close(); else { setExpanded(true); dialog.current.showModal(); } }}>{full ? <X size={18}/> : <Maximize2 size={16}/>}</button>
            <button type="button" className={`${control} left-2 top-1/2 -translate-y-1/2`} disabled={!index} aria-label={t("imageStack.prev")} onClick={() => move(-1)}><ChevronLeft size={20}/></button>
            <button type="button" className={`${control} right-2 top-1/2 -translate-y-1/2`} disabled={index === images.length - 1} aria-label={t("imageStack.next")} onClick={() => move(1)}><ChevronRight size={20}/></button>
        </div>
    );
    if (grid) return <div className="my-2 grid max-w-3xl grid-cols-3 items-start gap-1.5 sm:grid-cols-4">
        {images.map((image, i) => <button key={i} type="button" className="relative" onClick={() => { setPage(i); setGrid(false); }}>
            {src(image) ? <img loading="lazy" className="block h-auto w-full rounded-lg" src={image.url} alt={image.title || title} onError={() => error(image.url)} />
                : <span>{t("imageStack.missing", { index: i + 1 })}</span>}
            <span className="absolute bottom-1 right-1 rounded bg-black/60 px-1 text-xs text-white">{i + 1}</span>
        </button>)}
    </div>;
    return <>
        {reader(false)}
        <dialog ref={dialog} onClose={() => setExpanded(false)} aria-label={title || t("imageStack.expand")} className="fixed inset-0 m-auto max-h-none max-w-none bg-transparent p-0 backdrop:bg-black/95">
            {expanded && reader(true)}
        </dialog>
    </>;
};

const ImageToolResult = ({ url, title = "", storageStatus, images }) => {
    if (Array.isArray(images) && images.length > 1) return <ImageStack images={images} title={title} />;
    return <SingleImageToolResult url={url || images?.[0]?.url} title={title || images?.[0]?.title} storageStatus={storageStatus} />;
};

export default ImageToolResult;
