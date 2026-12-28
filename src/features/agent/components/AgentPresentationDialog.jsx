import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight, Download, Maximize2, Minimize2, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import Button from "@shared/ui/primitives/Button";
import PageSkeleton from "@shared/ui/feedback/PageSkeleton";
import { formInputCls, formLabelCls } from "@shared/ui/forms/formStyles";
import useAgentPresentation from "../hooks/useAgentPresentation";
import { normalizePresentationId, presentationActive, safePresentationUrl } from "./presentation";
import styles from "./AgentPresentationPanel.module.css";
import PresentationPreview from "./PresentationPreview";
import PresentationCanvas from "./PresentationCanvas";
import PresentationCanvasEditor from "./PresentationCanvasEditor";

function SlideEditor({ slide, busy, onSave, onCancel }) {
    const { t } = useTranslation();
    const [title, setTitle] = useState(slide.title);
    const [bullets, setBullets] = useState(slide.bullets.join("\n"));
    const [notes, setNotes] = useState(slide.notes);
    const [elements, setElements] = useState(slide.elements || []);
    const canvas = slide.layout === "canvas";
    return <form className="space-y-3" onSubmit={event => {
        event.preventDefault();
        onSave({ ...slide, title, bullets: bullets.split("\n").map(value => value.trim()).filter(Boolean), notes, ...(slide.elements ? { elements } : {}) });
    }}>
        <label className={formLabelCls}>{t("presentation.slideTitle")}<input className={formInputCls} value={title} required maxLength={70} disabled={busy} onChange={event => setTitle(event.target.value)} /></label>
        {canvas ? elements.map((element, index) => element.type === "text" ? <label key={index} className={formLabelCls}>{t("presentation.textLayer", { index: index + 1 })}<textarea className={formInputCls} rows={3} value={element.text} disabled={busy} maxLength={4000} onChange={event => setElements(previous => previous.map((item, at) => at === index ? { ...item, text: event.target.value } : item))} /></label> : null) : <label className={formLabelCls}>{t("presentation.bullets")}<textarea className={formInputCls} rows={6} value={bullets} disabled={busy} onChange={event => setBullets(event.target.value)} /></label>}
        <p className="text-caption text-ink-muted">{t("presentation.capacity")}</p>
        <label className={formLabelCls}>{t("presentation.notes")}<textarea className={formInputCls} rows={4} value={notes} maxLength={2000} disabled={busy} onChange={event => setNotes(event.target.value)} /></label>
        <div className="flex flex-wrap gap-2"><Button type="submit" loading={busy}>{t("presentation.save")}</Button><Button variant="ghost" onClick={onCancel} disabled={busy}>{t("presentation.discard")}</Button></div>
    </form>;
}

