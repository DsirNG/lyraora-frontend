import { useEffect, useReducer, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { isRequestCancelled } from "@api";
import Button from "@shared/ui/primitives/Button";
import CustomSelect from "@shared/ui/forms/CustomSelect";
import { formInputCls, formLabelCls } from "@shared/ui/forms/formStyles";
import { agentConversationService } from "../services/agentConversationService";
import PresentationCanvas from "./PresentationCanvas";
import SlideQuoteActions from "./SlideQuoteActions";
import useSlideSelection from "../hooks/useSlideSelection";
import { assetKey, canvasHistory, constrainElement, PRESENTATION_FONTS } from "./presentationCanvasModel";
import styles from "./PresentationCanvas.module.css";

/** A page-local draft with bounded undo history; only Save writes a new server version. */
export default function PresentationCanvasEditor({ slide, palette, assets = [], busy, uploadSignal, onSave, onCancel, onQuote, initialSelection = null }) {
    const { t } = useTranslation();
    const [history, dispatch] = useReducer(canvasHistory,{past:[],present:slide,future:[]});
    const [draft, setDraft] = useState(null), [selected,setSelected] = useState(initialSelection);
    const { selection, capture, clear } = useSlideSelection();
    // Keep uploaded images local while allowing refreshed signed URLs for saved assets.
    const [localAssets, setLocalAssets] = useState([]);
    const [uploading, setUploading] = useState(false), [error, setError] = useState("");
    const file=useRef(null), uploadLock=useRef(false);
    const page=draft || history.present, element=page.elements[selected];
    const blocked=busy || uploading;
    const uploadAbort=useRef(null);
    useEffect(()=>()=>uploadAbort.current?.abort(),[]);
    const commit = next => { dispatch({type:"change",slide:next}); setDraft(null); };
    const update = next => { setDraft(next); };
    const patch = change => { if(element) commit({...page,elements:page.elements.map((el,i)=>i===selected ? constrainElement(el,change) : el)}); };
    const remove = () => { if(element) {commit({...page,elements:page.elements.filter((_,i)=>i!==selected)});setSelected(null);} };
    const duplicate = () => { if(element && page.elements.length<200){commit({...page,elements:[...page.elements,constrainElement(element,{x:element.x+16,y:element.y+16})]});setSelected(page.elements.length);} };
    const reorder = front => {if(element){const rest=page.elements.filter((_,i)=>i!==selected);commit({...page,elements:front ? [...rest,element] : [element,...rest]});setSelected(front ? rest.length : 0);} };
    const add = type => {if(page.elements.length>=200)return;const next=type==="text" ? {type:"text",text:t("presentation.newText"),x:80,y:80,width:480,height:120,fontSize:36,fontFamily:PRESENTATION_FONTS[0],color:palette?.foreground || "#F5F8FC"} : {type:"shape",shape:"rect",x:100,y:100,width:280,height:160,fill:palette?.accent || "#60DDCC"};commit({...page,elements:[...page.elements,next]});setSelected(page.elements.length);};
    const keydown=event=>{
        if(busy || uploading || event.target.closest("input,textarea,[contenteditable=true],[role=listbox]"))return;
        const mod=event.ctrlKey || event.metaKey;
        if(mod && event.key.toLowerCase()==="z"){event.preventDefault();setDraft(null);dispatch({type:event.shiftKey ? "redo" : "undo"});return;}
        if(mod && event.key.toLowerCase()==="y"){event.preventDefault();setDraft(null);dispatch({type:"redo"});return;}
        if(mod && event.key.toLowerCase()==="d"){event.preventDefault();duplicate();return;}
        if(event.key==="Delete" || event.key==="Backspace"){if(element){event.preventDefault();remove();}return;}
        if(element && ["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(event.key)){event.preventDefault();const step=event.shiftKey ? 10 : 1;patch({x:element.x+(event.key==="ArrowLeft" ? -step : event.key==="ArrowRight" ? step : 0),y:element.y+(event.key==="ArrowUp" ? -step : event.key==="ArrowDown" ? step : 0)});}
    };
    const upload=async event=>{
        const input=event.target, image=input.files?.[0];input.value="";
        if(!image || uploadLock.current || busy)return;
        if (!uploadSignal) uploadAbort.current = new AbortController();
        const signal = uploadSignal ?? uploadAbort.current.signal;
        uploadLock.current=true;setUploading(true);setError("");
        try{
            const ref=await agentConversationService.uploadAttachment(image,undefined,{signal});
            if (signal.aborted) return;
            const next={type:"image",attachmentId:ref.id,x:80,y:100,width:480,height:360,fit:"contain",alt:image.name};
            setLocalAssets(previous=>[...previous,{key:assetKey(next),url:ref.url,contentType:ref.contentType}]);
            if(element?.type==="image")commit({...page,elements:page.elements.map((el,i)=>i===selected ? {...next,x:el.x,y:el.y,width:el.width,height:el.height} : el)});
            else {commit({...page,elements:[...page.elements,next]});setSelected(page.elements.length);}
        } catch (err) {
            if (!signal.aborted && !isRequestCancelled(err)) setError(t("presentation.uploadFailed"));
        } finally {
            uploadLock.current = false;
            setUploading(false);
        }
    };
    return <div className={styles.editor} onSelect={capture} onInput={clear} onKeyDown={keydown} aria-label={t("presentation.editor")}>
        <div className={styles.toolbar}>
            <Button size="sm" variant="ghost" disabled={blocked || !history.past.length} onClick={()=>{setDraft(null);dispatch({type:"undo"});}}>{t("presentation.undo")}</Button>
            <Button size="sm" variant="ghost" disabled={blocked || !history.future.length} onClick={()=>{setDraft(null);dispatch({type:"redo"});}}>{t("presentation.redo")}</Button>
            <Button size="sm" variant="outline" disabled={blocked} onClick={()=>add("text")}>{t("presentation.addText")}</Button>
            <Button size="sm" variant="outline" disabled={blocked} onClick={()=>add("shape")}>{t("presentation.addShape")}</Button>
            <Button size="sm" variant="outline" loading={uploading} disabled={blocked} onClick={()=>file.current?.click()}>{t(element?.type==="image" ? "presentation.replaceImage" : "presentation.addImage")}</Button>
            <SlideQuoteActions slide={page} selected={selected} selection={selection} onQuote={onQuote} />
            <input ref={file} className="sr-only" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={upload} aria-label={t("presentation.addImage")}/>
            <Button size="sm" disabled={uploading} loading={busy} onClick={()=>{if(!page.title.trim() || page.elements.some(el=>el.type==="text" && !el.text?.trim())){setError(t("presentation.emptyText"));return;}onSave(page);}}>{t("presentation.save")}</Button>
            <Button size="sm" variant="ghost" disabled={blocked || uploading} onClick={onCancel}>{t("presentation.discard")}</Button>
        </div>
        {error ? <p role="alert" className="px-3 text-caption text-danger">{error}</p> : null}
        <div className={styles.body}>
            <PresentationCanvas slide={page} palette={palette} assets={[...assets, ...localAssets]} editable={!busy && !uploading} selected={selected} onSelect={index => { clear(); setSelected(index); }} onChange={update} onCommit={next=>commit(next || page)}/>
            <aside className={styles.inspector} aria-label={t("presentation.properties")}>
                <p className="mb-3 text-caption text-ink-muted">{t("presentation.canvasHelp")}</p>
                <label className={formLabelCls}>{t("presentation.slideTitle")}<input data-slide-title className={formInputCls} value={page.title} maxLength={70} disabled={blocked} onChange={event=>commit({...page,title:event.target.value})}/></label>
                <label className={formLabelCls}>{t("presentation.background")}<input type="color" value={page.background || palette?.background || "#0B192B"} disabled={blocked} onChange={event=>commit({...page,background:event.target.value})}/></label>
                {element ? <>
                    <CustomSelect disabled={blocked} options={page.elements.map((el,i)=>({value:i,label:t("presentation.element",{index:i+1})+` · ${t(`presentation.types.${el.type}`)}`}))} value={selected} onChange={index => { clear(); setSelected(index); }}/>
                    {element.type==="text" ? <>
                        <label className={formLabelCls}>{t("presentation.textLayer",{index:selected+1})}<textarea data-element-index={selected} className={formInputCls} rows={4} maxLength={4000} value={element.text} disabled={blocked} onChange={event=>patch({text:event.target.value})}/></label>
                        <label className={formLabelCls}>{t("presentation.fontFamily")}<CustomSelect disabled={blocked} options={PRESENTATION_FONTS.map((value,i)=>({value,label:t(`presentation.fonts.${["sans","serif","mono"][i]}`)}))} value={element.fontFamily || PRESENTATION_FONTS[0]} onChange={fontFamily=>patch({fontFamily})}/></label>
                        <label className={formLabelCls}>{t("presentation.fontSize")}<input type="number" className={formInputCls} min={8} max={160} value={element.fontSize || 28} disabled={blocked} onChange={event=>patch({fontSize:Math.min(160,Math.max(8,Number(event.target.value)))})}/></label>
                        <label className={formLabelCls}>{t("presentation.color")}<input type="color" value={element.color || palette?.foreground || "#F5F8FC"} disabled={blocked} onChange={event=>patch({color:event.target.value})}/></label>
                        <Button size="sm" variant={element.bold ? "primary" : "outline"} disabled={blocked} aria-pressed={!!element.bold} onClick={()=>patch({bold:!element.bold})}>{t("presentation.bold")}</Button>
                        <CustomSelect disabled={blocked} options={["left","center","right"].map(value=>({value,label:t(`presentation.align.${value}`)}))} value={element.align || "left"} onChange={align=>patch({align})}/>
                    </> : null}
                    {element.type==="shape" ? <label className={formLabelCls}>{t("presentation.color")}<input type="color" disabled={blocked} value={element.fill || "#60DDCC"} onChange={event=>patch({fill:event.target.value})}/></label> : null}
                    {["x","y","width","height"].map(key=><label key={key} className={formLabelCls}>{t(`presentation.geometry.${key}`)}<input type="number" className={formInputCls} value={Math.round(element[key]*10)/10} disabled={blocked} min={key==="width" || key==="height" ? 1 : 0} max={key==="x" || key==="width" ? 1280 : 720} onChange={event=>patch({[key]:Number(event.target.value)})}/></label>)}
                    <div className="flex flex-wrap gap-2"><Button size="sm" variant="ghost" disabled={blocked} onClick={duplicate}>{t("presentation.duplicate")}</Button><Button size="sm" variant="ghost" disabled={blocked} onClick={()=>reorder(true)}>{t("presentation.toFront")}</Button><Button size="sm" variant="ghost" disabled={blocked} onClick={()=>reorder(false)}>{t("presentation.toBack")}</Button><Button size="sm" variant="ghost" disabled={blocked} onClick={remove}>{t("presentation.deleteElement")}</Button></div>
                </> : <p className="text-caption text-ink-muted">{t("presentation.selectElement")}</p>}
                <label className={formLabelCls}>{t("presentation.notes")}<textarea className={formInputCls} rows={3} maxLength={2000} value={page.notes} disabled={blocked} onChange={event=>commit({...page,notes:event.target.value})}/></label>
            </aside>
        </div>
    </div>;
}
