import { useEffect, useRef, useState } from "react";
import {
    BookOpen,
    ChevronDown,
    ChevronRight,
    Folder,
    Plus,
    SquarePen,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import Modal from "@shared/ui/overlays/Modal";
import Button from "@shared/ui/primitives/Button";
import { formInputCls } from "@shared/ui/forms/formStyles";
import { useToast } from "@shared/hooks/useToast";
import { useProjectChats } from "../hooks/useWorkspaceProjects";

const iconButton =
    "grid size-8 shrink-0 place-items-center rounded-lg text-ink-muted hover:bg-surface-hover hover:text-ink";

function ProjectDialog({ projects, moving, onClose, onSaved }) {
    const { t } = useTranslation();
    const toast = useToast();
    const [target, setTarget] = useState("");
    const [name, setName] = useState("");
    const [saving, setSaving] = useState(false);
    const lock = useRef(false);
    const create = !moving || target === "create";
    const valid = create ? name.trim().length > 0 : Boolean(target);
    const save = async (event) => {
        event.preventDefault();
        if (lock.current || !valid) return;
        lock.current = true;
        setSaving(true);
        try {
            const id = create
                ? await projects.create(name.trim())
                : target === "outside"
                  ? null
                  : Number(target);
            if (moving) await projects.move(moving, id);
            onSaved(id);
            toast.success(
                t(
                    moving
                        ? "workspace.projects.moved"
                        : "workspace.projects.created",
                ),
            );
        } catch {
            toast.error(t("workspace.projects.failed"));
        } finally {
            lock.current = false;
            setSaving(false);
        }
    };
    return (
        <Modal
            isOpen
            onClose={() => {
                if (!lock.current) onClose();
            }}
            title={t(
                moving
                    ? "workspace.projects.move"
                    : "workspace.projects.create",
            )}
            width="max-w-md"
            height={moving ? 390 : 270}
        >
            <form className="space-y-4" onSubmit={save}>
                {moving ? (
                    <>
                        <p className="truncate text-caption font-semibold text-ink">
                            {moving.title}
                        </p>
                        <select
                            aria-label={t("workspace.projects.target")}
                            value={target}
                            onChange={(e) => setTarget(e.target.value)}
                            disabled={saving}
                            className={`${formInputCls} rounded-xl`}
                        >
                            <option value="" disabled>
                                {t("workspace.projects.target")}
                            </option>
                            {moving.projectId ? (
                                <option value="outside">
                                    {t("workspace.projects.remove")}
                                </option>
                            ) : null}
                            {projects.items
                                .filter((p) => p.id !== moving.projectId)
                                .map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.name}
                                    </option>
                                ))}
                            <option value="create">
                                {t("workspace.projects.create")}
                            </option>
                        </select>
                    </>
                ) : null}
                {create ? (
                    <input
                        autoFocus
                        aria-label={t("workspace.projects.name")}
                        placeholder={t("workspace.projects.name")}
                        maxLength={80}
                        className={`${formInputCls} rounded-xl`}
                        value={name}
                        disabled={saving}
                        onChange={(e) => setName(e.target.value)}
                    />
                ) : null}
                <p className="text-caption leading-relaxed text-ink-secondary">
                    {t(
                        moving
                            ? "workspace.projects.moveHint"
                            : "workspace.projects.hint",
                    )}
                </p>
                <div className="flex justify-end gap-2">
                    <Button
                        type="button"
                        variant="ghost"
                        disabled={saving}
                        onClick={onClose}
                    >
                        {t("common.cancel")}
                    </Button>
                    <Button
                        type="submit"
                        variant="ink"
                        loading={saving}
                        disabled={!valid}
                    >
                        {t(
                            moving
                                ? "workspace.projects.apply"
                                : "workspace.projects.create",
                        )}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}

