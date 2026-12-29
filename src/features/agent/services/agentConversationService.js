import { MAX_MESSAGE_BYTES, MAX_MESSAGE_LENGTH, MAX_ATTACHMENTS } from "../utils/pasteAttachments";
import { readEffort } from "../utils/reasoningEffort";
/**
 * 博客智能体对话 API 封装
 * Agent conversation API wrapper
 */
import { delete as del, get, post, put, postStream, getStream, upload } from "@api";
import i18n from "@/locales";
import { getReplyLanguage } from "@shared/preferences/agentLanguage";
import {
    attachmentCacheKey,
    readCachedBinary,
    writeCachedBinary,
} from "./agentMediaCache";

import { runtimeMentions } from "../utils/runtimeMentions";

const BASE = "/api/agent/conversations";
const SELECTED_MODEL_STORAGE_KEY = "agent.selectedModel";

let sessionModel;
export const readSelectedChatModel = () => {
    if (sessionModel !== undefined) return sessionModel;
    try {
        return (
            window.localStorage.getItem(SELECTED_MODEL_STORAGE_KEY)?.trim() ||
            ""
        );
    } catch {
        return "";
    }
};

export const saveSelectedChatModel = (model) => {
    const trimmed = typeof model === "string" ? model.trim() : "";
    try {
        if (trimmed) {
            window.localStorage.setItem(SELECTED_MODEL_STORAGE_KEY, trimmed);
        } else {
            window.localStorage.removeItem(SELECTED_MODEL_STORAGE_KEY);
        }
        sessionModel = undefined;
    } catch {
        sessionModel = trimmed;
    }
};

function checkedMessage(body) {
    const tooMany = body.attachments?.length > MAX_ATTACHMENTS;
    if (tooMany || body.content?.length > MAX_MESSAGE_LENGTH ||
        new TextEncoder().encode(JSON.stringify(body)).byteLength > MAX_MESSAGE_BYTES) {
        const key = tooMany ? "blog.agentChat.attachmentLimit" : "blog.agentChat.messageTooLong";
        throw Object.assign(new Error(i18n.t(key)), { status: 413 });
    }
    return body;
}

