import { lazy } from "react";
/**
 * Public capabilities exposed by the agent feature.
 *
 * Message renderers, parsing helpers, internal hooks and the composer are
 * feature-internal. Cross-feature consumers should depend only on these
 * explicitly supported capabilities.
 */
export { default as AdminMcpServersPanel } from "./components/AdminMcpServersPanel";
export { default as PluginGallery } from "./components/PluginGallery";
export { default as PluginDetail } from "./components/PluginDetail";
export { default as PluginIcon } from "./components/PluginIcon";
export { default as ProjectKnowledgePanel } from "./components/ProjectKnowledgePanel";
export { adminMcpService } from "./services/agentMcpService";
export {
    getAgentConfig,
    getCachedAgentConfig,
    listAgentConversations,
    prefetchAgentConfig,
    resetAgentConfigCache,
} from "./capabilities";
export { useAgentConversation } from "./hooks/useAgentConversation";
export { agentConversationService } from "./services/agentConversationService";
export {
    clearPluginOAuthParams,
    isPluginOAuthCallback,
    usePluginOAuthCallback,
} from "./hooks/usePluginOAuthCallback";
export { getPluginName, getPluginText } from "./components/pluginCatalogModel";
export { agentPluginService } from "./services/agentPluginService";

export { listAgentConversationPage } from "./capabilities";
export const AgentImagesPage = lazy(() => import("./pages/AgentImagesPage"));
/** 让侧边栏在悬停时预热图片页的代码块，不必跨特性直接引到页面文件。 */
export const prefetchAgentImagesPage = () => import("./pages/AgentImagesPage").catch(() => {});
export const HotTopicsPage = lazy(() => import("./pages/HotTopicsPage"));
/** 让侧边栏在悬停时预热爆款选题页的代码块。 */
export const prefetchHotTopicsPage = () => import("./pages/HotTopicsPage").catch(() => {});
export const PptCasesPage = lazy(() => import("./pages/PptCasesPage"));
/** 让侧边栏在悬停时预热 PPT 案例页的代码块。 */
export const prefetchPptCasesPage = () => import("./pages/PptCasesPage").catch(() => {});