export default function WorkspaceProjects({
    projects,
    sessions,
    moving,
    onClose,
    onNew,
    onOpenKnowledge,
    renderSession,
}) {
    const { t } = useTranslation();
    const [expanded, setExpanded] = useState(projects.activeId);
    const [creating, setCreating] = useState(false);
    useEffect(() => {
        if (projects.activeId) setExpanded(projects.activeId);
    }, [projects.activeId]);
    const chats = useProjectChats(expanded, projects.revision);
    const close = () => {
        setCreating(false);
        onClose();
    };
    const rows = new Map(chats.items.map((item) => [item.id, item]));
    for (const item of sessions)
        if (item.projectId === expanded) rows.set(item.id, item);
    const sorted = [...rows.values()].sort(
        (a, b) =>
            Number(b.isPinned) - Number(a.isPinned) ||
            String(b.updatedAt).localeCompare(String(a.updatedAt)) ||
            b.id - a.id,
    );
    return (
        <section className="mb-3">
            <div className="flex items-center justify-between pl-2.5 text-micro font-medium text-ink-faint">
                {t("workspace.projects.title")}
                <button
                    type="button"
                    className={iconButton}
                    aria-label={t("workspace.projects.create")}
                    title={t("workspace.projects.create")}
                    onClick={() => setCreating(true)}
                >
                    <Plus size={15} />
                </button>
            </div>
            {projects.failed ? (
                <button
                    type="button"
                    className="px-3 text-caption text-brand-fg"
                    onClick={projects.refresh}
                >
                    {t("workspace.projects.retry")}
                </button>
            ) : null}
            {projects.items.map((p) => {
                const open = expanded === p.id;
                const Icon = open ? ChevronDown : ChevronRight;
                return (
                    <div key={p.id}>
                        <div
                            className={`flex items-center rounded-xl hover:bg-surface-hover ${projects.activeId === p.id ? "bg-brand-soft text-brand-fg" : "text-ink"}`}
                        >
                            <button
                                type="button"
                                className="flex min-h-10 min-w-0 flex-1 items-center gap-2 px-2 text-caption"
                                aria-expanded={open}
                                onClick={() => setExpanded(open ? null : p.id)}
                            >
                                <Icon size={13} className="shrink-0" />
                                <Folder size={15} className="shrink-0" />
                                <span className="truncate">{p.name}</span>
                            </button>
                            {onOpenKnowledge ? (
                                <button
                                    type="button"
                                    className={iconButton}
                                    title={t("workspace.projects.kb.openIn", {
                                        name: p.name,
                                    })}
                                    aria-label={t("workspace.projects.kb.openIn", {
                                        name: p.name,
                                    })}
                                    onClick={() =>
                                        onOpenKnowledge({
                                            projectId: p.id,
                                            projectName: p.name,
                                        })
                                    }
                                >
                                    <BookOpen size={14} />
                                </button>
                            ) : null}
                            <button
                                type="button"
                                className={iconButton}
                                title={t("workspace.projects.newChat")}
                                aria-label={t("workspace.projects.newIn", {
                                    name: p.name,
                                })}
                                onClick={() => onNew(p.id)}
                            >
                                <SquarePen size={14} />
                            </button>
                        </div>
                        {open ? (
                            <div className="ml-3 border-l border-border-subtle pl-1">
                                {sorted.map(renderSession)}
                                {chats.loading ? (
                                    <p
                                        role="status"
                                        className="px-3 py-2 text-micro text-ink-muted"
                                    >
                                        {t("workspace.projects.loading")}
                                    </p>
                                ) : chats.failed || chats.hasMore ? (
                                    <button
                                        type="button"
                                        className="px-3 py-2 text-caption text-brand-fg"
                                        onClick={chats.more}
                                    >
                                        {t(
                                            chats.failed
                                                ? "workspace.projects.retry"
                                                : "workspace.projects.more",
                                        )}
                                    </button>
                                ) : !sorted.length ? (
                                    <p className="px-3 py-2 text-micro text-ink-faint">
                                        {t("workspace.projects.empty")}
                                    </p>
                                ) : null}
                            </div>
                        ) : null}
                    </div>
                );
            })}
            {creating || moving ? (
                <ProjectDialog
                    projects={projects}
                    moving={moving}
                    onClose={close}
                    onSaved={(id) => {
                        setExpanded(id);
                        close();
                    }}
                />
            ) : null}
        </section>
    );
}
