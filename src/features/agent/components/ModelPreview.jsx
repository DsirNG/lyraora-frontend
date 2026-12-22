import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Download, RotateCcw, FolderPlus } from "lucide-react";
import { isRequestCancelled } from "@api";
import { useToast } from "@shared/hooks/useToast";
import CustomSelect from "@shared/ui/forms/CustomSelect";
import { agentConversationService as api } from "../services/agentConversationService";
import { partLabels } from "./partLabels";
import { mountModel } from "./modelScene";

const button = "inline-flex items-center justify-center gap-1.5 rounded-lg border border-border px-3 py-2 text-caption font-medium hover:bg-surface-muted disabled:opacity-50";

export default function ModelPreview({ code }) {
    const { t } = useTranslation();
    const toast = useToast();
    const panel = useRef(null);
    const host = useRef(null);
    const scene = useRef(null);
    const glb = useRef(null);
    const [status, setStatus] = useState("loading");
    const [version, refresh] = useState(0);
    const [busy, setBusy] = useState(false);
    const [projects, setProjects] = useState(null);
    const [project, setProject] = useState("");

    useEffect(() => {
        if (status === "ready" && panel.current) scene.current?.parts?.(panel.current,partLabels(t));
    }, [status,t]);
    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        async function init() {
            try {
                const bytes = await api.exportModel(JSON.parse(code), "glb", signal);
                if (signal.aborted) return;
                glb.current = bytes;
                const viewer = await mountModel(host.current, bytes, signal);
                if (signal.aborted) return;
                scene.current = viewer;
                setStatus("ready");
            } catch (err) {
                if (!signal.aborted && !isRequestCancelled(err))
                    setStatus(glb.current ? "unsupported" : "failed");
            }
        }
        init();
        return () => {
            controller.abort();
            scene.current?.dispose();
            scene.current = null;
        };
    }, [code, version]);

    async function run(action) {
        if (busy) return;
        setBusy(true);
        try {
            await action();
        } catch (err) {
            if (!isRequestCancelled(err)) toast.error(t("blog.agentChat.model3d.error"));
        } finally {
            setBusy(false);
        }
    }

    async function download(format) {
        const data = format === "glb" ? glb.current : await api.exportModel(JSON.parse(code), format);
        const url = URL.createObjectURL(new Blob([data], {type:format === "glb" ? "model/gltf-binary" : "model/stl"}));
        const link = document.createElement("a");
        link.href = url;
        link.download = "model." + format;
        link.click();
        window.setTimeout(URL.revokeObjectURL.bind(URL, url), 30000);
    }

    async function chooseProject() {
        const options = [];
        for (let page = 1; ; page++) {
            const result = await api.projects(page);
            options.push(...result.items.map(item => ({ value: String(item.id), label: item.name })));
            if (!result.hasMore) break;
        }
        if (!options.length) return toast.info(t("blog.agentChat.model3d.empty"));
        setProject("");
        setProjects(options);
    }

    async function save() {
        const requestId = crypto.randomUUID();
        await api.saveProjectDocument(Number(project), {
            path: "3D/model-" + requestId.slice(0, 8) + ".lyraform.json",
            content: code, expectedVersion: 0, requestId,
        });
        setProjects(null);
        toast.success(t("blog.agentChat.model3d.saved"));
    }

    return <section className="flex min-h-full flex-col bg-surface text-ink">
        <div className="relative min-h-[320px] flex-1 overflow-hidden bg-[#122034] text-white">
            <div className="absolute inset-0" ref={host} />
            {status === "ready" ? <>
                <button className="absolute right-3 top-3 rounded-lg bg-white/10 p-2 hover:bg-white/20"
                    title={t("blog.agentChat.model3d.reset")} aria-label={t("blog.agentChat.model3d.reset")}
                    onClick={() => scene.current?.reset()}><RotateCcw size={16} /></button>
                <div className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-xs text-white/75">{t("blog.agentChat.model3d.orbit")}</div>
            </> : <div className="absolute inset-0 grid place-content-center gap-3 p-5 text-center text-sm">
                {status === "loading" ? t("blog.agentChat.model3d.loading") : status === "unsupported" ?
                    t("blog.agentChat.model3d.unsupported") : t("blog.agentChat.model3d.failed")}
                {status === "failed" && <button className="underline" onClick={() => {
                    setStatus("loading");
                    refresh(n => n + 1);
                }}>{t("blog.agentChat.model3d.retry")}</button>}
            </div>}
        </div>
        <div ref={panel} />
        {status === "ready" && <div className="px-4 pt-3 text-caption text-ink-muted">
            {t("blog.agentChat.model3d.dimensions")} · {scene.current?.dimensions}
        </div>}
        <div className="flex flex-wrap gap-2 p-4">
            {["glb","stl"].map(fmt => <button key={fmt} className={button} disabled={busy || !glb.current}
                onClick={() => run(() => download(fmt))}><Download size={14} />{fmt.toUpperCase()}</button>)}
            <button className={button} disabled={busy || !glb.current} onClick={() => run(chooseProject)}>
                <FolderPlus size={14} />{t("blog.agentChat.model3d.project")}
            </button>
        </div>
        {projects && <div className="flex flex-wrap items-center gap-2 px-4 pb-4">
            <CustomSelect options={projects} value={project} onChange={setProject} placeholder={t("blog.agentChat.model3d.choose")} />
            <button className={button} disabled={busy || !project} onClick={() => run(save)}>{t("blog.agentChat.model3d.save")}</button>
            <button className={button} disabled={busy} onClick={() => setProjects(null)}>{t("blog.agentChat.model3d.cancel")}</button>
        </div>}
    </section>;
}
