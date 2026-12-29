import { Activity, useEffect, useMemo, useRef, useState } from "react";
import { useToast } from "@shared/hooks/useToast";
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
import SlideQuoteActions from "./SlideQuoteActions";
import useSlideSelection from "../hooks/useSlideSelection";
import { presentationReference } from "../utils/presentationReferences";

const WHEEL_STEP_THRESHOLD = 36;
const WHEEL_LOCK_MS = 380;
const WHEEL_IDLE_RESET_MS = 180;
const NAV_KEY_STEPS = {
    ArrowRight: 1,
    ArrowDown: 1,
    PageDown: 1,
    ArrowLeft: -1,
    ArrowUp: -1,
    PageUp: -1,
};

function SlideEditor({ slide, busy, onSave, onCancel, onQuote }) {
    const { selection, capture, clear } = useSlideSelection();
    const { t } = useTranslation();
    const [title, setTitle] = useState(slide.title);
    const [bullets, setBullets] = useState(slide.bullets.join("\n"));
    const [notes, setNotes] = useState(slide.notes);
    const [elements, setElements] = useState(slide.elements || []);
    const canvas = slide.layout === "canvas";
    return <form className="space-y-3" onSelect={capture} onInput={clear} onSubmit={event => {
        event.preventDefault();
        onSave({ ...slide, title, bullets: bullets.split("\n").map(value => value.trim()).filter(Boolean), notes, ...(slide.elements ? { elements } : {}) });
    }}>
        <label className={formLabelCls}>{t("presentation.slideTitle")}<input data-slide-title className={formInputCls} value={title} required maxLength={70} disabled={busy} onChange={event => setTitle(event.target.value)} /></label>
        {canvas ? elements.map((element, index) => element.type === "text" ? <label key={index} className={formLabelCls}>{t("presentation.textLayer", { index: index + 1 })}<textarea className={formInputCls} rows={3} value={element.text} disabled={busy} maxLength={4000} onChange={event => setElements(previous => previous.map((item, at) => at === index ? { ...item, text: event.target.value } : item))} /></label> : null) : <label className={formLabelCls}>{t("presentation.bullets")}<textarea className={formInputCls} rows={6} value={bullets} disabled={busy} onChange={event => setBullets(event.target.value)} /></label>}
        <SlideQuoteActions slide={{ ...slide, title, bullets: bullets.split("\n") }} selection={selection} onQuote={onQuote} />
        <p className="text-caption text-ink-muted">{t("presentation.capacity")}</p>
        <label className={formLabelCls}>{t("presentation.notes")}<textarea className={formInputCls} rows={4} value={notes} maxLength={2000} disabled={busy} onChange={event => setNotes(event.target.value)} /></label>
        <div className="flex flex-wrap gap-2"><Button type="submit" loading={busy}>{t("presentation.save")}</Button><Button variant="ghost" onClick={onCancel} disabled={busy}>{t("presentation.discard")}</Button></div>
    </form>;
}

