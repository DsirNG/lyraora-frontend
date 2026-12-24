/**
 * 认证数据服务
 * Auth Data Service
 */

import { post, get, put, tokenStorage } from "@api";

const BASE = "/api/auth";

const persistTokenResponse = (res) => {
    if (res?.accessToken) {
        tokenStorage.setToken(res.accessToken, { notify: false });
        tokenStorage.setRefreshToken(res.refreshToken);
        localStorage.setItem("user_info", JSON.stringify(res.userInfo));
        window.dispatchEvent(
            new CustomEvent("auth:login", {
                detail: { user: res.userInfo },
            }),
        );
    }
    return res;
};

const smsRequestConfig = { _sensitive: true, _silent: true, _retry: 0, _skipRetry: true, _skipAuthRecovery: true, dedupe: false };

export const authService = {
    smsConfig: (config) => get(`${BASE}/sms/config`, undefined, { ...smsRequestConfig, ...config }),
    smsSend: (data, config) => post(`${BASE}/sms/send`, data, { ...smsRequestConfig, ...config }),
    smsLogin: async (data, config) => {
        const response = await post(`${BASE}/sms/login`, data, { ...smsRequestConfig, ...config });
        if (config?.signal?.aborted) return null;
        return persistTokenResponse(response);
    },
    phoneBind: async (data, config) => {
        const response = await post(`${BASE}/phone/bind`, data, { ...smsRequestConfig, ...config });
        if (config?.signal?.aborted) return null;
        return persistTokenResponse(response);
    },
    phoneConfirmLink: async (data, config) => {
        const response = await post(`${BASE}/phone/confirm-link`, data, { ...smsRequestConfig, ...config });
        if (config?.signal?.aborted) return null;
        return persistTokenResponse(response);
    },
    qrCreate: () => post(`${BASE}/qr/create`, undefined, { _silent: true, _sensitive: true }),
    qrStatus: (ticket) =>
        get(`${BASE}/qr/status`, { ticket }, { _silent: true, _sensitive: true, dedupe: false }),
    qrExchange: async (ticket, exchangeCode) => {
        const res = await post(`${BASE}/qr/exchange`, undefined, {
            params: { ticket, exchangeCode },
            _silent: true,
            _sensitive: true,
        });
        return persistTokenResponse(res);
    },
    /**
     * 发送邮箱验证码
     * GET /api/auth/code
     *
     * @param {string} email
     * @returns {Promise<void>}
     */
    sendCode: (email, purpose = "login") => {
        return get(`${BASE}/code`, { email, purpose }, { _sensitive: true });
    },

    /** Reset a forgotten password after the email verification code is checked. */
    resetPassword: (data) =>
        post(`${BASE}/reset-password`, data, {
            _sensitive: true,
            _skipRetry: true,
            dedupe: false,
        }),

    /** Change the signed-in user's password after verifying the current one. */
    changePassword: (data) =>
        put(`${BASE}/password`, data, {
            _sensitive: true,
            _skipRetry: true,
            dedupe: false,
        }),

    /** Bind or update the signed-in user's email after verifying the 6-digit code. */
    updateEmail: (data) =>
        put(`${BASE}/email`, data, {
            _sensitive: true,
            _skipRetry: true,
            dedupe: false,
        }),

    /**
     * 登录（支持密码或验证码）
     * POST /api/auth/login
     *
     * @param {Object} data - { account, password, code, type }
     * @returns {Promise<Object>} TokenResponse { accessToken, refreshToken, userInfo }
     */
    login: async (data) => {
        const res = await post(`${BASE}/login`, data, { _sensitive: true });
        return persistTokenResponse(res);
    },

    /**
     * 登出
     * POST /api/auth/logout
     */
    logout: async () => {
        const refreshToken = tokenStorage.getRefreshToken();
        try {
            // 主动登出：跳过过期恢复逻辑，避免误弹「登录已过期」
            await post(
                `${BASE}/logout`,
                { refreshToken },
                {
                    _silent: true,
                    _sensitive: true,
                    _skipAuthRecovery: true,
                },
            );
        } finally {
            // tokenStorage.clear 同步清除 access/refresh/user_info
            tokenStorage.clear();
            window.dispatchEvent(
                new CustomEvent("auth:logout", {
                    detail: { reason: "logout" },
                }),
            );
        }
    },

    /**
     * 获取当前用户信息
     * GET /api/auth/me
     */
    getCurrentUser: () => {
        return get(`${BASE}/me`, undefined, { _sensitive: true });
    },

    /**
     * 更新账户信息（昵称 / 头像）
     * PUT /api/auth/profile，返回更新后的 UserInfo
     *
     * @param {Object} data - { nickname, avatar }
     * @returns {Promise<Object>} UserInfo
     */
    updateProfile: (data) => {
        return put(`${BASE}/profile`, data);
    },

    /**
     * 应用启动时校验当前浏览器保存的会话。
     * /me 发生 401 时由共享 HTTP 层携带当前 refresh token 静默刷新并重试；
     * 刷新失败时也由该层统一清理当前会话并派发 auth:logout。
     */
    checkCurrentSession: async (config) => {
        if (!tokenStorage.getToken() && !tokenStorage.getRefreshToken())
            return null;
        return get(`${BASE}/me`, undefined, {
            _silent: true,
            _sensitive: true,
            dedupe: false,
            ...config,
        });
    },

    /**
     * 获取本地存储的用户信息
     */
    getLocalUserInfo: () => {
        const info = localStorage.getItem("user_info");
        return info ? JSON.parse(info) : null;
    },

    /** Persist only user information that has passed the provider's session fence. */
    setLocalUserInfo: (info) => {
        if (info) localStorage.setItem("user_info", JSON.stringify(info));
        else localStorage.removeItem("user_info");
    },

    /**
     * 检查是否已登录
     */
    isLoggedIn: () => {
        return !!tokenStorage.getToken();
    },

    /** Whether the browser has credentials that can restore a protected session. */
    hasSessionCredentials: () => {
        return !!(tokenStorage.getToken() || tokenStorage.getRefreshToken());
    },
};
