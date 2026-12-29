import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { assetKey } from "./presentationCanvasModel";
import { safePresentationUrl } from "./presentation";
import styles from "./PresentationCanvas.module.css";

function shapeGradientCoords(angleDeg = 90) {
    const rad = (angleDeg * Math.PI) / 180;
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);
    return {
        x1: (0.5 - dx / 2).toFixed(4),
        y1: (0.5 - dy / 2).toFixed(4),
        x2: (0.5 + dx / 2).toFixed(4),
        y2: (0.5 + dy / 2).toFixed(4),
    };
}

/** Element-based slide surface rendered directly from slide JSON; raster images remain individual replaceable assets. */
export default function PresentationCanvas({
    slide,
    palette,
    assets = [],
    editable = false,
    selectable = false,
    compact = false,
    className = "",
    selected,
    onSelect,
    onChange,
    onCommit,
}) {
    const { t } = useTranslation();
    const uid = useId().replace(/:/g, "");
    const host = useRef(null), drag = useRef(null);
    const [viewport, setViewport] = useState({ scale: compact ? 0.085 : 0.5, left: 0, top: 0 });
    const [typing, setTyping] = useState(null);
    const [loadedKey, setLoadedKey] = useState(null);
    const [failedKey, setFailedKey] = useState(null);
    const elements = slide.elements || [];
    const interactive = editable || selectable;
    const signature = JSON.stringify(elements.map(el => [el.fontFamily,el.bold,el.assetId,el.attachmentId]));
    const resourceKey = signature + JSON.stringify(assets.map(asset=>asset.url));
    const ready = loadedKey === resourceKey;
    const failed = failedKey === resourceKey;
    useEffect(() => {
        const pad = compact ? 0 : 16;
        const resize = () => {
            const box = host.current?.getBoundingClientRect();
            if (!box?.width || !box?.height) return;
            const scale = Math.min((box.width - pad * 2) / 1280, (box.height - pad * 2) / 720);
            setViewport({ scale: Math.max(.02, scale), left: (box.width - 1280 * scale) / 2, top: (box.height - 720 * scale) / 2 });
        };
        resize();
        const observer = typeof ResizeObserver === "function" ? new ResizeObserver(resize) : null;
        if (host.current) observer?.observe(host.current);
        window.addEventListener("resize",resize);
        return () => { observer?.disconnect(); window.removeEventListener("resize",resize); };
    }, [compact]);
    useEffect(() => {
        let alive = true;
        const fonts = [...new Set(elements.filter(el=>el.type==="text").map(el=>`${el.bold ? 700 : 400} 28px "${el.fontFamily || "Noto Sans CJK SC"}"`))];
        const urls = elements.filter(el=>el.type==="image").map(el=>safePresentationUrl(assets.find(asset=>asset.key===assetKey(el))?.url)).filter(Boolean);
        const images = urls.map(url=>new Promise((resolve,reject)=>{
            const image=new Image(); image.onload=()=>{Promise.resolve(image.decode?.()).then(resolve,reject);};image.onerror=reject;image.src=url;
        }));
        Promise.all([...fonts.map(async font => {
            try { await document.fonts?.load(font); } catch { /* Use the browser fallback font. */ }
        }),...images]).then(()=>{ if(alive) setLoadedKey(resourceKey); }).catch(()=>{if(alive) setFailedKey(resourceKey);});
        return () => { alive=false; };
    // Fonts and images are rechecked when their identities change, not for every pointer move.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [resourceKey]);
    const patch = (index, update) => onChange?.({ ...slide, elements: elements.map((el,n)=>n===index ? {...el,...update} : el) });
    const start = (event,index,resize=false) => {
        if (!editable || event.button !== 0 || typing === index) return;
        event.stopPropagation(); event.preventDefault(); onSelect?.(index);
        drag.current={index,resize,x:event.clientX,y:event.clientY,element:elements[index],slide};
        event.currentTarget.setPointerCapture?.(event.pointerId);
    };
    const move = event => {
        const anchor=drag.current; if (!anchor) return;
        const dx=(event.clientX-anchor.x)/viewport.scale,dy=(event.clientY-anchor.y)/viewport.scale,el=anchor.element;
        const update=anchor.resize ? {width:Math.max(1,Math.min(1280-el.x,el.width+dx)),height:Math.max(1,Math.min(720-el.y,el.height+dy))}
            : {x:Math.max(0,Math.min(1280-el.width,el.x+dx)),y:Math.max(0,Math.min(720-el.height,el.y+dy))};
        const next={ ...slide, elements: elements.map((el,n)=>n===anchor.index ? {...el,...update} : el) };
        anchor.latest=next;onChange?.(next);
    };
    const end = () => { if (drag.current) { const next=drag.current.latest || drag.current.slide;drag.current=null; onCommit?.(next); } };
    const background=slide.background || palette?.background || "#0B192B";
    const viewportClass = `${styles.viewport} ${compact ? styles.compactViewport : ""} ${className}`.trim();
    const canvasClass = `${styles.canvas} ${compact ? styles.compactCanvas : ""}`.trim();
    return <div ref={host} className={viewportClass} style={compact && !ready ? { background } : undefined} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onPointerDown={compact ? undefined : ()=>onSelect?.(null)} aria-label={compact ? undefined : t("presentation.canvas")}>
        {failed ? (compact ? null : <div role="alert">{t("presentation.previewFailed")}</div>) : !ready && !compact ? <div className="p-4 text-caption text-ink-muted">{t("presentation.previewPending")}</div> : null}
        <div className={canvasClass} style={{background,transform:`translate(${viewport.left}px,${viewport.top}px) scale(${viewport.scale})`,visibility:ready ? "visible" : "hidden"}}>
            {elements.map((el,index)=>{
                const isText=el.type==="text";
                const typography={fontFamily:el.fontFamily || "Noto Sans CJK SC",fontSize:el.fontSize || 28,fontWeight:el.bold ? 700 : 400,color:el.color || palette?.foreground || "#F5F8FC",textAlign:el.align || "left"};
                const url=el.type==="svg" ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(el.svg)}` : safePresentationUrl(assets.find(asset=>asset.key===assetKey(el))?.url);
                const hasGradient = el.type === "shape" && Array.isArray(el.gradient) && el.gradient.length >= 2;
                const gradId = hasGradient ? `dinqor-grad-${uid}-${index}` : null;
                const shadowId = el.type === "shape" && el.shadow ? `dinqor-shadow-${uid}-${index}` : null;
                const gradCoords = hasGradient ? shapeGradientCoords(el.gradientAngle) : null;
                const shapeFill = gradId ? `url(#${gradId})` : (el.fill || "none");
                return <div key={index} role={interactive ? "button" : undefined} tabIndex={interactive ? 0 : undefined}
                    data-slide-element={interactive ? index : undefined}
                    aria-label={interactive ? t("presentation.element",{index:index+1}) : undefined} aria-pressed={interactive ? selected===index : undefined}
                    onClick={selectable ? () => onSelect?.(index) : undefined}
                    onKeyDown={selectable ? event => {
                        if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelect?.(index); }
                    } : undefined}
                    className={`${styles.element} ${editable ? styles.editable : selectable ? "cursor-pointer" : ""} ${interactive && selected===index ? styles.selected : ""}`}
                    style={{left:el.x,top:el.y,width:el.width,height:el.height,opacity:el.opacity ?? 1,...(isText ? typography : {})}}
                    onFocus={()=>editable && onSelect?.(index)} onPointerDown={event=>start(event,index)}
                    onDoubleClick={event=>{if(editable && isText){event.stopPropagation();onSelect?.(index);setTyping(index);}}}>
                    {isText ? typing===index ? <textarea autoFocus data-element-index={index} aria-label={t("presentation.textLayer",{index:index+1})} className={styles.textInput} style={typography} value={el.text}
                        onPointerDown={event=>event.stopPropagation()} onChange={event=>patch(index,{text:event.target.value})} onBlur={()=>{setTyping(null);onCommit?.(slide);}} onKeyDown={event=>event.stopPropagation()} />
                        : <div className={styles.text}>{el.text}</div>
                    : el.type==="shape" ? <svg width="100%" height="100%" viewBox={`0 0 ${el.width} ${el.height}`} style={{ overflow: el.shadow || (el.stroke && el.stroke !== "none") ? "visible" : undefined }} aria-hidden="true">
                        {(gradId || shadowId) ? <defs>
                            {gradId ? <linearGradient id={gradId} x1={gradCoords.x1} y1={gradCoords.y1} x2={gradCoords.x2} y2={gradCoords.y2}>
                                <stop offset="0" stopColor={el.gradient[0]} />
                                <stop offset="1" stopColor={el.gradient[1]} />
                            </linearGradient> : null}
                            {shadowId ? <filter id={shadowId} x="-20%" y="-20%" width="140%" height="140%">
                                <feGaussianBlur in="SourceAlpha" stdDeviation="6" result="blur" />
                                <feOffset in="blur" dx="0" dy="4" result="offset" />
                                <feComponentTransfer in="offset" result="shadow"><feFuncA type="linear" slope="0.22" /></feComponentTransfer>
                                <feMerge><feMergeNode in="shadow" /><feMergeNode in="SourceGraphic" /></feMerge>
                            </filter> : null}
                        </defs> : null}
                        {el.shape==="ellipse" ? <ellipse cx={el.width/2} cy={el.height/2} rx={Math.max(0,el.width/2-(el.strokeWidth||0)/2)} ry={Math.max(0,el.height/2-(el.strokeWidth||0)/2)} fill={shapeFill} stroke={el.stroke || "none"} strokeWidth={el.strokeWidth ?? 1} filter={shadowId ? `url(#${shadowId})` : undefined}/>
                        : el.shape==="line" ? <line x1="0" y1="0" x2={el.width} y2={el.height} stroke={el.stroke || "none"} strokeWidth={el.strokeWidth ?? 1} filter={shadowId ? `url(#${shadowId})` : undefined}/>
                        : <rect x="0" y="0" width={el.width} height={el.height} rx={el.radius || 0} fill={shapeFill} stroke={el.stroke || "none"} strokeWidth={el.strokeWidth ?? 1} filter={shadowId ? `url(#${shadowId})` : undefined}/>}</svg>
                    : url ? <img draggable={false} src={url} alt={el.alt || ""} style={{width:"100%",height:"100%",objectFit:el.fit || (el.type === "svg" ? "contain" : "cover"),borderRadius:el.radius || 0}} onError={()=>setFailedKey(resourceKey)}/>
                    : compact ? null : <div role="alert" className="p-3 text-caption text-danger">{t("presentation.assetMissing")}</div>}
                    {editable && selected===index && typing!==index ? <button type="button" className={styles.handle} aria-label={t("presentation.resize")} onPointerDown={event=>start(event,index,true)}/> : null}
                </div>;
            })}
        </div>
    </div>;
}
