/**
 * 后台管理数据服务（仅 ADMIN 角色可调用，后端拦截器强制校验）
 * Admin Data Service - connects to Spring Boot backend
 * @module admin/services
 */

import { delete as del, get, patch, post, put } from "@api";

export const FEATURE_KEYS = [
    "agent",
    "blog_agent",
    "blog_agent_image",
    "blog_agent_gif",
    "blog_agent_image_edit",
    "img2three_vision",
    "recitation_asr",
];

export const adminService = {
    getServiceRegistry: (config) => get("/api/admin/services/registry", undefined, config),
    registerService: (payload, config) => post("/api/admin/services/registry", payload, config),
    updateRegisteredService: (id, payload, config) => put(`/api/admin/services/registry/${encodeURIComponent(id)}`, payload, config),
    removeRegisteredService: (id, revision, config) => del(`/api/admin/services/registry/${encodeURIComponent(id)}`, undefined, { ...config, data: { revision } }),
    getServiceProbeHistory: (id, config) => get(`/api/admin/services/registry/${encodeURIComponent(id)}/history`, undefined, config),
    getCloudflareAccounts: (config) => get("/api/admin/services/cloudflare-accounts", undefined, config),
    createCloudflareAccount: (payload, config) => post("/api/admin/services/cloudflare-accounts", payload, config),
    updateCloudflareAccount: (id, payload, config) => put(`/api/admin/services/cloudflare-accounts/${encodeURIComponent(id)}`, payload, config),
    syncCloudflareAccount: (id, config) => post(`/api/admin/services/cloudflare-accounts/${encodeURIComponent(id)}/sync`, {}, config),
    deleteCloudflareAccount: (id, config) => del(`/api/admin/services/cloudflare-accounts/${encodeURIComponent(id)}`, undefined, config),

    documentServiceInfo: (config) => get("/api/admin/document-service/info", undefined, config),
    testDocumentService: (format, config) => post(`/api/admin/document-service/test-${format}`, {}, { ...config, responseType: "arraybuffer", timeout: 120000, _retry: 0, _silent: true }),
    codeSandboxInfo: (config) => get("/api/admin/code-sandbox/info", undefined, config),
    testCodeSandbox: (config) => post("/api/admin/code-sandbox/test", {}, { ...config, responseType: "arraybuffer", timeout: 90000, _retry: 0, _silent: true }),
    testSmsProvider: (provider, config) =>
        post("/api/admin/sms/provider-test", { provider }, { timeout: 30000, _retry: 0, _silent: true, ...config }),
    conversationDiagnostics: ({ id, ...params }, config) =>
        get(`/api/admin/agent-conversations/${encodeURIComponent(id)}`, params, config),
    listConversations: (params, config) =>
        get("/api/admin/agent-conversations", params, config),
    getServiceSettings: ({ owner, section = "runtime" }, config) =>
        get(section === "runtime" ? `/api/admin/runtime-settings/${owner}` : `/api/admin/settings/${owner}/${section}`, undefined, config),
    saveServiceSettings: (owner, section, payload, config) =>
        put(section === "runtime" ? `/api/admin/runtime-settings/${owner}` : `/api/admin/settings/${owner}/${section}`, payload, config),
    revealServiceSecret: (owner, payload, config) =>
        post(`/api/admin/runtime-settings/${owner}/reveal`, payload, { ...config, _retry: 0 }),
    syncSharedRuntimeSettings: (config) =>
        post("/api/admin/runtime-settings/shared/sync", {}, config),
    bootstrapClusterConfig: (config) =>
        post("/api/admin/services/bootstrap-config", {}, config),
    getServiceTopology: (_params, config) =>
        get("/api/admin/services/topology", undefined, config),
    getServiceTraffic: ({ hours = 24 } = {}, config) =>
        get("/api/admin/services/traffic", { hours }, config),
    getSystemLogs: (params = {}, config) =>
        get("/api/admin/system-logs", params, config),
    clearSystemLogs: (params = {}, config) =>
        del("/api/admin/system-logs", params, config),
    updateServiceGovernance: (service, payload, config) =>
        put(
            `/api/admin/services/${encodeURIComponent(service)}/governance`,
            payload,
            config,
        ),
    getBillingSettings: (_params, config) =>
        get("/api/admin/billing/settings", undefined, config),
    operations: (owner, params, config) =>
        get(`/api/admin/operations/${owner}`, params, config),
    generationTasks: (params, config) =>
        get("/api/admin/operations/agent", { ...params, view: "generations" }, config),
    getUserOverview: ({ id }, config) =>
        get(`/api/admin/users/${id}/overview`, undefined, config),
    grantUserPoints: (id, payload, config) =>
        post(`/api/admin/users/${id}/points-grants`, payload, config),
    deductUserPoints: (id, payload, config) =>
        post(`/api/admin/users/${id}/points-deductions`, payload, config),
    grantUserSubscription: (id, payload, config) =>
        post(`/api/admin/users/${id}/subscription-grants`, payload, config),
    getMail: (_params, config) => get("/api/admin/mail", undefined, config),
    saveMail: (payload, config) => put("/api/admin/mail", payload, config),
    getMailLogs: (params, config) =>
        get("/api/admin/mail/logs", params, config),
    getAgentWebSearch: (config) =>
        get("/api/admin/agent-web-search", undefined, config),
    saveAgentWebSearch: (payload, config) =>
        put("/api/admin/agent-web-search", payload, config),
    testAgentWebSearch: (config) =>
        post("/api/admin/agent-web-search/test", {}, config),
    createAgentWebSearchKey: (payload, config) =>
        post("/api/admin/agent-web-search/keys", payload, config),
    updateAgentWebSearchKey: (id, payload, config) =>
        put(`/api/admin/agent-web-search/keys/${encodeURIComponent(id)}`, payload, config),
    deleteAgentWebSearchKey: (id, config) =>
        del(`/api/admin/agent-web-search/keys/${encodeURIComponent(id)}`, undefined, config),
    testAgentWebSearchKey: (id, config) =>
        post(`/api/admin/agent-web-search/keys/${encodeURIComponent(id)}/test`, {}, config),
    authorizeAgentWebSearchKeyConsole: (id, payload, config) =>
        post(
            `/api/admin/agent-web-search/keys/${encodeURIComponent(id)}/console-session`,
            payload,
            config,
        ),
    /* ---------- 用户封禁/解封 ---------- */
    listUsers: ({ keyword, page = 1, size = 10 } = {}, config) =>
        get("/api/admin/users", { keyword, page, size }, config),
    updateUserStatus: (id, status, config) =>
        patch(`/api/admin/users/${id}/status`, { status }, config),

    /* ---------- 模型供应商 ---------- */
    listProviders: (config) =>
        get("/api/admin/model-providers", undefined, config),
    testProvider: (payload, config) =>
        post("/api/admin/model-providers/test", payload, config),
    testImageEdit: (payload, config) =>
        post("/api/admin/model-providers/test-image-edit", payload, config),
    getProviderBalance: (id, config) =>
        get(`/api/admin/model-providers/${id}/balance`, undefined, config),
    testProviderBalance: (payload, config) =>
        post("/api/admin/model-providers/balance", payload, config),
    testFeatureModel: (featureKey, payload, config) =>
        post(
            `/api/admin/feature-model-configs/${featureKey}/test`,
            payload,
            config,
        ),
    createProvider: (payload, config) =>
        post("/api/admin/model-providers", payload, config),
    updateProvider: (id, payload, config) =>
        put(`/api/admin/model-providers/${id}`, payload, config),
    setProviderEnabled: (id, enabled, config) =>
        patch(`/api/admin/model-providers/${id}/enabled`, { enabled }, config),
    deleteProvider: (id, config) =>
        del(`/api/admin/model-providers/${id}`, undefined, config),

    /* ---------- 功能模型配置（主模型 + 兜底模型） ---------- */
    listFeatureConfigs: (config) =>
        get("/api/admin/feature-model-configs", undefined, config),
    updateFeatureConfig: (featureKey, payload, config) =>
        put(`/api/admin/feature-model-configs/${featureKey}`, payload, config),

    /* ---------- 模型 token 定价（计费按 model 精确匹配，未配置回退服务端默认价） ---------- */
    officialPrices: (payload) => payload
        ? put("/api/admin/billing/model-prices/_official?official=1",payload,{_silent:true,timeout:60000,_skipRetry:true})
        : get("/api/admin/billing/model-prices",{official:1},{_silent:true}),
    listModelPrices: (config) =>
        get("/api/admin/billing/model-prices", undefined, config),
    upsertModelPrice: (model, payload, config) =>
        put(
            `/api/admin/billing/model-prices/${encodeURIComponent(model)}`,
            payload,
            config,
        ),
    deleteModelPrice: (model, config) =>
        del(
            `/api/admin/billing/model-prices/${encodeURIComponent(model)}`,
            undefined,
            config,
        ),

    /* ---------- 微信登录凭据（AppSecret 只进不出） ---------- */
    getWechatCredential: (config) =>
        get("/api/admin/wechat-credential", undefined, config),
    saveWechatCredential: (payload, config) =>
        put("/api/admin/wechat-credential", payload, config),
    clearWechatCredential: (config) =>
        del("/api/admin/wechat-credential", undefined, config),
    getVirtualPaySettings: (config) =>
        get("/api/admin/virtual-pay-settings", undefined, config),
    saveVirtualPaySettings: (payload, config) =>
        put("/api/admin/virtual-pay-settings", payload, config),

    /* ---------- 小程序云端构建与发布（GitHub Actions + miniprogram-ci） ---------- */
    getMiniprogramReleaseSettings: (_params, config) =>
        get("/api/admin/miniprogram-release/settings", undefined, config),
    saveMiniprogramReleaseSettings: (payload, config) =>
        put("/api/admin/miniprogram-release/settings", payload, config),
    listMiniprogramReleaseJobs: (params, config) =>
        get("/api/admin/miniprogram-release/jobs", params, config),
    triggerMiniprogramReleaseJob: (payload, config) =>
        post("/api/admin/miniprogram-release/jobs", payload, config),
};
