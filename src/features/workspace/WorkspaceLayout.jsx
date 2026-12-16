import {
    Suspense,
    useCallback,
    useEffect,
    useMemo,
    useState,
} from "react";
import {
    Outlet,
    useLocation,
    useNavigate,
    useParams,
    useSearchParams,
} from "react-router-dom";
import { BookOpen } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ProtectedRoute, useAuthSession } from "@features/auth";
import { useToast } from "@shared/hooks/useToast";
import {
    agentPluginService,
    getCachedAgentConfig,
    getPluginName,
    getPluginText,
    prefetchAgentConfig,
    useAgentConversation,
    AgentImagesPage,
    HotTopicsPage,
    ProjectKnowledgePanel,
} from "@features/agent";
import {
    BlogManagePage,
    BlogPlansPage,
    BlogPlanDetailPage,
    BlogPublishPage,
} from "@features/blog";
import { WorkspaceAuthenticatorPage } from "@features/authenticator";
import LoadingSpinner from "@shared/ui/feedback/LoadingSpinner";
import PageSkeleton from "@shared/ui/feedback/PageSkeleton";
import Drawer from "@shared/ui/overlays/Drawer";
import ProfileModal from "./components/ProfileModal";
import WorkspaceMobileTabBar from "./components/WorkspaceMobileTabBar";
import WorkspaceShell from "./components/WorkspaceShell";
import { useWorkspaceProjects } from "./hooks/useWorkspaceProjects";
import WorkspaceSidebar from "./components/WorkspaceSidebar";
import WorkspacePluginsPage from "./pages/WorkspacePluginsPage";
import { useWorkspaceTheme } from "./hooks/useWorkspaceTheme";

