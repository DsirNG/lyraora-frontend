import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

function Preview({ src, alt, className, compact, fallback }) {
    const { t } = useTranslation();
    const [state, setState] = useState("loading");
    const mounted = useRef(true);
    useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
    const loaded = async event => {
        const image = event.currentTarget;
        try {
            if (image.decode) await image.decode();
            if (mounted.current) setState("ready");
        } catch { if (mounted.current) setState("failed"); }
    };
    if (fallback && (!src || state === "failed")) return fallback;
    return <div className={`relative ${className}`} aria-busy={state === "loading"}>
        {src ? <img src={src} alt={alt} onLoad={loaded} onError={() => setState("failed")} className={`absolute inset-0 h-full w-full object-contain ${state === "ready" ? "visible" : "invisible"}`} /> : null}
        {state !== "ready" ? <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-surface-muted p-2 text-center text-caption text-ink-muted" role={state === "failed" ? "alert" : undefined}>
            {state === "loading" ? <span className="h-5 w-5 animate-pulse rounded-full bg-border motion-reduce:animate-none" /> : null}
            {!compact ? <span>{t(state === "failed" ? "presentation.previewFailed" : "presentation.previewPending")}</span> : null}
        </div> : null}
    </div>;
}

/** A URL is not a decoded preview. Reset image state whenever the signed source changes. */
export default function PresentationPreview(props) {
    return <Preview key={props.src || "pending"} {...props} />;
}
