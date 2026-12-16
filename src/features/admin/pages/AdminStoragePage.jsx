import { useToast } from "@shared/hooks/useToast";
import { storageErrorMessage } from "../utils/storageError";
import { Link } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "@shared/ui/primitives/Button";
import LoadingSpinner from "@shared/ui/feedback/LoadingSpinner";
import DataTable from "@shared/ui/data-display/DataTable";
import Modal from "@shared/ui/overlays/Modal";
import ConfirmModal from "@shared/ui/overlays/ConfirmModal";
import FormField from "@shared/ui/forms/FormField";
import CustomSelect from "@shared/ui/forms/CustomSelect";
import { formInputCls } from "@shared/ui/forms/formStyles";
import { storageService } from "../services/storageService";

const tabs = ["spaces", "rules", "files", "directories", "audit"];
const emptySpace = { id: "", name: "", provider: "aliyun_oss", region: "", bucket: "", endpoint: "", download_endpoint: "" };
const emptyRule = { purpose: "", name: "", space_id: "", prefix: "agent/documents/{owner}/{yyyy}/{mm}", max_bytes: 20971520, extensions: "pdf,docx", enabled: true };

/** Storage configuration is write-only for credentials; rules never rewrite historical locations. */
export default function AdminStoragePage() {
    const { t } = useTranslation();
    const toast = useToast();
    const feedback = useRef({ t, toast });
    useEffect(() => { feedback.current = { t, toast }; }, [t, toast]);
    const [tab, setTab] = useState("spaces");
    const [spaces, setSpaces] = useState([]);
    const [profiles, setProfiles] = useState([]);
    const [status, setStatus] = useState(null);
    const [rows, setRows] = useState([]);
    const [rowsTab, setRowsTab] = useState("");
    const [page, setPage] = useState(1);
    const [total, setTotal] = useState(0);
    const [space, setSpace] = useState("");
    const [prefix, setPrefix] = useState("");
    const [query, setQuery] = useState("");
    const [marker, setMarker] = useState("");
    const [nextMarker, setNextMarker] = useState("");
    const [initial, setInitial] = useState(true);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [revision, setRevision] = useState(0);
    const [editor, setEditor] = useState(null);
    const [remove, setRemove] = useState(null);
    const [download, setDownload] = useState(null);
    const [directory, setDirectory] = useState(null);
    const [pending, setPending] = useState("");
    const lock = useRef(false);
    const lifetime = useRef(null);

    useEffect(() => {
        const controller = new AbortController(); lifetime.current = controller;
        return () => controller.abort();
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        const config = { signal: controller.signal, _silent: true };
        setLoading(true); setError(""); setRows([]);
        async function load() {
            const spacesPromise = storageService.list("spaces", undefined, config);
            const resource = tab === "directories" ? (space ? "spaces/" + encodeURIComponent(space) + "/objects" : null) : tab;
            const dataPromise = resource && tab !== "spaces" ? storageService.list(resource, { space, prefix: query, page, marker }, config) : null;
            const profilesPromise = tab === "spaces" ? storageService.list("credentials", undefined, config) : null;
            const [loadedSpaces, data, loadedStatus, loadedProfiles] = await Promise.all([spacesPromise, dataPromise, storageService.list("status", undefined, config), profilesPromise]);
            if (controller.signal.aborted) return;
            setSpaces(loadedSpaces);
            setStatus(loadedStatus);
            if (loadedProfiles) setProfiles(loadedProfiles);
            if (tab === "directories") {
                setRows(data ? [...data.directories.map(key => ({ id: key, object_key: key, directory: true })),
                    ...data.objects.map(item => ({ id: item.objectKey, object_key: item.objectKey, size: item.size }))] : []);
                setNextMarker(data?.nextMarker || "");
            } else setRows(tab === "spaces" ? loadedSpaces : tab === "files" ? data.items : data);
            setTotal(tab === "files" ? data.total : 0);
            setRowsTab(tab);
        }
        load().catch(cause => { if (!controller.signal.aborted) {
            const message = storageErrorMessage(cause, feedback.current.t);
            setError(message); feedback.current.toast.error(message);
        } })
            .finally(() => { if (!controller.signal.aborted) { setLoading(false); setInitial(false); setRowsTab(tab); } });
        return () => controller.abort();
    }, [tab, space, query, page, marker, revision]);

    async function action(key, work) {
        if (lock.current) return;
        lock.current = true; setPending(key); setError(""); setNotice("");
        const signal = lifetime.current.signal;
        try {
            await work({ signal, _silent: true });
            if (!signal.aborted) { setNotice("success"); setRevision(value => value + 1); }
        } catch (cause) { if (!signal.aborted) {
            const message = storageErrorMessage(cause, t); setError(message); toast.error(message);
        } }
        finally { lock.current = false; if (!signal.aborted) setPending(""); }
    }

    function edit(kind, row) {
        setNotice("");
        const endpoint = value => value && !value.includes("://") ? "https://" + value : value || "";
        setEditor({ kind, existing: !!row, values: kind === "spaces" ? { ...emptySpace, ...row, endpoint: endpoint(row?.endpoint), download_endpoint: endpoint(row?.download_endpoint),
            credential_id: row?.credential_id || (row?.credentialSource === "inline" ? "@inline" : ""),
        } : {
            ...emptyRule, space_id: spaces[0]?.id || "", ...row, extensions: row ? row.extensions.join(",") : emptyRule.extensions,
        } });
    }

    function save(event) {
        event.preventDefault();
        if (!editor) return;
        const { kind, values } = editor;
        const provider = values.provider || "aliyun_oss";
        const payload = kind === "spaces" ? (provider === "local_disk" ? {
            provider: "local_disk",
            name: values.name,
            region: values.region || "local",
            bucket: values.bucket,
            endpoint: values.download_endpoint,
            download_endpoint: values.download_endpoint,
        } : {
            provider: "aliyun_oss",
            name: values.name, region: values.region, bucket: values.bucket, endpoint: values.endpoint, download_endpoint: values.download_endpoint,
            ...(values.credential_id !== "@inline" && { credential_id: values.credential_id || null }),
        }) : { ...values, max_bytes: Number(values.max_bytes), extensions: values.extensions.split(",").map(value => value.trim().toLowerCase()).filter(Boolean) };
        action("save", async config => {
            await storageService.save(kind, kind === "rules" ? values.purpose : values.id, payload, config);
            if (!config.signal.aborted) setEditor(null);
        });
    }

    function field(key, type = "text", disabled = false) {
        return <FormField key={key} label={t("storage." + key)} htmlFor={"storage-" + key}>
            <input id={"storage-" + key} className={formInputCls} type={type} value={editor.values[key]}
                required autoComplete={type === "password" ? "new-password" : "off"}
                disabled={disabled || !!pending} onChange={event => setEditor(current => ({ ...current, values: { ...current.values, [key]: event.target.value } }))} />
        </FormField>;
    }

    const actions = row => <div className="flex items-center gap-2">
        {["spaces", "rules"].includes(tab) && <Button size="sm" variant="ghost" disabled={!!pending} onClick={() => edit(tab, row)}>{t("storage.edit")}</Button>}
        {tab === "spaces" && <Button size="sm" variant="ghost" loading={pending === "test:" + row.id} disabled={!!pending}
            onClick={() => action("test:" + row.id, config => storageService.test(row.id, config))}>{t("storage.test")}</Button>}
        {tab === "files" && row.status === "ready" && <Button size="sm" variant="ghost" disabled={!!pending} loading={pending === "download:" + row.id}
            onClick={() => action("download:" + row.id, async config => {
                const file = await storageService.download(row.id, config);
                if (!config.signal.aborted && /^https:\/\//.test(file.url)) setDownload(file);
            })}>{t("storage.download")}</Button>}
        {tab === "files" && ["ready", "deleting"].includes(row.status) && <Button size="sm" variant="danger" disabled={!!pending} onClick={() => setRemove(row)}>{t("storage.delete")}</Button>}
        {tab === "files" && row.status === "pending" && <Button size="sm" variant="ghost" disabled={!!pending} loading={pending === "reconcile:" + row.id}
            onClick={() => action("reconcile:" + row.id, config => storageService.reconcile(row.id, config))}>{t("storage.reconcile")}</Button>}
    </div>;
    let columns;
    if (tab === "spaces") columns = ["id", "name", "provider", "region", "bucket", "endpoint", "credential_id"].map(key => ({ key, title: t("storage." + key),
        render: row => <span className="break-all">{key === "provider"
            ? t("storage.providers." + (row.provider === "local_disk" ? "local_disk" : "aliyun_oss"))
            : key !== "credential_id" ? row[key]
            : row.provider === "local_disk" ? t("storage.localNoCredential")
            : row.credential_id ? profiles.find(item => item.id === row.credential_id)?.name || row.credential_id
                : t(row.credentialSource === "inline" ? "storage.inlineCredential" : "storage.useDefault")}</span> }));
    else if (tab === "rules") columns = ["purpose", "name", "space_id", "prefix", "max_bytes", "extensions", "enabled"].map(key => ({ key, title: t("storage." + key),
        render: row => <span className="break-all">{key === "extensions" ? row.extensions.join(", ") : key === "enabled" ? t(row.enabled ? "storage.yes" : "storage.no") : key === "name" ? row.name || row.purpose : row[key]}</span> }));
    else if (tab === "audit") columns = ["created_at", "actor", "action", "target"].map(key => ({ key, title: t("storage." + key) }));
    else columns = ["object_key", ...(tab === "files" ? ["name", "owner", "purpose", "status"] : []), "size"].map(key => ({ key, title: t("storage." + key),
        render: row => key === "object_key" && row.directory ? <Button variant="ghost" onClick={() => navigatePrefix(row.object_key)}>{row.object_key}</Button>
            : key === "status" ? t("storage.state." + row.status) : <span className="break-all">{row[key]}</span> }));
    if (tab !== "audit" && tab !== "directories") columns.push({ key: "actions", title: t("storage.actions"), sticky: "right", render: actions });

    function navigatePrefix(value) {
        setPrefix(value); setQuery(value); setPage(1); setMarker("");
    }

    function switchView(nextTab) {
        if (nextTab === tab) return;
        if (nextTab === "directories" && !spaces.some(item => item.id === space)) {
            setSpace((spaces.find(item => item.hasCredentials) || spaces[0])?.id || "");
        }
        setTab(nextTab);
        navigatePrefix(""); setNotice("");
    }

    const pathParts = query ? query.replace(/\/$/, "").split("/") : [];
    const breadcrumbs = [
        { label: spaces.find(item => item.id === space)?.name || space, prefix: "" },
        ...pathParts.map((part, index) => ({
            label: part || "/",
            prefix: index === pathParts.length - 1 ? query : pathParts.slice(0, index + 1).join("/") + "/",
        })),
    ];

    if (initial) return <LoadingSpinner fullScreen />;
    return <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden p-4 sm:p-6">
        <div className="shrink-0 space-y-3 pb-4">
            <div className="text-title font-semibold text-ink">{t("storage.title")}</div>
            <div className="text-caption text-ink-secondary">{t("storage.description")}</div>
            <Link to="/admin/cloud-credentials" className="mr-4 inline-block text-caption text-ink-secondary underline underline-offset-4">{t("cloudCredentials.manage")}</Link>
            <Link to="/admin/storage-compatibility" className="inline-block text-caption text-ink-secondary underline underline-offset-4">{t("admin.settings.titles.storage")}</Link>
            <div className="flex flex-wrap gap-4 text-caption">
                <Link to="/admin/services?view=config&owner=shared" className="underline underline-offset-4">{t("storage.configureGlobal")}</Link>
                <Link to="/admin/services?view=config&owner=agent" className="underline underline-offset-4">{t("storage.configureAdmin")}</Link>
            </div>
            {status && <div className="text-caption text-ink-secondary">{t(status.enabled ? "storage.writesEnabled" : "storage.writesDisabled")}</div>}
            <div className="flex flex-wrap gap-2" role="tablist" aria-label={t("storage.title")}>
                {tabs.map(value => <Button key={value} role="tab" aria-selected={tab === value} variant={tab === value ? "primary" : "ghost"}
                    onClick={() => switchView(value)}>{t("storage." + value)}</Button>)}
            </div>
            <div className="flex flex-wrap items-end gap-3">
                {["spaces", "rules"].includes(tab) && <Button disabled={!!pending} onClick={() => edit(tab)}>{t("storage.add")}</Button>}
                {(tab === "files" || tab === "directories") && <>
                    <FormField label={t("storage.space_id")}><CustomSelect value={space} options={[{ value: "", label: t("storage.chooseSpace") }, ...spaces.map(item => ({ value: item.id, label: item.name }))]}
                        onChange={value => { setSpace(value); navigatePrefix(""); }} /></FormField>
                    <form onSubmit={event => { event.preventDefault(); navigatePrefix(prefix); }} className="flex items-end gap-2">
                        <FormField label={t("storage.prefix")} htmlFor="storage-search"><input id="storage-search" className={formInputCls} value={prefix} onChange={event => setPrefix(event.target.value)} /></FormField>
                        <Button type="submit">{t("storage.search")}</Button>
                    </form>
                </>}
                <Button variant="ghost" loading={loading} onClick={() => setRevision(value => value + 1)}>{t("storage.refresh")}</Button>
                {tab === "directories" && !loading && !error && nextMarker && <Button onClick={() => setMarker(nextMarker)}>{t("storage.next")}</Button>}
                {tab === "directories" && <><Button disabled={!space || !!pending} onClick={() => setDirectory({ deleting: false, prefix })}>{t("storage.createDirectory")}</Button>
                    <Button variant="danger" disabled={!space || !query || !!pending} onClick={() => setDirectory({ deleting: true, prefix: query })}>{t("storage.deleteDirectory")}</Button></>}
            </div>
            {tab === "directories" && space && <nav aria-label={t("storage.directories")}>
                <ol className="flex flex-wrap items-center gap-1 text-caption">
                    {breadcrumbs.map((crumb, index) => <li key={crumb.prefix} className="flex min-w-0 items-center gap-1">
                        {index > 0 && <span aria-hidden="true" className="text-ink-secondary">/</span>}
                        {index === breadcrumbs.length - 1
                            ? <span aria-current="location" className="break-all font-medium text-ink">{crumb.label}</span>
                            : <Button size="sm" variant="ghost" onClick={() => navigatePrefix(crumb.prefix)}>{crumb.label}</Button>}
                    </li>)}
                </ol>
            </nav>}
            {tab === "directories" && <div className="text-caption text-ink-secondary">{t("storage.directoryHint")}</div>}
            {error && <div role="alert" className="text-danger-fg">{error}</div>}
            {notice && <div role="status" className="text-ink-secondary">{t("storage." + notice)}</div>}
        </div>
        <div className="min-h-0 flex-1"><DataTable columns={columns} rows={rowsTab === tab ? rows : []} rowKey={row => row.id || row.purpose} loading={loading || rowsTab !== tab}
            emptyTitle={t("storage.empty")} minWidth="850px" paginationDisabled={tab !== "files"}
            page={page} pageSize={50} total={total} onPageChange={setPage} /></div>
        <Modal isOpen={!!editor} onClose={() => { if (!lock.current) setEditor(null); }} title={t(editor?.kind === "spaces" ? "storage.spaceEditor" : "storage.ruleEditor")}
            width="max-w-2xl" height={640} hideCloseButton={!!pending} closeOnOutsideClick={!pending}
            footer={<div className="flex justify-end gap-2"><Button variant="ghost" disabled={!!pending} onClick={() => setEditor(null)}>{t("storage.cancel")}</Button>
                <Button type="submit" form="storage-editor-form" loading={pending === "save"}>{t("storage.save")}</Button></div>}>
            {editor && <form id="storage-editor-form" onSubmit={save} className="space-y-4">
                <div className="text-caption text-ink-secondary">{t(editor.kind === "rules" ? "storage.ruleHint" : "storage.credentialsHint")}</div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {editor.kind === "spaces" ? <>
                        {!editor.existing ? (
                            <FormField label={t("storage.provider")}>
                                <CustomSelect value={editor.values.provider || "aliyun_oss"} disabled={!!pending}
                                    options={[
                                        { value: "aliyun_oss", label: t("storage.providers.aliyun_oss") },
                                        { value: "local_disk", label: t("storage.providers.local_disk") },
                                    ]}
                                    onChange={value => setEditor(current => ({
                                        ...current,
                                        values: {
                                            ...current.values,
                                            provider: value,
                                            ...(value === "local_disk" ? { region: "local", credential_id: "" } : { region: current.values.region === "local" ? "" : current.values.region }),
                                        },
                                    }))} />
                            </FormField>
                        ) : (
                            <FormField label={t("storage.provider")}>
                                <input className={formInputCls} value={t("storage.providers." + (editor.values.provider === "local_disk" ? "local_disk" : "aliyun_oss"))} disabled />
                            </FormField>
                        )}
                        {field("id", "text", editor.existing)}{field("name")}
                        {field("region", "text", editor.existing || editor.values.provider === "local_disk")}
                        {field("bucket", "text", editor.existing)}
                        {editor.values.provider !== "local_disk" && field("endpoint", "url")}
                        {field("download_endpoint", "url")}
                        {editor.values.provider !== "local_disk" && (
                            <FormField label={t("storage.credential_id")}><CustomSelect value={editor.values.credential_id} disabled={!!pending}
                                options={[{ value: "", label: t("storage.useDefault") },
                                    ...(editor.values.credentialSource === "inline" ? [{ value: "@inline", label: t("storage.inlineCredential") }] : []),
                                    ...profiles.map(item => ({ value: item.id, label: item.name }))]}
                                onChange={value => setEditor(current => ({ ...current, values: { ...current.values, credential_id: value } }))} /></FormField>
                        )}
                    </> : <>
                        {field("purpose", "text", editor.existing)}
                        {field("name")}
                        <FormField label={t("storage.space_id")}><CustomSelect value={editor.values.space_id} disabled={!!pending}
                            options={spaces.map(item => ({ value: item.id, label: item.name }))} onChange={value => setEditor(current => ({ ...current, values: { ...current.values, space_id: value } }))} /></FormField>
                        {field("prefix")}{field("max_bytes", "number")}{field("extensions")}
                        <FormField label={t("storage.enabled")}><CustomSelect value={editor.values.enabled ? "yes" : "no"} disabled={!!pending}
                            options={[{ value: "yes", label: t("storage.yes") }, { value: "no", label: t("storage.no") }]}
                            onChange={value => setEditor(current => ({ ...current, values: { ...current.values, enabled: value === "yes" } }))} /></FormField>
                    </>}
                </div>
                {error && <div role="alert" className="text-danger-fg">{error}</div>}
            </form>}
        </Modal>
        <ConfirmModal isOpen={!!remove} onClose={() => { if (!lock.current) setRemove(null); }} title={t("storage.delete")}
            message={t("storage.deleteHint", { name: remove?.name })} confirming={pending === "delete"} onConfirm={() => action("delete", async config => {
                await storageService.remove(remove.id, config); if (!config.signal.aborted) setRemove(null);
            })} />
        <Modal isOpen={!!download} onClose={() => setDownload(null)} title={t("storage.download")} height={240}>
            {download && <a href={download.url} target="_blank" rel="noreferrer" className="break-all text-brand underline">{t("storage.openDownload", { name: download.name })}</a>}
        </Modal>
        <Modal isOpen={!!directory} onClose={() => { if (!lock.current) setDirectory(null); }} title={t(directory?.deleting ? "storage.deleteDirectory" : "storage.createDirectory")}
            height={340} hideCloseButton={!!pending} closeOnOutsideClick={!pending}
            footer={<Button type="submit" form="storage-directory-form" loading={pending === "directory"} variant={directory?.deleting ? "danger" : "primary"}>{t(directory?.deleting ? "storage.deleteDirectory" : "storage.createDirectory")}</Button>}>
            {directory && <form id="storage-directory-form" className="space-y-4" onSubmit={event => {
                event.preventDefault(); action("directory", async config => {
                    await (directory.deleting ? storageService.removeDirectory : storageService.createDirectory)(space, directory.prefix, config);
                    if (!config.signal.aborted) setDirectory(null);
                });
            }}><div className="text-caption text-ink-secondary">{t("storage.emptyDirectoryHint")}</div>
                <FormField label={t("storage.prefix")} htmlFor="directory-prefix"><input id="directory-prefix" className={formInputCls} required disabled={!!pending || directory.deleting}
                    value={directory.prefix} onChange={event => setDirectory(current => ({ ...current, prefix: event.target.value }))} /></FormField>
                {error && <div role="alert" className="text-danger-fg">{error}</div>}
            </form>}
        </Modal>
    </div>;
}