const WorkspaceLayoutInner = () => {
    const { t } = useTranslation();
    const { userInfo } = useAuthSession();
    const navigate = useNavigate();
    const location = useLocation();
    const toast = useToast();
    const { conversationId } = useParams();
    const [searchParams, setSearchParams] = useSearchParams();
    const requestedView = searchParams.get("view");
    const activeView = [
        "images",
        "plugins",
        "authenticator",
        "writing",
        "documents",
        "memory",
        "articles",
        "plans",
        "publish",
        "hot-topics",
    ].includes(requestedView)
        ? requestedView
        : null;
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [settingsTab, setSettingsTab] = useState("account");
    const {
        themeMode,
        resolvedTheme,
        accentColor,
        handleThemeModeChange,
        handleAccentColorChange,
    } = useWorkspaceTheme();
    const [catalogPlugins, setCatalogPlugins] = useState([]);
    const [skills, setSkills] = useState([]);
    const [mcpServers, setMcpServers] = useState([]);
    const initialAgentConfig = getCachedAgentConfig();
    const [chatEnabled, setChatEnabled] = useState(() =>
        initialAgentConfig
            ? Boolean(
                  initialAgentConfig.webChatEnabled ??
                      initialAgentConfig.chatEnabled,
              )
            : false,
    );
    const [chatConfigLoading, setChatConfigLoading] = useState(
        () => initialAgentConfig === null,
    );
    const isChatOnlyView =
        activeView === null ||
        ["writing", "documents", "memory"].includes(activeView);
    const draftProject = !conversationId && searchParams.has("project") ? Number(searchParams.get("project")) : null;
    const agent = useAgentConversation({
        projectId: draftProject,
        conversationId,
        enabled: chatEnabled,
    });

    const selectedSession = agent.sessions?.find(item => String(item.id) === conversationId);
    const activeProjectId = draftProject ?? (conversationId && (selectedSession ? selectedSession.projectId :
        String(agent.conversation?.id) === conversationId ? agent.conversation.projectId : null));
    const projects = useWorkspaceProjects(chatEnabled, activeProjectId, agent.moveConversation);
    const activeProject = projects.items.find(item => item.id === activeProjectId);
    const [projectKnowledge, setProjectKnowledge] = useState(null);

    const openProjectKnowledge = useCallback(
        (target = {}) => {
            const targetProjectId = target?.projectId ?? activeProject?.id;
            if (!targetProjectId) return;
            const targetProjectName =
                target?.projectName ??
                projects.items.find((item) => item.id === targetProjectId)?.name ??
                activeProject?.name ??
                "";
            setProjectKnowledge({
                projectId: targetProjectId,
                projectName: targetProjectName,
                path: target?.path || null,
                version: target?.version || null,
            });
        },
        [activeProject?.id, activeProject?.name, projects.items],
    );

    const closeProjectKnowledge = useCallback(() => {
        setProjectKnowledge(null);
    }, []);

    // Legacy consent links (/app?mcpOAuthRequest=...) now open the standalone OAuth page.
    useEffect(() => {
        const requestId = new URLSearchParams(location.search).get(
            "mcpOAuthRequest",
        );
        if (!requestId) return;
        navigate(`/oauth/authorize?request=${encodeURIComponent(requestId)}`, {
            replace: true,
        });
    }, [location.search, navigate]);

    useEffect(() => {
        if (activeView === "authenticator") {
            setSettingsTab("authenticator");
            setSettingsOpen(true);
            setSearchParams(
                (current) => {
                    const next = new URLSearchParams(current);
                    next.delete("view");
                    return next;
                },
                { replace: true },
            );
        }
    }, [activeView, setSearchParams]);

    useEffect(() => {
        let active = true;
        prefetchAgentConfig()
            .then((config) => {
                if (!active) return;
                setChatEnabled(
                    Boolean(config?.webChatEnabled ?? config?.chatEnabled),
                );
            })
            .catch(() => {
                if (!active) return;
                setChatEnabled(false);
            })
            .finally(() => {
                if (active) setChatConfigLoading(false);
            });
        return () => {
            active = false;
        };
    }, []);

    useEffect(() => {
        if (!chatConfigLoading && !chatEnabled && isChatOnlyView) {
            navigate("/app?view=articles", { replace: true });
        }
    }, [chatConfigLoading, chatEnabled, isChatOnlyView, navigate]);

    useEffect(() => {
        if (
            activeView === "plugins" ||
            (isChatOnlyView && (chatConfigLoading || !chatEnabled))
        ) {
            return undefined;
        }
        let active = true;
        Promise.allSettled([
            agentPluginService.listCatalog(),
            agentPluginService.listSkills(),
            agentPluginService.listMcpServers(),
        ]).then(([catalogResult, skillsResult, serversResult]) => {
            if (!active) return;
            if (catalogResult.status === "fulfilled") {
                setCatalogPlugins(
                    Array.isArray(catalogResult.value)
                        ? catalogResult.value
                        : [],
                );
            }
            if (skillsResult.status === "fulfilled") {
                setSkills(
                    Array.isArray(skillsResult.value) ? skillsResult.value : [],
                );
            }
            if (serversResult.status === "fulfilled") {
                setMcpServers(
                    Array.isArray(serversResult.value)
                        ? serversResult.value
                        : [],
                );
            }
        });
        return () => {
            active = false;
        };
    }, [activeView, chatConfigLoading, chatEnabled, isChatOnlyView]);

    const plugins = useMemo(
        () => [
            ...catalogPlugins
                .filter((item) => item.installed)
                .map((item) => ({
                    id: `catalog:${item.key}`,
                    key: item.key,
                    pluginKey: item.key,
                    name: getPluginName(t, item),
                    description: getPluginText(t, item.key, "description") || "",
                    type: "catalog",
                    enabled: true,
                })),
            ...skills.map((skill) => ({
                id: `skill:${skill.skillKey || skill.id}`,
                key: skill.skillKey || skill.id,
                name: skill.name || skill.skillKey || skill.id,
                description: skill.description || "",
                instructions: skill.instructions || "",
                source: skill.source || "user",
                version: skill.version || "1",
                toolNames: skill.toolNames || [],
                type: "skill",
                enabled: true,
            })),
            ...mcpServers
                .filter((server) => server.enabled)
                .map((server) => ({
                    id: `mcp:${server.id}`,
                    key: server.serverKey,
                    name: server.displayName || server.serverKey,
                    description: (server.tools || [])
                        .map((tool) => tool.name)
                        .slice(0, 4)
                        .join(", "),
                    type: "mcp",
                    enabled: true,
                })),
        ],
        [catalogPlugins, mcpServers, skills, t],
    );

    const handleProjectChat = (id) => {
        agent.reset();
        navigate(`/app?project=${id}`);
    };

    const handleNewConversation = useCallback(() => {
        agent.reset();
        navigate("/app", { replace: true });
    }, [agent, navigate]);

    const handleSelectConversation = useCallback(
        (sessionId) => navigate(`/app/${sessionId}`),
        [navigate],
    );

    const handleSelectView = useCallback(
        (view) => {
            setSearchParams((current) => {
                const next = new URLSearchParams(current);
                next.delete("planId");
                next.delete("id");
                if (view === "chat") next.delete("view");
                else next.set("view", view);
                return next;
            });
        },
        [setSearchParams],
    );

    const handleTogglePin = useCallback(
        async (sessionId, pinned) => {
            try {
                await agent.setConversationPinned(sessionId, pinned);
            } catch (error) {
                toast.error(error.message || "置顶操作失败，请重试");
            }
        },
        [agent, toast],
    );

    const contentFallbackVariant =
        activeView === "publish"
            ? "editor"
            : activeView === "plans" && searchParams.get("planId")
              ? "detail"
              : "table";

    const secondaryView = ["articles", "plans", "publish"].includes(
        activeView,
    ) ? (
        <Suspense fallback={<PageSkeleton variant={contentFallbackVariant} />}>
            {activeView === "articles" ? (
                <BlogManagePage />
            ) : activeView === "publish" ? (
                <BlogPublishPage />
            ) : searchParams.get("planId") ? (
                <BlogPlanDetailPage key={searchParams.get("planId")} />
            ) : (
                <BlogPlansPage />
            )}
        </Suspense>
    ) : activeView === "hot-topics" ? (
        <Suspense fallback={<PageSkeleton variant="cards" />}>
            <HotTopicsPage />
        </Suspense>
    ) : activeView === "images" ? (
        <Suspense fallback={<PageSkeleton variant="cards" />}>
            <AgentImagesPage />
        </Suspense>
    ) : activeView === "authenticator" ? (
        <Suspense fallback={<PageSkeleton variant="cards" />}>
            <WorkspaceAuthenticatorPage />
        </Suspense>
    ) : activeView === "plugins" ? (
        <WorkspacePluginsPage />
    ) : null;

    if (isChatOnlyView && (chatConfigLoading || !chatEnabled)) {
        return <LoadingSpinner fullScreen />;
    }

    return (
        <>
            <WorkspaceShell
                sidebar={
                    <WorkspaceSidebar
                        userInfo={userInfo}
                        sessions={agent.sessions}
                        sessionsLoading={agent.sessionsLoading}
                        sessionsHasMore={agent.sessionsHasMore}
                        sessionsLoadingMore={agent.sessionsLoadingMore}
                        sessionsLoadError={agent.sessionsLoadError}
                        sessionsLoadMoreError={agent.sessionsLoadMoreError}
                        activeConversationId={conversationId}
                        projects={projects}
                        onProjectChat={handleProjectChat}
                        onOpenProjectKnowledge={openProjectKnowledge}
                        onNewConversation={handleNewConversation}
                        onSelectConversation={handleSelectConversation}
                        onTogglePin={handleTogglePin}
                        onRenameConversation={agent.renameConversation}
                        onLoadSessions={agent.loadSessions}
                        onLoadMoreSessions={agent.loadMoreSessions}
                        onOpenSettings={(tab = "account") => {
                            setSettingsTab(tab);
                            setSettingsOpen(true);
                        }}
                        activeView={
                            activeView === "publish" ? "articles" : activeView
                        }
                        onSelectView={handleSelectView}
                        chatEnabled={chatEnabled}
                    />
                }
                mobileBottomNav={
                    <WorkspaceMobileTabBar
                        activeView={activeView}
                        chatEnabled={chatEnabled}
                        hasRunningSession={Boolean(
                            agent.sessions?.some(
                                (session) => session.status === "running",
                            ),
                        )}
                        onSelectView={handleSelectView}
                    />
                }
            >
                {chatEnabled ? (
                    <div
                        className={
                            isChatOnlyView
                                ? "flex h-full min-h-0 flex-1 flex-col overflow-hidden"
                                : "hidden"
                        }
                        aria-hidden={!isChatOnlyView}
                    >
                        {activeProject ? (
                            <div className="flex shrink-0 items-center justify-center gap-2 border-b border-border-subtle px-4 py-2 text-caption text-ink-secondary">
                                <span className="truncate">{t("workspace.projects.current", { name: activeProject.name })}</span>
                                <button
                                    type="button"
                                    className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-0.5 font-medium text-accent transition-colors hover:bg-surface-hover"
                                    onClick={() =>
                                        projectKnowledge?.projectId === activeProject.id && !projectKnowledge?.path
                                            ? closeProjectKnowledge()
                                            : openProjectKnowledge({
                                                  projectId: activeProject.id,
                                                  projectName: activeProject.name,
                                              })
                                    }
                                >
                                    <BookOpen size={13} />
                                    <span>{t("workspace.projects.kb.open")}</span>
                                </button>
                                <button type="button" className="shrink-0 text-brand-fg" onClick={() => conversationId ? handleProjectChat(activeProject.id) : handleNewConversation()}>
                                    {t(conversationId ? "workspace.projects.newChat" : "workspace.projects.outside")}
                                </button>
                            </div>
                        ) : null}
                        {draftProject !== null && !activeProject ? (
                            projects.loading ? <LoadingSpinner /> : <button type="button" className="m-auto text-caption text-brand-fg" onClick={handleNewConversation}>{t("workspace.projects.unavailable")}</button>
                        ) : (
                            <Outlet
                                key={draftProject ?? "chat"}
                                context={{
                                    ...agent,
                                    plugins,
                                    activeProject,
                                    projectKnowledge,
                                    openProjectKnowledge,
                                    closeProjectKnowledge,
                                }}
                            />
                        )}
                    </div>
                ) : null}
                {secondaryView ? (
                    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
                        {secondaryView}
                    </div>
                ) : null}
            </WorkspaceShell>

            <Drawer
                isOpen={Boolean(!isChatOnlyView && projectKnowledge)}
                onClose={closeProjectKnowledge}
                side="right"
                width="max-w-4xl"
                bodyScrollable={false}
                hideCloseButton
            >
                {!isChatOnlyView && projectKnowledge ? (
                    <ProjectKnowledgePanel
                        key={`drawer-pkb-${projectKnowledge.projectId}`}
                        projectId={projectKnowledge.projectId}
                        projectName={projectKnowledge.projectName}
                        initialPath={projectKnowledge.path}
                        initialVersion={projectKnowledge.version}
                        conversationId={conversationId}
                        onClose={closeProjectKnowledge}
                        onOpenConversation={(cid) => {
                            closeProjectKnowledge();
                            navigate(`/app/${cid}`);
                        }}
                    />
                ) : null}
            </Drawer>

            <ProfileModal
                open={settingsOpen}
                onClose={() => setSettingsOpen(false)}
                initialTab={settingsTab}
                themeMode={themeMode}
                resolvedTheme={resolvedTheme}
                onThemeModeChange={handleThemeModeChange}
                accentColor={accentColor}
                onAccentColorChange={handleAccentColorChange}
            />
        </>
    );
};

const WorkspaceLayout = () => (
    <ProtectedRoute>
        <WorkspaceLayoutInner />
    </ProtectedRoute>
);

export default WorkspaceLayout;
