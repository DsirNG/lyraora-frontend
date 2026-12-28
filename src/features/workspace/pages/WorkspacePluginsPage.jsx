import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    Blocks,
    Brain,
    Check,
    CircleCheck,
    CircleX,
    Pencil,
    PlugZap,
    Plus,
    RefreshCw,
    Search,
    Server,
    Trash2,
    Wifi,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import { isRequestCancelled } from "@api";
import { useToast } from "@shared/hooks/useToast";
import {
    agentPluginService,
    PluginDetail,
    PluginGallery,
    getPluginName,
    isPluginOAuthCallback,
    usePluginOAuthCallback,
} from "@features/agent";
import Button from "@shared/ui/primitives/Button";
import PageSkeleton from "@shared/ui/feedback/PageSkeleton";
import Drawer from "@shared/ui/overlays/Drawer";
import ConfirmModal from "@shared/ui/overlays/ConfirmModal";
import SegmentedTabs from "@shared/ui/navigation/SegmentedTabs";
import FormField from "@shared/ui/forms/FormField";
import CustomSelect from "@shared/ui/forms/CustomSelect";
import { formInputCls, formInputSmCls } from "@shared/ui/forms/formStyles";

const emptyForm = {
    serverKey: "",
    displayName: "",
    endpointUrl: "",
    headers: "",
    enabled: true,
};

const emptySkillForm = {
    skillKey: "",
    name: "",
    description: "",
    instructions: "",
    toolNames: [],
};

const emptyMemoryForm = {
    memoryKey: "",
    kind: "PREFERENCE",
    content: "",
    tags: "",
};

const MEMORY_KIND_I18N = {
    PROFILE: "workspace.pluginsPage.kindProfile",
    PREFERENCE: "workspace.pluginsPage.kindPreference",
    LESSON: "workspace.pluginsPage.kindLesson",
    FACT: "workspace.pluginsPage.kindFact",
    PROJECT: "workspace.pluginsPage.kindProject",
};

const getPluginRows = (skills, servers, memories) => [
    ...skills.map((skill) => ({
        id: `skill:${skill.id > 0 ? skill.id : skill.skillKey}`,
        rawId: skill.id,
        name: skill.name || skill.skillKey,
        key: skill.skillKey,
        description: skill.description || "",
        source: skill.source,
        type: "skill",
        icon: Blocks,
    })),
    ...servers.map((server) => ({
        id: `mcp:${server.id ?? server.serverKey}`,
        rawId: server.id,
        name: server.displayName || server.serverKey,
        key: server.serverKey,
        description: server.lastError || `${server.tools?.length || 0} tools`,
        type: "mcp",
        status: server.lastStatus,
        icon: Server,
    })),
    ...memories.map((memory) => ({
        id: `memory:${memory.memoryKey}`,
        rawId: memory.id,
        name: memory.memoryKey,
        key: memory.memoryKey,
        kind: memory.kind || "FACT",
        tags: memory.tags || "",
        description: memory.content || "",
        type: "memory",
        icon: Brain,
    })),
];

let pluginsPageCache = null;

const getInitialPluginsCache = () =>
    import.meta.env.MODE === "test" ? null : pluginsPageCache;