function PresentationContent({ id, page: requestedPage, onPageChange, onClose }) {
    const { t } = useTranslation();
    const { data, busy, error, mutate, reload } = useAgentPresentation(id);
    const [editing, setEditing] = useState(false);
    const [thumbnails, setThumbnails] = useState(true);
    const [fullscreen, setFullscreen] = useState(false);
    const [fullscreenError, setFullscreenError] = useState(false);
    const panelRef = useRef(null);
    useEffect(() => {
        const previous = document.activeElement;
        panelRef.current?.focus();
        const changed = () => setFullscreen(document.fullscreenElement === panelRef.current);
        document.addEventListener("fullscreenchange", changed);
        return () => {
            document.removeEventListener("fullscreenchange", changed);
            if (previous?.isConnected) previous.focus();
        };
    }, []);
    const toggleFullscreen = async () => {
        try {
            setFullscreenError(false);
            if (document.fullscreenElement) await document.exitFullscreen();
            else await panelRef.current?.requestFullscreen();
        } catch { setFullscreenError(true); }
    };
    const page = Math.min(requestedPage, Math.max(0, (data?.deck.slides.length || 1) - 1));
    const setPage = next => onPageChange(Math.max(0, Math.min(next, data.deck.slides.length - 1)));
    const close = () => { if (!editing && !busy) onClose(); };
    const keyboard = event => {
        if (editing || event.target.closest("input, textarea, select, [contenteditable=true]") || event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key === "Escape" && !document.fullscreenElement) { event.preventDefault(); close(); }
        if (!data) return;
        if (["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) {
            event.preventDefault();
            setPage(event.key === "Home" ? 0 : event.key === "End" ? data.deck.slides.length - 1 : page + (event.key === "ArrowRight" ? 1 : -1));
        }
    };
    return <aside ref={panelRef} tabIndex={-1} aria-label={t("presentation.title")} onKeyDown={keyboard} className={`${styles.panel} bg-canvas text-ink`}>
        <header className="flex min-w-0 shrink-0 items-center gap-2 border-b border-border px-4 py-3">
            <div className="min-w-0 flex-1">
                <div className="truncate text-title">{data?.deck.title || t("presentation.title")}</div>
                <div className="text-caption text-ink-muted">{t("presentation.editable")}</div>
            </div>
            <Button size="sm" variant="ghost" aria-label={thumbnails ? t("presentation.hidePages") : t("presentation.showPages")} aria-pressed={thumbnails} onClick={() => setThumbnails(value => !value)}>{thumbnails ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}</Button>
            <Button size="sm" variant="ghost" disabled={!document.fullscreenEnabled} onClick={toggleFullscreen} aria-label={t(fullscreen ? "presentation.exitFullscreen" : "presentation.fullscreen")}>{fullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}</Button>
            <Button size="sm" variant="ghost" disabled={editing || busy} onClick={close} aria-label={t("presentation.close")}><X size={18} /></Button>
        </header>
        {fullscreenError ? <div role="alert" className="px-4 py-2 text-caption text-danger">{t("presentation.fullscreenFailed")}</div> : null}
        <PresentationBody {...{ data, busy, error, mutate, reload, page, setPage, editing, setEditing, thumbnails }} />
    </aside>;
}

function PresentationBody({ data, busy, error, mutate, reload, page, setPage, editing, setEditing, thumbnails }) {
    const { t } = useTranslation();
    if (!data) return error ? <div role="alert" className="p-4"><div>{t("presentation.failed")}</div><Button onClick={reload}>{t("presentation.refresh")}</Button></div> : <div className={styles.loading}><PageSkeleton variant="detail" compact text={t("presentation.loading")} /></div>;
    const active = presentationActive(data.status);
    const slide = data.deck.slides[page];
    const preview = data.status === "completed" && safePresentationUrl(data.files?.previews?.[page]?.url);
    const download = data.status === "completed" && safePresentationUrl(data.files?.pptx?.url);
    return <>
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-4 py-2">
            <span role="status" className="text-caption text-ink-secondary">{t(`presentation.status.${data.status}`)} · {t("presentation.version", { version: data.version })}</span>
            <Button size="sm" variant="ghost" disabled={busy} onClick={reload}>{t("presentation.refresh")}</Button>
            {active ? <Button size="sm" variant="outline" loading={busy} onClick={() => mutate("cancel", { expectedVersion: data.currentVersion })}>{t("presentation.cancel")}</Button> : null}
            {["failed", "cancelled"].includes(data.status) ? <Button size="sm" loading={busy} onClick={() => mutate("retry", { expectedVersion: data.currentVersion })}>{t("presentation.retry")}</Button> : null}
            {download ? <a href={download} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex items-center gap-2 rounded-control bg-ink px-3 py-2 text-caption text-canvas"><Download size={16} />{t("presentation.download")}</a> : null}
        </div>
        {error || data.status === "failed" ? <div role="alert" className="space-y-1 px-4 py-2 text-caption text-danger"><div>{t("presentation.failed")}</div>{data.error ? <div className="break-words text-danger/80">{data.error}</div> : null}</div> : null}
        <div className={styles.workspace}>
        {thumbnails ? <nav aria-label={t("presentation.pages")} className={`${styles.thumbnails} border-border bg-surface`}>
            {data.deck.slides.map((item, index) => {
                const thumbnail = data.status === "completed" && safePresentationUrl(data.files?.previews?.[index]?.url);
                return <button type="button" key={index} disabled={editing} onClick={() => setPage(index)} aria-current={page === index ? "page" : undefined} aria-label={t("presentation.page", { page: index + 1 })} className={`${styles.thumbnail} ${page === index ? "border-ink bg-canvas" : "border-transparent hover:bg-surface-muted"}`}>
                    {item.layout === "canvas" ? (
                        <PresentationCanvas slide={item} palette={data.deck.palette} assets={data.assets} compact className="aspect-video w-full" />
                    ) : (
                        <PresentationPreview src={thumbnail || undefined} alt="" compact className="aspect-video w-full" />
                    )}
                    <span className="mt-1 flex gap-2 text-micro"><span className="text-ink-muted">{index + 1}</span><span className="truncate">{item.title}</span></span>
                </button>;
            })}
        </nav> : null}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {!editing ? <div className={`${styles.stage} bg-surface-muted`}>
            {slide.layout === "canvas" ? (
                <PresentationCanvas key={`${data.version}-${page}`} slide={slide} palette={data.deck.palette} assets={data.assets} />
            ) : (
                <PresentationPreview
                    src={preview || undefined}
                    alt={t("presentation.preview", { page: page + 1 })}
                    className={styles.slide}
                />
            )}
        </div> : slide.layout === "canvas" ? <PresentationCanvasEditor key={`${data.version}-${page}`} slide={slide} palette={data.deck.palette} assets={data.assets} busy={busy} onCancel={()=>setEditing(false)} onSave={async revised=>{if(await mutate("revise",{expectedVersion:data.currentVersion,slideIndex:page,slide:revised}))setEditing(false);}}/> : <div className="min-h-0 flex-1 overflow-y-auto p-4"><SlideEditor key={`${data.version}-${page}`} slide={slide} busy={busy} onCancel={() => setEditing(false)} onSave={async revised => {
            if (await mutate("revise", { expectedVersion: data.currentVersion, slideIndex: page, slide: revised })) setEditing(false);
        }} /></div>}
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2">
            <div className="flex items-center gap-2">
                <Button size="sm" variant="ghost" disabled={editing || page === 0} aria-label={t("presentation.previous")} onClick={() => setPage(page - 1)}><ChevronLeft size={18} /></Button>
                <span aria-live="polite" className="text-caption tabular-nums">{page + 1} / {data.deck.slides.length}</span>
                <Button size="sm" variant="ghost" disabled={editing || page === data.deck.slides.length - 1} aria-label={t("presentation.next")} onClick={() => setPage(page + 1)}><ChevronRight size={18} /></Button>
            </div>
            <span className="text-micro text-ink-muted">{t("presentation.fit")}</span>
            {!active && !editing ? <Button size="sm" variant="outline" onClick={() => setEditing(true)}>{t("presentation.edit")}</Button> : null}
        </footer>
        {slide.sources.length && !editing ? <details className="max-h-28 shrink-0 overflow-y-auto border-t border-border px-4 py-2 text-caption"><summary>{t("presentation.sources")}</summary><ul className="space-y-2 pt-2">{slide.sources.map((source, index) => <li key={index}><a href={safePresentationUrl(source.url) || undefined} target="_blank" rel="noopener noreferrer" className="break-words text-accent underline">{source.title}</a></li>)}</ul></details> : null}
        </div></div>
    </>;
}

export default function AgentPresentationDialog() {
    const [params, setParams] = useSearchParams();
    const [pages, setPages] = useState({});
    const id = normalizePresentationId(params.get("presentation"));
    return id ? <PresentationContent key={id} id={id} page={pages[id] || 0} onPageChange={page => setPages(previous => ({ ...previous, [id]: page }))} onClose={() => setParams(previous => {
        const next = new URLSearchParams(previous);
        next.delete("presentation");
        return next;
    }, { replace: true })} /> : null;
}