function PresentationContent({ id, page: requestedPage, onPageChange, draft, onDraftChange, onClose, onMetadata, onReference, visit, finishVisit }) {
    const { t } = useTranslation();
    const toast = useToast();
    const { data: latest, busy, error, mutate, reload } = useAgentPresentation(id);
    const editing = Boolean(draft);
    // Refresh links on return, but never rebase an open editor onto a different deck.
    const conflict = editing && latest && draft.base.currentVersion !== latest.currentVersion;
    const data = useMemo(() => draft ? {
        ...draft.base,
        assets: conflict ? draft.base.assets : latest?.assets,
        files: conflict ? undefined : latest?.files,
    } : latest, [draft, latest, conflict]);
    const title = data?.deck.title;
    useEffect(() => {
        if (title) onMetadata?.(id, { title });
    }, [id, title, onMetadata]);
    const [thumbnails, setThumbnails] = useState(true);
    const [fullscreen, setFullscreen] = useState(false);
    const [fullscreenError, setFullscreenError] = useState(false);
    const panelRef = useRef(null);
    const lastControl = useRef(null);
    const opener = useRef(null);
    useEffect(() => {
        const panel = panelRef.current;
        const previous = document.activeElement;
        if (previous !== document.body && !panel?.contains(previous)) opener.current = previous;
        const target = panel?.contains(lastControl.current) && !lastControl.current.disabled
            ? lastControl.current
            : panel;
        target?.focus({ preventScroll: true });
        const changed = () => setFullscreen(document.fullscreenElement === panelRef.current);
        document.addEventListener("fullscreenchange", changed);
        return () => {
            document.removeEventListener("fullscreenchange", changed);
            if (opener.current?.isConnected && document.activeElement === document.body) {
                opener.current.focus({ preventScroll: true });
            }
        };
    }, []);
    const toggleFullscreen = async () => {
        try {
            setFullscreenError(false);
            if (document.fullscreenElement) await document.exitFullscreen();
            else await panelRef.current?.requestFullscreen();
        } catch { setFullscreenError(true); }
    };
    const page = draft?.page ?? Math.min(requestedPage, Math.max(0, (data?.deck.slides.length || 1) - 1));
    const [selection, setSelection] = useState(null);
    const selected = selection?.page === page && selection.version === data?.version ? selection.index : null;
    const selectElement = index => setSelection(index == null ? null : { index, page, version: data.version });
    const edit = () => onDraftChange({ base: data, page, uploads: new AbortController() });
    const quote = onReference && (part => {
        const reference = presentationReference(data, page, editing, part);
        if (!reference) return toast.warning(t("slideQuote.empty"));
        if (document.fullscreenElement === panelRef.current) void toggleFullscreen();
        onReference(reference);
    });
    useEffect(() => {
        if (!visit || visit.id !== id || (!data && !error)) return;
        finishVisit(visit);
        if (!data) return;
        const target = visit.page - 1;
        if (editing && page !== target) return toast.warning(t("slideQuote.finishDraft"));
        const slide = data.deck.slides[target];
        if (!slide) return toast.warning(t("slideQuote.missingPage"));
        const changed = data.version !== visit.version;
        if (changed) toast.warning(t("slideQuote.changed", { version: visit.version }));
        if (target !== page) onPageChange(target);
        if (changed) return;
        if (visit.element && !editing && slide.elements?.[visit.element - 1]) {
            setSelection({ page: target, version: data.version, index: visit.element - 1 });
        }
        const panel = panelRef.current;
        if (!editing) return;
        const control = visit.kind === "title" ? panel?.querySelector("[data-slide-title]")
            : visit.element ? panel?.querySelector('[data-slide-element="' + (visit.element - 1) + '"]')
            : Array.from(panel?.querySelectorAll("textarea, input[type=text], [data-slide-title]") || [])
                .find(field => field.value.includes(visit.text));
        control?.focus();
        if (control?.setSelectionRange && control.value.includes(visit.text)) {
            const start = control.value.indexOf(visit.text);
            control.setSelectionRange(start, start + visit.text.length);
        }
    }, [visit, finishVisit, id, data, error, editing, page, onPageChange, t, toast]);
    const discard = () => onDraftChange(null);
    const save = async slide => {
        if (conflict) {
            toast.warning(t("presentation.draftConflictHint"));
            return;
        }
        if (await mutate("revise", { expectedVersion: draft.base.currentVersion, slideIndex: draft.page, slide })) discard();
    };
    const setPage = next => onPageChange(Math.max(0, Math.min(next, data.deck.slides.length - 1)));
    const close = () => { if (!editing && !busy) onClose(); };
    const keyboard = event => {
        if (editing || event.target.closest("input, textarea, select, [contenteditable=true]") || event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key === "Escape" && !document.fullscreenElement) { event.preventDefault(); close(); }
        if (!data) return;
        if (event.key === "Home" || event.key === "End") {
            event.preventDefault();
            setPage(event.key === "Home" ? 0 : data.deck.slides.length - 1);
            return;
        }
        const step = NAV_KEY_STEPS[event.key];
        if (step) {
            event.preventDefault();
            setPage(page + step);
        }
    };
    return <aside ref={panelRef} tabIndex={-1} aria-label={t("presentation.title")}
        onFocusCapture={event => { lastControl.current = event.target; }} onKeyDown={keyboard} className={`${styles.panel} bg-canvas text-ink`}>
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
        <PresentationBody {...{ data, busy, error, mutate, reload, page, setPage, editing, edit, discard, save, thumbnails }}
            onQuote={quote} selected={selected} selectElement={selectElement}
            conflictingVersion={conflict ? latest.currentVersion : null} uploadSignal={draft?.uploads.signal} />
    </aside>;
}

