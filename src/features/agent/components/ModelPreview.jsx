import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
} from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { ChevronDown, Download, RotateCcw, FolderPlus } from "lucide-react";
import { isRequestCancelled } from "@api";
import { useToast } from "@shared/hooks/useToast";
import Button from "@shared/ui/primitives/Button";
import FormField from "@shared/ui/forms/FormField";
import CustomSelect from "@shared/ui/forms/CustomSelect";
import Modal from "@shared/ui/overlays/Modal";
import { agentConversationService as api } from "../services/agentConversationService";
import { partLabels } from "./partLabels";
import { mountModel } from "./modelScene";

const toolbarBtn =
    "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-border bg-canvas px-2.5 text-caption font-medium text-ink transition-colors hover:bg-surface-hover disabled:pointer-events-none disabled:opacity-50";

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
    const [loadingProjects, setLoadingProjects] = useState(false);
    const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
    const [downloadMenuPos, setDownloadMenuPos] = useState(null);
    const downloadTriggerRef = useRef(null);
    const downloadMenuRef = useRef(null);
    const [projects, setProjects] = useState(null);
    const [project, setProject] = useState("");

    const closeDownloadMenu = useCallback((restoreFocus = false) => {
        setDownloadMenuOpen(false);
        if (restoreFocus) {
            downloadTriggerRef.current?.focus({ preventScroll: true });
        }
    }, []);

    const layoutDownloadMenu = useCallback(() => {
        const trigger = downloadTriggerRef.current;
        const menu = downloadMenuRef.current;
        if (!trigger || !menu) return;
        const rect = trigger.getBoundingClientRect();
        const menuWidth = menu.offsetWidth || 128;
        const menuHeight = menu.offsetHeight || 80;
        const gap = 8;
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const spaceBelow = vh - rect.bottom;
        const placeAbove = menuHeight > spaceBelow && rect.top > spaceBelow;
        const left = Math.min(
            Math.max(rect.right - menuWidth, gap),
            vw - gap - menuWidth,
        );
        const top = placeAbove
            ? Math.max(rect.top - menuHeight - 4, gap)
            : Math.min(rect.bottom + 4, vh - menuHeight - gap);
        setDownloadMenuPos({ top, left });
    }, []);

    useEffect(() => {
        if (!downloadMenuOpen) {
            setDownloadMenuPos(null);
            return undefined;
        }
        const onPointerDown = (event) => {
            if (
                downloadTriggerRef.current?.contains(event.target) ||
                downloadMenuRef.current?.contains(event.target)
            ) {
                return;
            }
            closeDownloadMenu(false);
        };
        const onKeyDown = (event) => {
            if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                closeDownloadMenu(true);
            }
        };
        const onScroll = (event) => {
            if (downloadMenuRef.current?.contains(event.target)) return;
            closeDownloadMenu(false);
        };
        const onResize = () => layoutDownloadMenu();
        window.addEventListener("scroll", onScroll, true);
        window.addEventListener("resize", onResize);
        document.addEventListener("pointerdown", onPointerDown);
        document.addEventListener("keydown", onKeyDown);
        return () => {
            window.removeEventListener("scroll", onScroll, true);
            window.removeEventListener("resize", onResize);
            document.removeEventListener("pointerdown", onPointerDown);
            document.removeEventListener("keydown", onKeyDown);
        };
    }, [downloadMenuOpen, closeDownloadMenu, layoutDownloadMenu]);

    useLayoutEffect(() => {
        if (downloadMenuOpen) layoutDownloadMenu();
    }, [downloadMenuOpen, layoutDownloadMenu]);

    useEffect(() => {
        if (status === "ready" && panel.current) {
            scene.current?.parts?.(panel.current, partLabels(t));
        }
    }, [status, t]);

    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        async function init() {
            try {
                const bytes = await api.exportModel(
                    JSON.parse(code),
                    "glb",
                    signal,
                );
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
            if (!isRequestCancelled(err))
                toast.error(t("blog.agentChat.model3d.error"));
        } finally {
            setBusy(false);
        }
    }

    async function download(format) {
        const data =
            format === "glb"
                ? glb.current
                : await api.exportModel(JSON.parse(code), format);
        const url = URL.createObjectURL(
            new Blob([data], {
                type: format === "glb" ? "model/gltf-binary" : "model/stl",
            }),
        );
        const link = document.createElement("a");
        link.href = url;
        link.download = "model." + format;
        link.click();
        window.setTimeout(URL.revokeObjectURL.bind(URL, url), 30000);
    }

    async function chooseProject() {
        setLoadingProjects(true);
        try {
            const options = [];
            for (let page = 1; ; page++) {
                const result = await api.projects(page);
                options.push(
                    ...result.items.map((item) => ({
                        value: String(item.id),
                        label: item.name,
                    })),
                );
                if (!result.hasMore) break;
            }
            if (!options.length) {
                toast.info(t("blog.agentChat.model3d.empty"));
                return;
            }
            setProject("");
            setProjects(options);
        } finally {
            setLoadingProjects(false);
        }
    }

    async function save() {
        const requestId = crypto.randomUUID();
        await api.saveProjectDocument(Number(project), {
            path: "3D/model-" + requestId.slice(0, 8) + ".lyraform.json",
            content: code,
            expectedVersion: 0,
            requestId,
        });
        setProjects(null);
        toast.success(t("blog.agentChat.model3d.saved"));
    }

    return (
        <section className="flex h-full min-h-0 flex-col bg-canvas text-ink">
            <div className="shrink-0 border-b border-border-subtle bg-surface px-4 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
                        <div ref={panel} className="empty:hidden" />
                        {status === "ready" && (
                            <span className="text-caption tabular-nums text-ink-muted">
                                {t("blog.agentChat.model3d.dimensions")} ·{" "}
                                {scene.current?.dimensions}
                            </span>
                        )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                        <button
                            ref={downloadTriggerRef}
                            type="button"
                            className={toolbarBtn}
                            aria-haspopup="menu"
                            aria-expanded={downloadMenuOpen}
                            disabled={busy || !glb.current}
                            onClick={() =>
                                setDownloadMenuOpen((open) => !open)
                            }
                        >
                            <Download size={14} aria-hidden="true" />
                            <span>{t("blog.agentChat.artifactDownload")}</span>
                            <ChevronDown
                                size={13}
                                aria-hidden="true"
                                className={`text-ink-muted transition-transform duration-150 ${
                                    downloadMenuOpen ? "rotate-180" : ""
                                }`}
                            />
                        </button>
                        <button
                            type="button"
                            className={toolbarBtn}
                            disabled={busy || loadingProjects || !glb.current}
                            onClick={() => run(chooseProject)}
                        >
                            <FolderPlus size={14} aria-hidden="true" />
                            <span>{t("blog.agentChat.model3d.project")}</span>
                        </button>
                    </div>
                </div>
            </div>

            <div className="relative min-h-[280px] flex-1 overflow-hidden bg-[#122034] text-white">
                <div className="absolute inset-0" ref={host} />
                {status === "ready" ? (
                    <>
                        <button
                            type="button"
                            className="absolute right-3 top-3 rounded-lg bg-white/10 p-2 transition-colors hover:bg-white/20"
                            title={t("blog.agentChat.model3d.reset")}
                            aria-label={t("blog.agentChat.model3d.reset")}
                            onClick={() => scene.current?.reset()}
                        >
                            <RotateCcw size={16} aria-hidden="true" />
                        </button>
                        <div className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-xs text-white/75">
                            {t("blog.agentChat.model3d.orbit")}
                        </div>
                    </>
                ) : (
                    <div className="absolute inset-0 grid place-content-center gap-3 p-5 text-center text-sm">
                        {status === "loading"
                            ? t("blog.agentChat.model3d.loading")
                            : status === "unsupported"
                              ? t("blog.agentChat.model3d.unsupported")
                              : t("blog.agentChat.model3d.failed")}
                        {status === "failed" && (
                            <button
                                type="button"
                                className="underline"
                                onClick={() => {
                                    setStatus("loading");
                                    refresh((n) => n + 1);
                                }}
                            >
                                {t("blog.agentChat.model3d.retry")}
                            </button>
                        )}
                    </div>
                )}
            </div>

            {typeof document !== "undefined" && downloadMenuOpen
                ? createPortal(
                      <div
                          ref={downloadMenuRef}
                          role="menu"
                          style={
                              downloadMenuPos
                                  ? {
                                        top: downloadMenuPos.top,
                                        left: downloadMenuPos.left,
                                    }
                                  : undefined
                          }
                          className={`fixed z-[var(--z-popover,1100)] min-w-[128px] rounded-menu border border-border bg-surface-elevated p-1 shadow-float ${
                              downloadMenuPos ? "" : "invisible"
                          }`}
                      >
                          {["glb", "stl"].map((fmt) => (
                              <button
                                  key={fmt}
                                  type="button"
                                  role="menuitem"
                                  disabled={busy || !glb.current}
                                  onClick={() => {
                                      closeDownloadMenu(false);
                                      run(() => download(fmt));
                                  }}
                                  className="flex h-8 w-full items-center gap-2 rounded-menu-item px-2.5 text-left text-caption font-normal text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink disabled:pointer-events-none disabled:opacity-45"
                              >
                                  <Download
                                      size={13}
                                      className="shrink-0 text-ink-muted"
                                      aria-hidden="true"
                                  />
                                  <span>{fmt.toUpperCase()}</span>
                              </button>
                          ))}
                      </div>,
                      document.body,
                  )
                : null}

            <Modal
                isOpen={Boolean(projects)}
                onClose={() => {
                    if (!busy) setProjects(null);
                }}
                title={t("blog.agentChat.model3d.project")}
                width="max-w-md"
                height={250}
                footer={
                    <>
                        <Button
                            variant="ghost"
                            size="sm"
                            disabled={busy}
                            onClick={() => setProjects(null)}
                        >
                            {t("blog.agentChat.model3d.cancel")}
                        </Button>
                        <Button
                            variant="ink"
                            size="sm"
                            loading={busy}
                            disabled={!project}
                            onClick={() => run(save)}
                        >
                            {t("blog.agentChat.model3d.save")}
                        </Button>
                    </>
                }
            >
                <FormField label={t("blog.agentChat.model3d.choose")}>
                    <CustomSelect
                        portal
                        options={projects || []}
                        value={project}
                        onChange={setProject}
                        placeholder={t("blog.agentChat.model3d.choose")}
                        disabled={busy}
                    />
                </FormField>
            </Modal>
        </section>
    );
}