export const agentConversationService = {
    exportModel: (model, format, signal) =>
        post("/api/agent/models/export", { model, format }, {
            responseType: "arraybuffer", signal, timeout: 30000, dedupe: false,
            _silent: true, _skipRetry: true,
        }),
    /** 读取后端运行时控制的智能体功能开关（如对话显示开关）。 */
    getConfig: (config) =>
        get("/api/agent/config", undefined, {
            _silent: true,
            dedupe: false,
            ...config,
        }),
    /** 更新当前登录用户的小程序端对话功能偏好开关。 */
    updateConfigPreferences: (data, config) =>
        put("/api/agent/config/preferences", data, {
            _silent: true,
            dedupe: false,
            ...config,
        }),
    /** 用首条消息确定标题并创建会话壳；消息随后经 /messages/stream 执行。 */
    create: (content, { projectId, requestId, ...config } = {}) =>
        post(BASE, checkedMessage(projectId ? { content, projectId, requestId } : { content }), { dedupe: false, ...config }),
    projects: (page, signal) => get("/api/agent/projects", undefined, { params: { page }, signal, dedupe: false, _silent: true }),
    createProject: (name) => post("/api/agent/projects", { name }, { dedupe: false, _silent: true }),
    moveProject: (id, from, to) => put(`${BASE}/${id}/project`, { from, to }, { dedupe: false, _silent: true, _skipRetry: true }),
    getProjectKnowledge: (projectId, config = {}) =>
        get(`/api/agent/projects/${projectId}/knowledge`, undefined, {
            dedupe: false,
            _silent: true,
            ...config,
        }),
    getProjectDocument: (projectId, path, version, config = {}) =>
        get(`/api/agent/projects/${projectId}/documents`, undefined, {
            params: version ? { path, version } : { path },
            dedupe: false,
            _silent: true,
            ...config,
        }),
    saveProjectDocument: (projectId, payload, config = {}) =>
        put(`/api/agent/projects/${projectId}/documents`, payload, {
            dedupe: false,
            _silent: true,
            _skipRetry: true,
            ...config,
        }),
    reviewProjectDocument: (projectId, payload, config = {}) =>
        post(`/api/agent/projects/${projectId}/documents/review`, payload, {
            dedupe: false,
            _silent: true,
            _skipRetry: true,
            ...config,
        }),
    /** 上传麦克风录音并通过服务端 ASR 转写为输入文本。 */
    transcribeSpeech: (file, { language, signal } = {}) =>
        upload("/api/agent/speech/transcribe", file, {
            extraData: language ? { language } : {},
            config: {
                timeout: 60_000,
                _silent: true,
                _skipRetry: true,
                signal,
            },
        }),
    /** 上传一个待随消息发送的图片或文档。 */
    uploadAttachment: (file, onProgress, config) =>
        upload(`${BASE}/attachments`, file, {
            onProgress,
            config: { _silent: true, timeout: 90_000, ...config },
        }),
    /** Read owner-checked file bytes through the API, independent of OSS browser CORS. */
    readAttachment: async (id, config) => {
        const keyInfo = !config?._bypassCache ? attachmentCacheKey(id) : null;
        if (keyInfo) {
            const cached = await readCachedBinary(keyInfo);
            config?.signal?.throwIfAborted?.();
            if (cached?.bytes) return cached.bytes;
        }
        const bytes = await get(`${BASE}/attachments/${id}/content`, undefined, {
            responseType: "arraybuffer", timeout: 120_000, dedupe: false, _silent: true, ...config,
        });
        if (keyInfo && bytes instanceof ArrayBuffer && bytes.byteLength > 0) {
            // Clone before returning because callers like zipReader transfer (detach) the ArrayBuffer.
            const copy = bytes.slice(0);
            void writeCachedBinary(keyInfo, copy);
        }
        return bytes;
    },
    /** Convert owner-checked Word bytes to a PDF; keep the original download endpoint separate. */
    previewAttachment: (id, config) => post(`${BASE}/attachments/${id}/preview`, undefined, {
        responseType: "arraybuffer", timeout: 120_000, dedupe: false, _silent: true, _skipRetry: true, ...config,
    }),
    /** 会话分页列表，可选按标题搜索。 */
    list: ({ page = 1, size = 30, search, ...config } = {}) => {
        const params = { ...config.params, page, size };
        const normalizedSearch =
            typeof search === "string" ? search.trim() : "";
        if (normalizedSearch) params.search = normalizedSearch;
        else delete params.search;
        return get(BASE, undefined, { ...config, params });
    },
    /** 会话详情，返回 { conversation, messages } */
    get: (id, config) => get(`${BASE}/${id}`, undefined, config),
    enableShare: (id, config) => post(`${BASE}/${id}/share`, {}, { dedupe: false, _silent: true, _skipRetry: true, ...config }),
    getShared: (token, config) => get(`${BASE}/shared/${encodeURIComponent(token)}`, undefined, { _silent: true, dedupe: false, ...config }),
    rename: (id, title, config) => post(`${BASE}/${id}/title`, { title }, config),
    fork: (id, messageId, requestId, content, config) =>
        post(`${BASE}/${id}/fork`, { messageId, requestId, content }, { dedupe: false, ...config }),
    getContext: (id, config) => get(`${BASE}/${id}/context`, undefined, { _silent: true, dedupe: false, ...config }),
    compactContext: (id, config) => post(`${BASE}/${id}/context`, {}, { _silent: true, dedupe: false, _skipRetry: true, ...config }),
    /** 消息列表 */
    getMessages: (id, config) =>
        get(`${BASE}/${id}/messages`, undefined, config),
    /**
     * 发送消息并消费流式事件（一轮 agent loop）。
     *
     * deepThinking 打开时后端才允许为"把计划做完"多花自检轮次：更完整但更慢，
     * 所以由用户在输入框自己选，默认关闭。
     */
    sendMessageStream: (
        id,
        content,
        attachments,
        onEvent,
        { clientTurnId, edit, model, allowPaidEdit: _obsolete, ...config } = {},
        _deepThinking = false,
    ) => {
        const effectiveModel =
            typeof model === "string" && model.trim()
                ? model.trim()
                : readSelectedChatModel();
        const effort = readEffort(effectiveModel);
        return postStream(
            `${BASE}/${id}/messages/stream`,
            checkedMessage({
                content,
                attachments: attachments?.map(file => ({ id: file.id })),
                deepThinking: Boolean(_deepThinking),
                ...(effort ? { reasoningEffort: effort } : {}),
                ...runtimeMentions(content),
                ...(effectiveModel ? { model: effectiveModel } : {}),
                ...(edit ? { edit } : {}),
                ...(clientTurnId ? { clientTurnId } : {}),
                locale: (
                    i18n.resolvedLanguage ||
                    i18n.language ||
                    "zh"
                ).startsWith("en")
                    ? "en"
                    : "zh",
                replyLanguage: getReplyLanguage(),
                timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
            }),
            { onEvent, ...config },
        );
    },
    /** 补充当前轮次的文字要求，不创建新的执行轮次。 */
    steer: (id, target) =>
        post(`${BASE}/${id}/messages?steer=1`, target, {
            _silent: true,
            dedupe: false,
            _skipRetry: true,
        }),

    /** 请求停止当前正在执行的一轮 */
    cancel: (id, target, config) => post(`${BASE}/${id}/cancel`, target, config),
    /** Reads durable approval requests so a reload can restore a paused action. */
    listApprovals: (id, config) =>
        get(`${BASE}/${id}/approvals`, undefined, config),
    /** Decides one persisted action without creating a new tool invocation. */
    decideApproval: (
        id,
        approvalId,
        approved,
        reason,
        location,
        config,
        localPublishResult,
    ) =>
        post(
            `${BASE}/${id}/approvals/${approvalId}/decision`,
            {
                approved,
                reason,
                ...(location ? { location } : {}),
                ...(localPublishResult ? { localPublishResult } : {}),
            },
            {
                timeout: 90_000,
                ...config,
            },
        ),
    /** 上报已读：清掉列表上的“生成完成”提醒，不改变会话排序时间 */
    markRead: (id, config) => post(`${BASE}/${id}/read`, undefined, config),
    /** 置顶会话 */
    pin: (id, config) => post(`${BASE}/${id}/pin`, undefined, config),
    /** 取消置顶 */
    unpin: (id, config) => del(`${BASE}/${id}/pin`, undefined, config),
    /** 订阅可续传事件流（断线恢复用），支持 Last-Event-ID 游标 */
    subscribeEvents: (id, afterEventId, onEvent, config) =>
        getStream(`${BASE}/${id}/events`, {
            ...config,
            onEvent,
            params: afterEventId
                ? { ...config?.params, afterEventId }
                : config?.params,
            headers: afterEventId
                ? { ...config?.headers, "Last-Event-ID": String(afterEventId) }
                : config?.headers,
        }),
};

export const normalizeAgentConversationPage = (response) => {
    if (Array.isArray(response)) {
        return {
            items: response,
            page: 1,
            size: response.length,
            hasMore: false,
        };
    }
    return {
        items: Array.isArray(response?.items) ? response.items : [],
        page: Number.isInteger(response?.page) ? response.page : 1,
        size: Number.isInteger(response?.size) ? response.size : 30,
        hasMore: Boolean(response?.hasMore),
    };
};

/** 把后端消息体解析为渲染友好的对象，供页面直接使用 */
export const parseToolPayload = (content) => {
    if (!content) return null;
    try {
        return JSON.parse(content);
    } catch {
        return null;
    }
};
