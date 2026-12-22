import { useRef, useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { partLabels } from "./partLabels";
import { mountModel } from "./modelScene";
import { validateModelBundle } from "./validateModelBundle";

export default function EmbeddedModel({ html }) {
    const { t } = useTranslation();
    const host = useRef(null);
    const panel = useRef(null);
    const [failed, fail] = useState(false);
    useEffect(() => {
        let viewer;
        const controller = new AbortController();
        async function open() {
            // Read only the literal GLB payload. Never run attachment scripts in the app.
            const payload = /(?:atob\(\s*["']|id=["']model["']>)(Z2xURg[A-Za-z0-9+/=]+)/.exec(html)?.[1];
            if (!payload || payload.length > 28000000) throw Error("GLB");
            const bytes = Uint8Array.from(atob(payload), c => c.charCodeAt(0)).buffer;
            validateModelBundle(bytes);
            viewer = await mountModel(host.current, bytes, controller.signal, true);
            if (controller.signal.aborted) return viewer.dispose();
            viewer.parts(panel.current, partLabels(t));
            panel.current.querySelector("button")?.click();
        }
        open().catch(() => { if (!controller.signal.aborted) fail(true); });
        return () => {controller.abort();viewer?.dispose();};
    }, [html,t]);
    return <div className="flex h-full flex-col">
        {failed && <p>{t("blog.agentChat.model3d.failed")}</p>}
        <div ref={host} className="min-h-64 flex-1 bg-[#bfb8c5]" />
        <div ref={panel} />
    </div>;
}