function PresentationBody({ data, busy, error, mutate, reload, page, setPage, editing, edit, discard, save, thumbnails, conflictingVersion, uploadSignal, onQuote, selected, selectElement }) {
    const { t } = useTranslation();
    const [stageNode, setStageNode] = useState(null);
    const thumbnailRefs = useRef([]);
    const navRef = useRef({ page: 0, count: 0, setPage: () => {} });
    const wheelStateRef = useRef({ accum: 0, lockedUntil: 0, idleTimer: null, lastSign: 0 });
    const slideCount = data?.deck?.slides?.length || 0;

    useEffect(() => {
        navRef.current = { page, count: slideCount, setPage };
    }, [page, slideCount, setPage]);

    useEffect(() => {
        if (!thumbnails || !slideCount) return;
        thumbnailRefs.current[page]?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    }, [page, thumbnails, slideCount]);

    useEffect(() => {
        if (!stageNode) return undefined;
        const state = wheelStateRef.current;
        const handleWheel = event => {
            if (event.ctrlKey || event.metaKey || event.altKey) return;
            if (event.target?.closest?.("input, textarea, select, [contenteditable=true]")) return;
            const nav = navRef.current;
            if (nav.count <= 1) return;
            const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight || 600 : 1;
            const dx = event.deltaX * scale;
            const dy = event.deltaY * scale;
            const primary = Math.abs(dx) > Math.abs(dy) ? dx : dy;
            if (!primary) return;
            event.preventDefault();
            if (state.idleTimer) window.clearTimeout(state.idleTimer);
            state.idleTimer = window.setTimeout(() => {
                state.accum = 0;
                state.lastSign = 0;
                state.idleTimer = null;
            }, WHEEL_IDLE_RESET_MS);
            const sign = Math.sign(primary);
            if (state.lastSign && sign !== state.lastSign) {
                state.accum = 0;
            }
            state.lastSign = sign;
            const now = Date.now();
            if (now < state.lockedUntil) return;
            state.accum += primary;
            if (Math.abs(state.accum) >= WHEEL_STEP_THRESHOLD) {
                state.accum = 0;
                state.lockedUntil = now + WHEEL_LOCK_MS;
                nav.setPage(nav.page + (primary > 0 ? 1 : -1));
            }
        };
        stageNode.addEventListener("wheel", handleWheel, { passive: false });
        return () => {
            stageNode.removeEventListener("wheel", handleWheel);
            if (state.idleTimer) {
                window.clearTimeout(state.idleTimer);
                state.idleTimer = null;
            }
            state.accum = 0;
            state.lastSign = 0;
        };
    }, [stageNode]);

    if (!data) return error ? <div role="alert" className="p-4"><div>{t("presentation.failed")}</div><Button onClick={reload}>{t("presentation.refresh")}</Button></div> : <div className={styles.loading}><PageSkeleton variant="detail" compact text={t("presentation.loading")} /></div>;
    const active = presentationActive(data.status);
    const slide = data.deck.slides[page];
    const preview = data.status === "completed" && safePresentationUrl(data.files?.previews?.[page]?.url);
    const download = data.status === "completed" && safePresentationUrl(data.files?.pptx?.url);
    return <>
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-4 py-2">
            <span role="status" className="text-caption text-ink-secondary">
                {conflictingVersion != null
                    ? t("presentation.draftConflict", { version: data.version, latest: conflictingVersion })
                    : <>{t(`presentation.status.${data.status}`)} · {t("presentation.version", { version: data.version })}</>}
            </span>
            <Button size="sm" variant="ghost" disabled={busy} onClick={reload}>{t("presentation.refresh")}</Button>
            {active ? <Button size="sm" variant="outline" loading={busy} onClick={() => mutate("cancel", { expectedVersion: data.currentVersion })}>{t("presentation.cancel")}</Button> : null}
            {!editing && ["failed", "cancelled"].includes(data.status) ? <Button size="sm" loading={busy} onClick={() => mutate("retry", { expectedVersion: data.currentVersion })}>{t("presentation.retry")}</Button> : null}
            {download ? <a href={download} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex items-center gap-2 rounded-control bg-ink px-3 py-2 text-caption text-canvas"><Download size={16} />{t("presentation.download")}</a> : null}
        </div>
        {error || data.status === "failed" ? <div role="alert" className="space-y-1 px-4 py-2 text-caption text-danger"><div>{t("presentation.failed")}</div>{data.error ? <div className="break-words text-danger/80">{data.error}</div> : null}</div> : null}
        <div className={styles.workspace}>
        {thumbnails ? <nav aria-label={t("presentation.pages")} className={`${styles.thumbnails} border-border bg-surface`}>
            {data.deck.slides.map((item, index) => {
                const thumbnail = data.status === "completed" && safePresentationUrl(data.files?.previews?.[index]?.url);
                return <button ref={node => { thumbnailRefs.current[index] = node; }} type="button" key={index} disabled={editing} onClick={() => setPage(index)} aria-current={page === index ? "page" : undefined} aria-label={t("presentation.page", { page: index + 1 })} className={`${styles.thumbnail} ${page === index ? "border-ink bg-canvas" : "border-transparent hover:bg-surface-muted"}`}>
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
        {!editing ? <div ref={setStageNode} className={`${styles.stage} bg-surface-muted`}>
            {slide.layout === "canvas" ? (
                <PresentationCanvas key={`${data.version}-${page}`} slide={slide} palette={data.deck.palette} assets={data.assets}
                    selectable={Boolean(onQuote)} selected={selected} onSelect={selectElement} />
            ) : (
                <PresentationPreview
                    src={preview || undefined}
                    alt={t("presentation.preview", { page: page + 1 })}
                    className={styles.slide}
                />
            )}
        </div> : slide.layout === "canvas" ? (
            <PresentationCanvasEditor slide={slide} palette={data.deck.palette} assets={data.assets}
                busy={busy} uploadSignal={uploadSignal} onCancel={discard} onSave={save} onQuote={onQuote} initialSelection={selected} />
        ) : (
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
                <SlideEditor slide={slide} busy={busy} onCancel={discard} onSave={save} onQuote={onQuote} />
            </div>
        )}
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2">
            <div className="flex items-center gap-2">
                <Button size="sm" variant="ghost" disabled={editing || page === 0} aria-label={t("presentation.previous")} onClick={() => setPage(page - 1)}><ChevronLeft size={18} /></Button>
                <span aria-live="polite" className="text-caption tabular-nums">{page + 1} / {data.deck.slides.length}</span>
                <Button size="sm" variant="ghost" disabled={editing || page === data.deck.slides.length - 1} aria-label={t("presentation.next")} onClick={() => setPage(page + 1)}><ChevronRight size={18} /></Button>
            </div>
            {onQuote && !editing ? <SlideQuoteActions slide={slide} selected={selected} onQuote={onQuote} />
                : <span className="text-micro text-ink-muted">{t("presentation.fit")}</span>}
            {!active && !editing ? <Button size="sm" variant="outline" disabled={busy} onClick={edit}>{t("presentation.edit")}</Button> : null}
        </footer>
        {slide.sources.length && !editing ? <details className="max-h-28 shrink-0 overflow-y-auto border-t border-border px-4 py-2 text-caption"><summary>{t("presentation.sources")}</summary><ul className="space-y-2 pt-2">{slide.sources.map((source, index) => <li key={index}><a href={safePresentationUrl(source.url) || undefined} target="_blank" rel="noopener noreferrer" className="break-words text-accent underline">{source.title}</a></li>)}</ul></details> : null}
        </div></div>
    </>;
}

// Uploads belong to the draft, so they outlive a temporary preview but end with the session.
function PresentationSession({ active, draft, ...props }) {
    useEffect(() => () => draft?.uploads.abort(), [draft]);
    return (
        <Activity mode={active ? "visible" : "hidden"}>
            <PresentationContent {...props} draft={draft} />
        </Activity>
    );
}

export default function AgentPresentationDialog({ visible = true, selectedId, openIds, onClose, onMetadata, onReference, visit, finishVisit }) {
    const [params, setParams] = useSearchParams();
    const [pages, setPages] = useState({});
    const [drafts, setDrafts] = useState({});
    const activeId = visible ? selectedId ?? normalizePresentationId(params.get("presentation")) : null;
    const close = () => setParams(previous => {
        const next = new URLSearchParams(previous);
        next.delete("presentation");
        return next;
    }, { replace: true });
    const updateDraft = (id, draft) => {
        onMetadata?.(id, { protected: Boolean(draft) });
        setDrafts(previous => {
            const next = { ...previous };
            if (draft) next[id] = draft;
            else delete next[id];
            return next;
        });
    };

    // Pinned decks retain the editor and view settings. Hidden activities release
    // polling and DOM listeners. A closed, clean deck only keeps its last page.
    const ids = [...new Set([...Object.keys(drafts), ...(openIds || [])])];
    if (activeId && !ids.includes(activeId)) ids.push(activeId);
    return ids.map(id => (
        <PresentationSession
            key={id}
            active={activeId === id}
            id={id}
            page={pages[id] || 0}
            onPageChange={page => setPages(previous => ({ ...previous, [id]: page }))}
            draft={drafts[id]}
            onDraftChange={draft => updateDraft(id, draft)}
            onClose={onClose || close}
            onMetadata={onMetadata}
            onReference={onReference}
            visit={activeId === id ? visit : null}
            finishVisit={finishVisit}
        />
    ));
}
