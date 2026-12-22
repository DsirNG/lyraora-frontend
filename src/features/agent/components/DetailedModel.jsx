import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@shared/hooks/useToast";
import { partLabels } from "./partLabels";
import { mountModel } from "./modelScene";
import { validateModelBundle } from "./validateModelBundle";

export default function DetailedModel({ archive, save }) {
    const { t } = useTranslation();
    const toast = useToast();
    const scene = useRef(null);
    const panel = useRef(null);
    const host = useRef(null);
    const [dimensions, setDimensions] = useState("");
    const [status, setStatus] = useState("idle");
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        if (status === "ready" && panel.current) scene.current?.parts?.(panel.current,partLabels(t));
    }, [status,t]);
    useEffect(() => {
        if (!attempt) return;
        const controller = new AbortController();
        const { signal } = controller;
        async function init() {
            const blob = await archive.reader.read("model.glb", signal);
            const bytes = await blob.arrayBuffer();
            signal.throwIfAborted();
            validateModelBundle(bytes);
            const viewer = await mountModel(host.current, bytes, signal, true);
            if (signal.aborted) return viewer.dispose();
            scene.current = viewer;
            setDimensions(viewer.dimensions);
            setStatus("ready");
        }
        init().catch(() => {
            if (!signal.aborted) setStatus("failed");
        });
        return () => {
            controller.abort();
            scene.current?.dispose();
            scene.current = null;
        };
    }, [archive, attempt]);

    async function offline() {
        try {
            const { modelPage } = await import("./downloadModelPage");
            const blob = await archive.reader.read("model.glb");
            save(await modelPage(blob, {
                parts: partLabels(t),
                dimensions: t("blog.agentChat.model3d.dimensions"),
                orbit: t("blog.agentChat.model3d.orbit"),
                failed: t("blog.agentChat.model3d.failed"),
                views: ["front","angle","side","back","detail"].map(key => t("blog.agentChat.model3d."+key)),
            }), "LyraForm.html");
        } catch {
            toast.error(t("blog.agentChat.model3d.error"));
        }
    }

    async function download(path) {
        try {
            save(await archive.reader.read(path), path);
        } catch {
            toast.error(t("blog.agentChat.model3d.error"));
        }
    }

    const button = "rounded-lg border border-border px-3 py-2 text-caption hover:bg-surface-muted";
    return <section className="my-3 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
            {status !== "ready" && <button className={button} disabled={status === "loading"} onClick={() => {
                setStatus("loading");
                setAttempt(n => n + 1);
            }}>{t(status === "loading" ? "blog.agentChat.model3d.loading" : status === "failed"
                ? "blog.agentChat.model3d.retry" : "blog.agentChat.model3d.openDetail")}</button>}
            <button className={button} onClick={() => download("model.glb")}>{t("blog.agentChat.model3d.getGlb")}</button>
            <button className={button} onClick={offline}>{t("blog.agentChat.model3d.offline")}</button>
            {archive.files.some(file => file.path === "preview.jpg") &&
                <button className={button} onClick={() => download("preview.jpg")}>{t("blog.agentChat.model3d.getViews")}</button>}
        </div>
        {status === "failed" && <p>{t("blog.agentChat.model3d.failed")}</p>}
        <div className={status === "loading" || status === "ready" ? "my-2 h-[55vh] w-full overflow-hidden rounded-xl bg-[#bfb8c5]" : "hidden"} ref={host} />
        <div ref={panel} />
        {status === "ready" && <>
            <div className="flex flex-wrap gap-1">
                {["front","angle","side","back","detail"].map((name,i) =>
                    <button className={button} key={name} onClick={() => scene.current.view(i)}>{t("blog.agentChat.model3d."+name)}</button>)}
            </div>
            <p className="mt-2 text-caption text-ink-muted">{t("blog.agentChat.model3d.dimensions")} · {dimensions} · {t("blog.agentChat.model3d.orbit")}</p>
        </>}
    </section>;
}
