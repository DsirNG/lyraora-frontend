import { delete as deleteRequest, get, post, put } from "@api";

const SKILLS = "/api/agent/skills";
const MCP_SERVERS = "/api/agent/mcp-servers";
const MEMORIES = "/api/agent/memories";
const PLUGINS = "/api/agent/plugins";

export const agentPluginService = {
    // The deployed API exposes the user's active Skills at GET /api/agent/skills.
    // /catalog is not present in the published API and returns 404 in production.
    listSkills: () => get(SKILLS, undefined, { _silent: true }),
    listRuntimeTools: () => get(`${SKILLS}/tools?view=runtime`, undefined, { _silent: true }),
    listSkillTools: () => get(`${SKILLS}/tools`, undefined, { _silent: true }),
    createSkill: (payload) => post(SKILLS, payload),
    archiveSkill: (id) => deleteRequest(`${SKILLS}/${id}`),
    listMcpServers: () => get(MCP_SERVERS, undefined, { _silent: true }),
    createMcpServer: (payload) => post(MCP_SERVERS, payload),
    updateMcpServer: (id, payload) => put(`${MCP_SERVERS}/${id}`, payload),
    deleteMcpServer: (id) => deleteRequest(`${MCP_SERVERS}/${id}`),
    probeMcpServer: (id) => post(`${MCP_SERVERS}/${id}/probe`),
    startMcpOAuth: (id) => post(`${MCP_SERVERS}/${id}/oauth/start`),
    completeMcpOAuth: (payload) =>
        post(`${MCP_SERVERS}/oauth/complete`, payload),
    listCatalog: () => get(PLUGINS, undefined, { _silent: true }),
    installPlugin: (key, capabilities) =>
        post(`${PLUGINS}/${encodeURIComponent(key)}/install`, { capabilities }),
    updatePlugin: (key, capabilities) =>
        put(`${PLUGINS}/${encodeURIComponent(key)}`, { capabilities }),
    completePluginOAuth: (payload) =>
        post(`${PLUGINS}/oauth/complete`, payload),
    uninstallPlugin: (key) =>
        deleteRequest(`${PLUGINS}/${encodeURIComponent(key)}`),
    listMemories: () => get(MEMORIES, undefined, { _silent: true }),
    createMemory: (payload) => post(MEMORIES, payload),
    updateMemory: (memoryKey, payload) =>
        put(`${MEMORIES}/${encodeURIComponent(memoryKey)}`, payload),
    deleteMemory: (memoryKey) =>
        deleteRequest(`${MEMORIES}/${encodeURIComponent(memoryKey)}`),
};