const WorkspacePluginsPage = () => {
    const { t } = useTranslation();
    const toast = useToast();
    const toastRef = useRef(toast);
    toastRef.current = toast;
    const [searchParams, setSearchParams] = useSearchParams();
    const navigate = useNavigate();
    const initialCache = getInitialPluginsCache();
    const [catalog, setCatalog] = useState(() => initialCache?.catalog || []);
    const [selectedKey, setSelectedKey] = useState(null);
    const [skills, setSkills] = useState(() => initialCache?.skills || []);
    const [servers, setServers] = useState(() => initialCache?.servers || []);
    const [memories, setMemories] = useState(
        () => initialCache?.memories || [],
    );
    const [query, setQuery] = useState("");
    const [activeTab, setActiveTab] = useState("catalog");
    const [loading, setLoading] = useState(() => !initialCache);
    const [refreshing, setRefreshing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [formOpen, setFormOpen] = useState(false);
    const [form, setForm] = useState(emptyForm);
    const [editingServer, setEditingServer] = useState(null);
    const [skillFormOpen, setSkillFormOpen] = useState(false);
    const [skillForm, setSkillForm] = useState(emptySkillForm);
    const [toolOptions, setToolOptions] = useState([]);
    const [memoryFormOpen, setMemoryFormOpen] = useState(false);
    const [memoryForm, setMemoryForm] = useState(emptyMemoryForm);
    const [editingMemory, setEditingMemory] = useState(null);
    const [pendingRemove, setPendingRemove] = useState(null);
    const [removing, setRemoving] = useState(false);
    const [testingId, setTestingId] = useState(null);
    const loadRequestRef = useRef(0);

    const loadPlugins = useCallback(async () => {
        const requestId = ++loadRequestRef.current;
        const hasWarmCache = Boolean(getInitialPluginsCache());
        if (!hasWarmCache) setLoading(true);
        setRefreshing(true);

        const nextSnapshot = {
            catalog: getInitialPluginsCache()?.catalog || [],
            skills: getInitialPluginsCache()?.skills || [],
            servers: getInitialPluginsCache()?.servers || [],
            memories: getInitialPluginsCache()?.memories || [],
        };

        const commitCache = () => {
            if (import.meta.env.MODE !== "test") {
                pluginsPageCache = { ...nextSnapshot };
            }
        };

        const catalogPromise = agentPluginService.listCatalog().then((value) => {
            if (requestId !== loadRequestRef.current) return value;
            const list = Array.isArray(value) ? value : [];
            nextSnapshot.catalog = list;
            setCatalog(list);
            setLoading(false);
            commitCache();
            return value;
        });
        const skillsPromise = agentPluginService.listSkills().then((value) => {
            if (requestId !== loadRequestRef.current) return value;
            const list = Array.isArray(value) ? value : [];
            nextSnapshot.skills = list;
            setSkills(list);
            commitCache();
            return value;
        });
        const serversPromise = agentPluginService
            .listMcpServers()
            .then((value) => {
                if (requestId !== loadRequestRef.current) return value;
                const list = Array.isArray(value) ? value : [];
                nextSnapshot.servers = list;
                setServers(list);
                commitCache();
                return value;
            });
        const memoriesPromise = agentPluginService
            .listMemories()
            .then((value) => {
                if (requestId !== loadRequestRef.current) return value;
                const list = Array.isArray(value) ? value : [];
                nextSnapshot.memories = list;
                setMemories(list);
                commitCache();
                return value;
            });

        const [skillsResult, serversResult, memoriesResult, catalogResult] =
            await Promise.allSettled([
                skillsPromise,
                serversPromise,
                memoriesPromise,
                catalogPromise,
            ]);
        if (requestId !== loadRequestRef.current) return;
        const failureMessage = (result, fallbackKey) => {
            if (
                result.status !== "rejected" ||
                isRequestCancelled(result.reason)
            ) {
                return null;
            }
            return result.reason?.message || t(fallbackKey);
        };
        const failures = [
            failureMessage(skillsResult, "workspace.pluginsPage.skillsLoadFailed"),
            failureMessage(
                serversResult,
                "workspace.pluginsPage.serversLoadFailed",
            ),
            failureMessage(
                memoriesResult,
                "workspace.pluginsPage.memoriesLoadFailed",
            ),
            failureMessage(
                catalogResult,
                "workspace.pluginsPage.catalog.loadFailed",
            ),
        ].filter(Boolean);
        if (failures.length) toastRef.current.error(failures.join("；"));
        setLoading(false);
        setRefreshing(false);
    }, [t]);

    useEffect(() => {
        loadPlugins();
        return () => {
            loadRequestRef.current += 1;
        };
    }, [loadPlugins]);

    const probeServer = useCallback(
        async (server) => {
            if (!server?.id || testingId) return;
            setTestingId(server.id);
            try {
                const updated = await agentPluginService.probeMcpServer(
                    server.id,
                );
                setServers((current) =>
                    current.map((item) =>
                        item.id === updated?.id ? updated : item,
                    ),
                );
                if (
                    updated?.lastError &&
                    /OAuth|认证请求头无法解密/.test(updated.lastError)
                ) {
                    try {
                        const authorization =
                            await agentPluginService.startMcpOAuth(server.id);
                        if (authorization?.authorizationUrl) {
                            window.location.assign(
                                authorization.authorizationUrl,
                            );
                        } else {
                            toastRef.current.error(
                                t("workspace.pluginsPage.oauthUnavailable"),
                            );
                        }
                    } catch (oauthStartError) {
                        toastRef.current.error(
                            oauthStartError.status === 404
                                ? t("workspace.pluginsPage.oauthUnavailable")
                                : oauthStartError.message ||
                                      t("workspace.pluginsPage.oauthFailed"),
                        );
                    }
                }
            } catch (probeError) {
                if (!isRequestCancelled(probeError)) {
                    toastRef.current.error(
                        probeError.message ||
                            t("workspace.pluginsPage.testFailed"),
                    );
                }
            } finally {
                setTestingId(null);
            }
        },
        [t, testingId],
    );

    useEffect(() => {
        if (isPluginOAuthCallback(searchParams)) return undefined;
        const state = searchParams.get("state");
        const code = searchParams.get("code");
        if (!state || !code) return undefined;
        let active = true;
        const clearOAuthParams = () => {
            setSearchParams(
                (current) => {
                    const next = new URLSearchParams(current);
                    next.delete("state");
                    next.delete("code");
                    return next;
                },
                { replace: true },
            );
        };
        agentPluginService
            .completeMcpOAuth({ state, code })
            .then(async (result) => {
                if (!active) return;
                const serverId = Number(result?.serverId);
                const latest = await agentPluginService.listMcpServers();
                if (!active) return;
                setServers(Array.isArray(latest) ? latest : []);
                const server = Array.isArray(latest)
                    ? latest.find((item) => item.id === serverId)
                    : null;
                clearOAuthParams();
                if (server?.enabled !== false) await probeServer(server);
            })
            .catch((oauthError) => {
                if (!active) return;
                clearOAuthParams();
                if (!isRequestCancelled(oauthError)) {
                    toastRef.current.error(
                        oauthError.status === 404
                            ? t("workspace.pluginsPage.oauthUnavailable")
                            : oauthError.message ||
                                  t("workspace.pluginsPage.oauthFailed"),
                    );
                }
            });
        return () => {
            active = false;
        };
    }, [probeServer, searchParams, setSearchParams, t]);

    // Return trip of a catalog plugin OAuth flow (GitHub / Gmail), completed
    // with the user's token. Distinct from the MCP code+state flow above.
    const handlePluginOAuthComplete = useCallback(
        ({ ok, pluginKey, reason }) => {
            const name = pluginKey
                ? getPluginName(t, { key: pluginKey })
                : "";
            setActiveTab("catalog");
            if (pluginKey) setSelectedKey(pluginKey);
            if (ok) {
                toastRef.current.success(
                    t("workspace.pluginsPage.catalog.oauthSuccess", { name }),
                );
            } else {
                toastRef.current.error(
                    t(`workspace.pluginsPage.catalog.oauthErrors.${reason}`, {
                        name,
                    }),
                );
            }
            loadPlugins();
        },
        [loadPlugins, t],
    );
    usePluginOAuthCallback({
        searchParams,
        setSearchParams,
        onComplete: handlePluginOAuthComplete,
    });

    const allRows = useMemo(
        () => getPluginRows(skills, servers, memories),
        [memories, servers, skills],
    );

    const rows = useMemo(
        () =>
            allRows.filter((plugin) => {
                const matchesTab = plugin.type === activeTab;
                const text =
                    `${plugin.name} ${plugin.key} ${plugin.description} ${plugin.tags || ""}`.toLowerCase();
                return matchesTab && text.includes(query.trim().toLowerCase());
            }),
        [activeTab, allRows, query],
    );

    const handlePluginChanged = useCallback((key, patch) => {
        setCatalog((current) =>
            current.map((item) =>
                item.key === key ? { ...item, ...patch } : item,
            ),
        );
    }, []);

    const tryPlugin = useCallback(
        (prompt) => {
            const params = new URLSearchParams({ draft: prompt });
            if (selectedKey) params.set("plugin", selectedKey);
            navigate(`/app?${params.toString()}`);
        },
        [navigate, selectedKey],
    );

    const selectedPlugin = selectedKey
        ? catalog.find((item) => item.key === selectedKey)
        : null;
    const isCatalogTab = activeTab === "catalog";

    const submitMcp = async (event) => {
        event.preventDefault();
        setSaving(true);
        try {
            const payload = {
                serverKey: form.serverKey,
                displayName: form.displayName,
                endpointUrl: form.endpointUrl,
                enabled: form.enabled,
            };
            if (form.headers.trim()) {
                const headers = JSON.parse(form.headers);
                if (
                    !headers ||
                    Array.isArray(headers) ||
                    typeof headers !== "object"
                ) {
                    throw new Error(t("workspace.pluginsPage.headersInvalid"));
                }
                payload.headers = headers;
            }
            const saved = editingServer
                ? await agentPluginService.updateMcpServer(
                      editingServer.id,
                      payload,
                  )
                : await agentPluginService.createMcpServer(payload);
            setForm(emptyForm);
            setFormOpen(false);
            setEditingServer(null);
            await loadPlugins();
            if (saved?.enabled !== false) await probeServer(saved);
        } catch (submitError) {
            if (!isRequestCancelled(submitError)) {
                toastRef.current.error(
                    submitError.message || t("workspace.pluginsPage.saveFailed"),
                );
            }
        } finally {
            setSaving(false);
        }
    };

    const submitMemory = async (event) => {
        event.preventDefault();
        setSaving(true);
        try {
            const payload = {
                memoryKey: memoryForm.memoryKey.trim(),
                kind: memoryForm.kind,
                content: memoryForm.content.trim(),
                tags: memoryForm.tags.trim(),
            };
            if (editingMemory) {
                await agentPluginService.updateMemory(
                    editingMemory.memoryKey,
                    payload,
                );
            } else {
                await agentPluginService.createMemory(payload);
            }
            setMemoryForm(emptyMemoryForm);
            setMemoryFormOpen(false);
            setEditingMemory(null);
            await loadPlugins();
        } catch (submitError) {
            if (!isRequestCancelled(submitError)) {
                toastRef.current.error(
                    submitError.message ||
                        t("workspace.pluginsPage.memorySaveFailed"),
                );
            }
        } finally {
            setSaving(false);
        }
    };

    const openSkillForm = useCallback(async () => {
        setSkillForm(emptySkillForm);
        setSkillFormOpen(true);
        try {
            const options = await agentPluginService.listSkillTools();
            setToolOptions(Array.isArray(options) ? options : []);
        } catch {
            setToolOptions([]);
        }
    }, []);

    const closeSkillForm = () => {
        if (saving) return;
        setSkillFormOpen(false);
        setSkillForm(emptySkillForm);
    };

    const toggleSkillTool = (name) => {
        setSkillForm((current) => ({
            ...current,
            toolNames: current.toolNames.includes(name)
                ? current.toolNames.filter((item) => item !== name)
                : [...current.toolNames, name],
        }));
    };

    const submitSkill = async (event) => {
        event.preventDefault();
        setSaving(true);
        try {
            await agentPluginService.createSkill({
                skillKey: skillForm.skillKey.trim(),
                name: skillForm.name.trim(),
                description: skillForm.description.trim(),
                instructions: skillForm.instructions.trim(),
                toolNames: skillForm.toolNames,
            });
            setSkillForm(emptySkillForm);
            setSkillFormOpen(false);
            await loadPlugins();
        } catch (submitError) {
            if (!isRequestCancelled(submitError)) {
                toastRef.current.error(
                    submitError.message ||
                        t("workspace.pluginsPage.skillSaveFailed"),
                );
            }
        } finally {
            setSaving(false);
        }
    };

    const openEditForm = (server) => {
        setEditingServer(server);
        setForm({
            serverKey: server.serverKey || "",
            displayName: server.displayName || "",
            endpointUrl: server.endpointUrl || "",
            headers: "",
            enabled: server.enabled !== false,
        });
        setFormOpen(true);
    };

    const openEditMemory = (memory) => {
        setEditingMemory(memory);
        setMemoryForm({
            memoryKey: memory.memoryKey || "",
            kind: memory.kind || "FACT",
            content: memory.content || "",
            tags: memory.tags || "",
        });
        setMemoryFormOpen(true);
    };

    const closeForm = () => {
        if (saving) return;
        setFormOpen(false);
        setEditingServer(null);
        setForm(emptyForm);
    };

    const closeMemoryForm = () => {
        if (saving) return;
        setMemoryFormOpen(false);
        setEditingMemory(null);
        setMemoryForm(emptyMemoryForm);
    };

    const confirmRemoveItem = async () => {
        if (!pendingRemove || removing) return;
        setRemoving(true);
        try {
            if (pendingRemove.removeType === "memory") {
                await agentPluginService.deleteMemory(pendingRemove.memoryKey);
            } else if (pendingRemove.removeType === "skill") {
                await agentPluginService.archiveSkill(pendingRemove.id);
            } else {
                await agentPluginService.deleteMcpServer(pendingRemove.id);
            }
            setPendingRemove(null);
            await loadPlugins();
        } catch (removeError) {
            if (!isRequestCancelled(removeError)) {
                toastRef.current.error(
                    removeError.message || t("workspace.pluginsPage.saveFailed"),
                );
            }
            setPendingRemove(null);
        } finally {
            setRemoving(false);
        }
    };

    const removeConfirmMessage =
        pendingRemove?.removeType === "memory"
            ? t("workspace.pluginsPage.removeMemoryConfirm")
            : pendingRemove?.removeType === "skill"
              ? t("workspace.pluginsPage.removeSkillConfirm")
              : t("workspace.pluginsPage.removeConfirm");

    return (
        <div className="mx-auto flex h-full min-h-0 w-full max-w-7xl flex-col overflow-hidden bg-canvas px-4 pb-5 pt-2 sm:px-8 2xl:max-w-[1440px] 2xl:px-10 3xl:max-w-[1800px] 3xl:px-12">
            <header className="flex shrink-0 flex-wrap items-end justify-between gap-4 pb-4">
                <div className="min-w-0">
                    <div className="flex items-center gap-2.5">
                        <div className="text-display font-semibold tracking-tight text-ink">
                            {t("workspace.pluginsPage.title")}
                        </div>
                        <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-micro font-medium tabular-nums text-ink-muted">
                            {isCatalogTab ? catalog.length : rows.length}
                        </span>
                    </div>
                    <div className="mt-1 text-caption text-ink-muted">
                        {t("workspace.pluginsPage.subtitle")}
                    </div>
                </div>
                <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto">
                    <label className="relative flex min-w-0 flex-1 items-center sm:w-56 sm:flex-none">
                        <Search
                            className="pointer-events-none absolute left-3.5 h-3.5 w-3.5 text-ink-faint"
                            aria-hidden="true"
                        />
                        <input
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder={t("workspace.pluginsPage.search")}
                            aria-label={t("workspace.pluginsPage.search")}
                            className={`${formInputSmCls} rounded-full pl-9`}
                        />
                    </label>
                    <Button
                        variant="ghost"
                        size="sm"
                        icon={RefreshCw}
                        loading={loading || refreshing}
                        onClick={loadPlugins}
                        title={t("common.refresh")}
                        aria-label={t("common.refresh")}
                        className="rounded-full"
                    />
                    {isCatalogTab ? null : (
                        <Button
                            variant="ink"
                            size="sm"
                            icon={Plus}
                            className="rounded-full px-4"
                            onClick={() => {
                                if (activeTab === "skill") {
                                    if (skillFormOpen) closeSkillForm();
                                    else openSkillForm();
                                } else if (activeTab === "memory") {
                                    if (memoryFormOpen) closeMemoryForm();
                                    else {
                                        setEditingMemory(null);
                                        setMemoryForm(emptyMemoryForm);
                                        setMemoryFormOpen(true);
                                    }
                                } else if (formOpen) {
                                    closeForm();
                                } else {
                                    setEditingServer(null);
                                    setForm(emptyForm);
                                    setFormOpen(true);
                                }
                            }}
                        >
                            {activeTab === "memory"
                                ? t("workspace.pluginsPage.addMemory")
                                : activeTab === "skill"
                                  ? t("workspace.pluginsPage.addSkill")
                                  : t("workspace.pluginsPage.add")}
                        </Button>
                    )}
                </div>
            </header>

            <div className="flex shrink-0 items-center justify-between pb-4">
                <SegmentedTabs
                    layoutId="workspace-plugins-tabs"
                    value={activeTab}
                    onChange={setActiveTab}
                    items={[
                        {
                            value: "catalog",
                            label: t("workspace.pluginsPage.catalog.tab"),
                            count: catalog.length,
                        },
                        {
                            value: "mcp",
                            label: t("workspace.pluginsPage.mcp"),
                            count: servers.length,
                        },
                        {
                            value: "skill",
                            label: t("workspace.pluginsPage.skill"),
                            count: skills.length,
                        },
                        {
                            value: "memory",
                            label: t("workspace.pluginsPage.memory"),
                            count: memories.length,
                        },
                    ]}
                />
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto pb-4">

                <div>
                    {loading ? (
                        <PageSkeleton
                            variant="cards"
                            compact
                            className="pt-4"
                        />
                    ) : isCatalogTab ? (
                        <PluginGallery
                            plugins={catalog}
                            query={query}
                            onOpen={setSelectedKey}
                        />
                    ) : rows.length ? (
                        <div className="grid grid-cols-1 gap-3.5 pt-4 xl:grid-cols-2">
                            {rows.map((plugin) => {
                                const Icon = plugin.icon;
                                const server =
                                    plugin.type === "mcp"
                                        ? servers.find(
                                              (item) =>
                                                  `mcp:${item.id ?? item.serverKey}` ===
                                                  plugin.id,
                                          )
                                        : null;
                                const memory =
                                    plugin.type === "memory"
                                        ? memories.find(
                                              (item) =>
                                                  `memory:${item.memoryKey}` ===
                                                  plugin.id,
                                          )
                                        : null;
                                const skill =
                                    plugin.type === "skill"
                                        ? skills.find(
                                              (item) =>
                                                  `skill:${item.id > 0 ? item.id : item.skillKey}` ===
                                                  plugin.id,
                                          )
                                        : null;
                                const status =
                                    server?.enabled === false
                                        ? "DISABLED"
                                        : server?.lastStatus;
                                const isTesting = server?.id === testingId;
                                const StatusIcon =
                                    status === "OK"
                                        ? CircleCheck
                                        : status === "FAILED"
                                          ? CircleX
                                          : Wifi;
                                const statusLabel =
                                    status === "OK"
                                        ? t("workspace.pluginsPage.connected")
                                        : status === "FAILED"
                                          ? t(
                                                "workspace.pluginsPage.connectionFailed",
                                            )
                                          : status === "DISABLED"
                                            ? t(
                                                  "workspace.pluginsPage.disabled",
                                              )
                                            : t(
                                                  "workspace.pluginsPage.notTested",
                                              );
                                const memoryKindKey =
                                    MEMORY_KIND_I18N[plugin.kind] ||
                                    "workspace.pluginsPage.kindFact";
                                return (
                                    <div
                                        key={plugin.id}
                                        className="flex min-h-24 min-w-0 flex-wrap items-center gap-4 rounded-card border border-border bg-surface-elevated p-4 shadow-subtle transition-colors duration-150 hover:border-border-strong"
                                    >
                                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-control bg-surface-muted text-ink-secondary">
                                            <Icon
                                                className="h-5 w-5"
                                                aria-hidden="true"
                                            />
                                        </span>
                                        <div className="min-w-0 flex-1">
                                            <div className="flex min-w-0 flex-wrap items-center gap-2">
                                                <span className="min-w-0 truncate text-body font-semibold text-ink">
                                                    {plugin.name}
                                                </span>
                                                <span className="rounded-md bg-surface-muted px-1.5 py-0.5 text-micro uppercase text-ink-faint">
                                                    {plugin.type === "memory"
                                                        ? t(memoryKindKey)
                                                        : plugin.type === "mcp"
                                                          ? t(
                                                                "workspace.pluginsPage.mcp",
                                                            )
                                                          : t(
                                                                "workspace.pluginsPage.skill",
                                                            )}
                                                </span>
                                                {plugin.type === "skill" &&
                                                skill?.source === "BUILTIN" ? (
                                                    <span className="rounded-md bg-brand-soft px-1.5 py-0.5 text-micro font-medium text-brand-fg">
                                                        {t(
                                                            "workspace.pluginsPage.builtin",
                                                        )}
                                                    </span>
                                                ) : null}
                                                {plugin.type === "mcp" ? (
                                                    <span
                                                        className={`rounded-md px-1.5 py-0.5 text-micro font-medium ${server?.enabled === false ? "bg-surface-muted text-ink-faint" : "bg-success-soft text-success-fg"}`}
                                                    >
                                                        {server?.enabled ===
                                                        false
                                                            ? t(
                                                                  "workspace.pluginsPage.disabled",
                                                              )
                                                            : t(
                                                                  "workspace.pluginsPage.enabledShort",
                                                              )}
                                                    </span>
                                                ) : null}
                                            </div>
                                            <div
                                                className={`mt-1 truncate text-caption ${status === "FAILED" ? "text-danger-fg" : "text-ink-muted"}`}
                                                title={
                                                    plugin.description ||
                                                    plugin.key
                                                }
                                            >
                                                {plugin.description ||
                                                    plugin.key}
                                            </div>
                                            {plugin.type === "mcp" ? (
                                                <div
                                                    className={`mt-1 inline-flex items-center gap-1 text-micro font-medium ${status === "OK" ? "text-success-fg" : status === "FAILED" ? "text-danger-fg" : "text-ink-faint"}`}
                                                >
                                                    <StatusIcon
                                                        className="h-3.5 w-3.5"
                                                        aria-hidden="true"
                                                    />
                                                    {isTesting
                                                        ? t(
                                                              "workspace.pluginsPage.testing",
                                                          )
                                                        : statusLabel}
                                                </div>
                                            ) : null}
                                        </div>
                                        {plugin.type === "mcp" ? (
                                            <div className="flex shrink-0 items-center gap-1">
                                                <Button
                                                    variant="outline"
                                                    size="xs"
                                                    icon={PlugZap}
                                                    loading={isTesting}
                                                    disabled={
                                                        Boolean(testingId) ||
                                                        server?.enabled ===
                                                            false
                                                    }
                                                    onClick={() =>
                                                        probeServer(server)
                                                    }
                                                    title={t(
                                                        "workspace.pluginsPage.testConnection",
                                                    )}
                                                    aria-label={t(
                                                        "workspace.pluginsPage.testConnection",
                                                    )}
                                                >
                                                    {t(
                                                        "workspace.pluginsPage.test",
                                                    )}
                                                </Button>
                                                <Button
                                                    variant="ghost"
                                                    size="xs"
                                                    icon={Pencil}
                                                    onClick={() =>
                                                        openEditForm(server)
                                                    }
                                                    title={t(
                                                        "workspace.pluginsPage.edit",
                                                    )}
                                                    aria-label={t(
                                                        "workspace.pluginsPage.edit",
                                                    )}
                                                />
                                                <Button
                                                    variant="ghost"
                                                    size="xs"
                                                    icon={Trash2}
                                                    className="text-ink-muted hover:bg-danger-soft hover:text-danger"
                                                    onClick={() =>
                                                        setPendingRemove({
                                                            ...server,
                                                            removeType: "mcp",
                                                        })
                                                    }
                                                    title={t(
                                                        "workspace.pluginsPage.remove",
                                                    )}
                                                    aria-label={t(
                                                        "workspace.pluginsPage.remove",
                                                    )}
                                                />
                                            </div>
                                        ) : plugin.type === "memory" &&
                                          memory ? (
                                            <div className="flex shrink-0 items-center gap-1">
                                                <Button
                                                    variant="ghost"
                                                    size="xs"
                                                    icon={Pencil}
                                                    onClick={() =>
                                                        openEditMemory(memory)
                                                    }
                                                    title={t(
                                                        "workspace.pluginsPage.editMemory",
                                                    )}
                                                    aria-label={t(
                                                        "workspace.pluginsPage.editMemory",
                                                    )}
                                                />
                                                <Button
                                                    variant="ghost"
                                                    size="xs"
                                                    icon={Trash2}
                                                    className="text-ink-muted hover:bg-danger-soft hover:text-danger"
                                                    onClick={() =>
                                                        setPendingRemove({
                                                            ...memory,
                                                            removeType:
                                                                "memory",
                                                        })
                                                    }
                                                    title={t(
                                                        "workspace.pluginsPage.remove",
                                                    )}
                                                    aria-label={t(
                                                        "workspace.pluginsPage.remove",
                                                    )}
                                                />
                                            </div>
                                        ) : skill?.id > 0 &&
                                          skill.source !== "BUILTIN" ? (
                                            <div className="flex shrink-0 items-center gap-1">
                                                <Check
                                                    className="h-4 w-4 shrink-0 text-ink-faint"
                                                    aria-hidden="true"
                                                />
                                                <Button
                                                    variant="ghost"
                                                    size="xs"
                                                    icon={Trash2}
                                                    className="text-ink-muted hover:bg-danger-soft hover:text-danger"
                                                    onClick={() =>
                                                        setPendingRemove({
                                                            ...skill,
                                                            removeType: "skill",
                                                        })
                                                    }
                                                    title={t(
                                                        "workspace.pluginsPage.remove",
                                                    )}
                                                    aria-label={t(
                                                        "workspace.pluginsPage.remove",
                                                    )}
                                                />
                                            </div>
                                        ) : (
                                            <Check
                                                className="h-4 w-4 shrink-0 text-ink-faint"
                                                aria-hidden="true"
                                            />
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="flex min-h-48 flex-col items-center justify-center text-center">
                            <Blocks
                                className="h-8 w-8 text-ink-faint"
                                aria-hidden="true"
                            />
                            <div className="mt-3 text-body font-semibold text-ink">
                                {t("workspace.pluginsPage.empty")}
                            </div>
                            <div className="mt-1 max-w-sm text-caption text-ink-muted">
                                {t("workspace.pluginsPage.emptyHint")}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <Drawer
                isOpen={formOpen}
                onClose={closeForm}
                title={
                    editingServer
                        ? t("workspace.pluginsPage.edit")
                        : t("workspace.pluginsPage.add")
                }
                width="max-w-lg"
                footer={
                    <>
                        <Button
                            variant="ghost"
                            disabled={saving}
                            onClick={closeForm}
                        >
                            {t("common.cancel")}
                        </Button>
                        <Button
                            type="submit"
                            form="workspace-mcp-form"
                            variant="ink"
                            icon={Check}
                            loading={saving}
                        >
                            {t("common.save")}
                        </Button>
                    </>
                }
            >
                <form
                    id="workspace-mcp-form"
                    onSubmit={submitMcp}
                    className="space-y-4"
                >
                    <FormField
                        label={t("workspace.pluginsPage.serverKey")}
                        htmlFor="mcp-server-key"
                    >
                        <input
                            id="mcp-server-key"
                            required
                            pattern="^[a-z][a-z0-9-]{1,19}$"
                            disabled={Boolean(editingServer) || saving}
                            value={form.serverKey}
                            onChange={(event) =>
                                setForm({
                                    ...form,
                                    serverKey: event.target.value,
                                })
                            }
                            placeholder={t("workspace.pluginsPage.serverKey")}
                            className={formInputCls}
                        />
                    </FormField>

                    <FormField
                        label={t("workspace.pluginsPage.displayName")}
                        htmlFor="mcp-display-name"
                    >
                        <input
                            id="mcp-display-name"
                            required
                            disabled={saving}
                            value={form.displayName}
                            onChange={(event) =>
                                setForm({
                                    ...form,
                                    displayName: event.target.value,
                                })
                            }
                            placeholder={t("workspace.pluginsPage.displayName")}
                            className={formInputCls}
                        />
                    </FormField>

                    <FormField
                        label={t("workspace.pluginsPage.endpointUrl")}
                        htmlFor="mcp-endpoint-url"
                    >
                        <input
                            id="mcp-endpoint-url"
                            required
                            type="url"
                            disabled={saving}
                            value={form.endpointUrl}
                            onChange={(event) =>
                                setForm({
                                    ...form,
                                    endpointUrl: event.target.value,
                                })
                            }
                            placeholder={t("workspace.pluginsPage.endpointUrl")}
                            className={formInputCls}
                        />
                    </FormField>

                    <details className="rounded-card border border-border-subtle bg-surface p-3.5">
                        <summary className="cursor-pointer text-caption font-semibold text-ink-secondary">
                            {t("workspace.pluginsPage.advancedHeaders")}
                        </summary>
                        <div className="mt-3">
                            <textarea
                                value={form.headers}
                                disabled={saving}
                                onChange={(event) =>
                                    setForm({
                                        ...form,
                                        headers: event.target.value,
                                    })
                                }
                                rows={3}
                                spellCheck={false}
                                placeholder={'{"Authorization":"Bearer ..."}'}
                                className={`${formInputCls} resize-y font-mono text-caption`}
                            />
                            <span className="mt-1.5 block text-micro text-ink-muted">
                                {t("workspace.pluginsPage.headersHint")}
                            </span>
                        </div>
                    </details>

                    <label className="flex cursor-pointer items-center gap-2 text-caption font-medium text-ink">
                        <input
                            type="checkbox"
                            checked={form.enabled}
                            disabled={saving}
                            onChange={(event) =>
                                setForm({
                                    ...form,
                                    enabled: event.target.checked,
                                })
                            }
                            className="h-4 w-4 rounded border-border accent-accent"
                        />
                        <span>{t("workspace.pluginsPage.enabled")}</span>
                    </label>
                </form>
            </Drawer>

            <Drawer
                isOpen={skillFormOpen}
                onClose={closeSkillForm}
                title={t("workspace.pluginsPage.addSkill")}
                width="max-w-lg"
                footer={
                    <>
                        <Button
                            variant="ghost"
                            disabled={saving}
                            onClick={closeSkillForm}
                        >
                            {t("common.cancel")}
                        </Button>
                        <Button
                            type="submit"
                            form="workspace-skill-form"
                            variant="ink"
                            icon={Check}
                            loading={saving}
                        >
                            {t("common.save")}
                        </Button>
                    </>
                }
            >
                <form
                    id="workspace-skill-form"
                    onSubmit={submitSkill}
                    className="space-y-4"
                >
                    <FormField
                        label={t("workspace.pluginsPage.skillKey")}
                        htmlFor="agent-skill-key"
                    >
                        <input
                            id="agent-skill-key"
                            required
                            pattern="^[a-z][a-z0-9-]{1,79}$"
                            maxLength={80}
                            disabled={saving}
                            value={skillForm.skillKey}
                            onChange={(event) =>
                                setSkillForm({
                                    ...skillForm,
                                    skillKey: event.target.value,
                                })
                            }
                            placeholder="weekly-review"
                            className={formInputCls}
                        />
                        <span className="mt-1.5 block text-micro text-ink-muted">
                            {t("workspace.pluginsPage.skillKeyHint")}
                        </span>
                    </FormField>

                    <FormField
                        label={t("workspace.pluginsPage.skillName")}
                        htmlFor="agent-skill-name"
                    >
                        <input
                            id="agent-skill-name"
                            required
                            maxLength={120}
                            disabled={saving}
                            value={skillForm.name}
                            onChange={(event) =>
                                setSkillForm({
                                    ...skillForm,
                                    name: event.target.value,
                                })
                            }
                            className={formInputCls}
                        />
                    </FormField>

                    <FormField
                        label={t("workspace.pluginsPage.skillDescription")}
                        htmlFor="agent-skill-description"
                    >
                        <textarea
                            id="agent-skill-description"
                            required
                            rows={2}
                            maxLength={500}
                            disabled={saving}
                            value={skillForm.description}
                            onChange={(event) =>
                                setSkillForm({
                                    ...skillForm,
                                    description: event.target.value,
                                })
                            }
                            placeholder={t(
                                "workspace.pluginsPage.skillDescriptionHint",
                            )}
                            className={`${formInputCls} resize-y`}
                        />
                    </FormField>

                    <FormField
                        label={t("workspace.pluginsPage.skillInstructions")}
                        htmlFor="agent-skill-instructions"
                    >
                        <textarea
                            id="agent-skill-instructions"
                            required
                            rows={8}
                            maxLength={12000}
                            disabled={saving}
                            value={skillForm.instructions}
                            onChange={(event) =>
                                setSkillForm({
                                    ...skillForm,
                                    instructions: event.target.value,
                                })
                            }
                            className={`${formInputCls} resize-y`}
                        />
                    </FormField>

                    {toolOptions.length ? (
                        <fieldset className="rounded-card border border-border-subtle bg-surface p-3.5">
                            <legend className="px-1 text-caption font-semibold text-ink-secondary">
                                {t("workspace.pluginsPage.skillTools")}
                            </legend>
                            <div className="mt-1 max-h-48 space-y-2 overflow-y-auto">
                                {toolOptions.map((option) => (
                                    <label
                                        key={option.name}
                                        className="flex cursor-pointer items-start gap-2 text-caption text-ink"
                                    >
                                        <input
                                            type="checkbox"
                                            checked={skillForm.toolNames.includes(
                                                option.name,
                                            )}
                                            disabled={saving}
                                            onChange={() =>
                                                toggleSkillTool(option.name)
                                            }
                                            className="mt-0.5 h-4 w-4 rounded border-border accent-accent"
                                        />
                                        <span className="min-w-0">
                                            <span className="font-medium">
                                                {option.name}
                                            </span>
                                            {option.description ? (
                                                <span className="block text-micro text-ink-muted">
                                                    {option.description}
                                                </span>
                                            ) : null}
                                        </span>
                                    </label>
                                ))}
                            </div>
                        </fieldset>
                    ) : null}
                </form>
            </Drawer>

            <Drawer
                isOpen={memoryFormOpen}
                onClose={closeMemoryForm}
                title={
                    editingMemory
                        ? t("workspace.pluginsPage.editMemory")
                        : t("workspace.pluginsPage.addMemory")
                }
                width="max-w-lg"
                footer={
                    <>
                        <Button
                            variant="ghost"
                            disabled={saving}
                            onClick={closeMemoryForm}
                        >
                            {t("common.cancel")}
                        </Button>
                        <Button
                            type="submit"
                            form="workspace-memory-form"
                            variant="ink"
                            icon={Check}
                            loading={saving}
                        >
                            {t("common.save")}
                        </Button>
                    </>
                }
            >
                <form
                    id="workspace-memory-form"
                    onSubmit={submitMemory}
                    className="space-y-4"
                >
                    <FormField
                        label={t("workspace.pluginsPage.memoryKey")}
                        htmlFor="agent-memory-key"
                    >
                        <input
                            id="agent-memory-key"
                            required
                            maxLength={120}
                            disabled={Boolean(editingMemory) || saving}
                            value={memoryForm.memoryKey}
                            onChange={(event) =>
                                setMemoryForm({
                                    ...memoryForm,
                                    memoryKey: event.target.value,
                                })
                            }
                            placeholder="writing-style"
                            className={formInputCls}
                        />
                    </FormField>

                    <FormField
                        label={t("workspace.pluginsPage.memoryKind")}
                        htmlFor="agent-memory-kind"
                    >
                        <CustomSelect
                            id="agent-memory-kind"
                            portal
                            disabled={saving}
                            value={memoryForm.kind}
                            onChange={(kind) =>
                                setMemoryForm({
                                    ...memoryForm,
                                    kind,
                                })
                            }
                            options={[
                                { value: "PREFERENCE", label: t("workspace.pluginsPage.kindPreference") },
                                { value: "LESSON", label: t("workspace.pluginsPage.kindLesson") },
                                { value: "PROFILE", label: t("workspace.pluginsPage.kindProfile") },
                                { value: "PROJECT", label: t("workspace.pluginsPage.kindProject") },
                                { value: "FACT", label: t("workspace.pluginsPage.kindFact") },
                            ]}
                        />
                    </FormField>

                    <FormField
                        label={t("workspace.pluginsPage.memoryContent")}
                        htmlFor="agent-memory-content"
                    >
                        <textarea
                            id="agent-memory-content"
                            required
                            rows={4}
                            maxLength={2000}
                            disabled={saving}
                            value={memoryForm.content}
                            onChange={(event) =>
                                setMemoryForm({
                                    ...memoryForm,
                                    content: event.target.value,
                                })
                            }
                            placeholder={t(
                                "workspace.pluginsPage.memoryContent",
                            )}
                            className={`${formInputCls} resize-y`}
                        />
                    </FormField>

                    <FormField
                        label={t("workspace.pluginsPage.memoryTags")}
                        htmlFor="agent-memory-tags"
                    >
                        <input
                            id="agent-memory-tags"
                            maxLength={300}
                            disabled={saving}
                            value={memoryForm.tags}
                            onChange={(event) =>
                                setMemoryForm({
                                    ...memoryForm,
                                    tags: event.target.value,
                                })
                            }
                            placeholder={t(
                                "workspace.pluginsPage.memoryTagsHint",
                            )}
                            className={formInputCls}
                        />
                    </FormField>
                </form>
            </Drawer>

            <Drawer
                isOpen={Boolean(selectedPlugin)}
                onClose={() => setSelectedKey(null)}
                title={
                    selectedPlugin ? getPluginName(t, selectedPlugin) : ""
                }
                width="max-w-2xl"
            >
                {selectedPlugin ? (
                    <PluginDetail
                        key={selectedPlugin.key}
                        plugin={selectedPlugin}
                        embedded
                        onBack={() => setSelectedKey(null)}
                        onChanged={handlePluginChanged}
                        onTry={tryPlugin}
                    />
                ) : null}
            </Drawer>

            <ConfirmModal
                isOpen={Boolean(pendingRemove)}
                onClose={() => !removing && setPendingRemove(null)}
                onConfirm={confirmRemoveItem}
                confirming={removing}
                title={t("workspace.pluginsPage.remove")}
                message={removeConfirmMessage}
                confirmText={t("common.delete")}
                cancelText={t("common.cancel")}
                danger
            />
        </div>
    );
};

export default WorkspacePluginsPage;
