import { useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
    Bot, BookOpen, File, FileCode2, FileText, Image, PanelRightClose,
    PanelRightOpen, Pin, PinOff, Presentation, X,
} from "lucide-react";

const icons = {
    image: Image, file: File, artifact: FileCode2, post: FileText, subagent: Bot,
    presentation: Presentation, article: FileText, knowledge: BookOpen,
};
const actionClass = "grid size-8 shrink-0 place-items-center rounded-control text-ink-muted hover:bg-surface-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-40";

function tabTitle(tab, articleTitle, projectName, t) {
    if (tab.kind === "presentation") return tab.title || t("presentation.title");
    if (tab.kind === "article") return articleTitle || t("blog.agent.article");
    if (tab.kind === "knowledge") return projectName || t("workspace.projects.kb.panelTitle");
    if (tab.kind === "subagent") return t("blog.agentChat.subagent.panelTab");
    return tab.value.title || tab.value.name || t("blog.preview");
}

function Action({ label, icon: Icon, ...props }) {
    return <button type="button" className={actionClass} aria-label={label} title={label} {...props}>
        <Icon size={16} aria-hidden="true" />
    </button>;
}

export function RestoreWorkspacePanel({ workspace }) {
    const { t } = useTranslation();
    if (!workspace.collapsed || !workspace.activeTab) return null;
    return <button type="button" className="flex max-w-full items-center gap-1.5 rounded-control px-2 py-1.5 text-caption text-ink-secondary hover:bg-surface-hover"
        onClick={workspace.togglePanel}>
        <PanelRightOpen size={16} aria-hidden="true" />
        {t("workspaceTabs.restore", { count: workspace.tabs.length })}
    </button>;
}

export default function WorkspacePanelTabs({ workspace, articleTitle, projectName, protectedTab, onClose }) {
    const { t } = useTranslation();
    const { tabs, activeTab, selectTab, togglePanel, togglePin } = workspace;
    const strip = useRef(null);
    const key = activeTab?.key;
    useLayoutEffect(() => {
        strip.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    }, [key, tabs.length, activeTab?.title]);
    const move = (event, index, tab) => {
        const next = { ArrowRight: (index + 1) % tabs.length, ArrowLeft: (index + tabs.length - 1) % tabs.length,
            Home: 0, End: tabs.length - 1 }[event.key];
        if (event.key === "Delete") {
            event.preventDefault();
            if (!protectedTab(tab)) onClose(tab);
        } else if (next != null) {
            event.preventDefault();
            selectTab(tabs[next].key);
        } else return;
        requestAnimationFrame(() => strip.current?.querySelector('[aria-selected="true"]')?.focus());
    };
    const pinLabel = t(activeTab.pinned ? "workspaceTabs.unpin" : "workspaceTabs.pin");
    return <div className="flex min-w-0 shrink-0 items-center gap-1 border-b border-border bg-surface px-2 py-1">
        <div ref={strip} role="tablist" aria-label={t("workspaceTabs.label")}
            className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto overscroll-contain [scrollbar-width:thin]">
            {tabs.map((tab, index) => {
                const Icon = icons[tab.kind];
                const selected = tab.key === key;
                const title = tabTitle(tab, articleTitle, projectName, t);
                const locked = protectedTab(tab);
                return <div key={tab.key} role="presentation"
                    className={`group/tab flex min-w-0 max-w-48 shrink-0 items-center rounded-control border ${selected ? "border-border bg-canvas text-ink shadow-subtle" : "border-transparent text-ink-muted hover:bg-surface-hover hover:text-ink"}`}>
                    <button type="button" role="tab" aria-selected={selected} tabIndex={selected ? 0 : -1}
                        aria-controls={selected ? "agent-workspace-panel" : undefined}
                        aria-description={t(locked ? "workspaceTabs.unsaved" : tab.pinned ? "workspaceTabs.pinned" : "workspaceTabs.temporary")}
                        title={title} className="flex min-w-0 items-center gap-1.5 rounded-control px-2.5 py-2 text-caption focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
                        onClick={() => selectTab(tab.key)} onKeyDown={event => move(event, index, tab)}
                        onDoubleClick={() => { if (!tab.pinned) togglePin(tab.key); }}
                        onAuxClick={event => { if (event.button === 1 && !locked) onClose(tab); }}>
                        <Icon size={15} className="shrink-0" aria-hidden="true" />
                        <span className={tab.pinned ? "truncate" : "truncate italic"}>{title}</span>
                        {locked ? <span title={t("workspaceTabs.unsaved")} className="size-1.5 shrink-0 rounded-full bg-accent" />
                            : tab.pinned ? <Pin size={12} className="shrink-0 text-ink-faint" aria-hidden="true" /> : null}
                    </button>
                    {!locked && !selected && <button type="button" tabIndex={-1}
                        className="mr-1 grid size-6 shrink-0 place-items-center rounded-control text-ink-muted hover:bg-canvas hover:text-ink"
                        aria-label={t("workspaceTabs.close", { title })} onClick={() => onClose(tab)}>
                        <X size={14} aria-hidden="true" />
                    </button>}
                </div>;
            })}
        </div>
        {activeTab.value && <Action label={pinLabel} icon={activeTab.pinned ? PinOff : Pin} onClick={() => togglePin(key)} />}
        <Action label={t("workspaceTabs.collapse")} icon={PanelRightClose} onClick={togglePanel} />
    </div>;
}
