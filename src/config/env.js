/**
 * 环境变量配置
 * 统一管理 Vite 环境变量，提供类型提示和默认值
 */

const env = import.meta.env;

/** 国内入口域名：静态资源与 API 均由国内服务器（dxd）就近提供，海外仍走 Cloudflare。 */
const CN_ENTRY_API_ORIGINS = {
    "lyraora.com": "https://api.dinqor.cn",
    "www.lyraora.com": "https://api.dinqor.cn",
    "dinqor.cn": "https://api.dinqor.cn",
    "www.dinqor.cn": "https://api.dinqor.cn",
    "app.dsircity.top": "https://app.dsircity.top",
};

/** 按当前访问域名选择 API 地址；其它域名沿用构建时配置，SSR/测试环境无 window 时同样回退。 */
export function resolveApiBaseUrl(configured, hostname) {
    const key = hostname?.toLowerCase();
    if (key && Object.hasOwn(CN_ENTRY_API_ORIGINS, key)) {
        return CN_ENTRY_API_ORIGINS[key];
    }
    return configured;
}

export const ENV_CONFIG = {
    /** 是否为开发环境 */
    IS_DEV: env.DEV,

    /** 是否为生产环境 */
    IS_PROD: env.PROD,

    /** 当前运行模式 (development/production) */
    MODE: env.MODE,

    /** API 基础路径 */
    BASE_URL: resolveApiBaseUrl(
        import.meta.env.VITE_API_BASE_URL,
        typeof window === "undefined" ? undefined : window.location?.hostname,
    ),

    /** 对外规范 API 地址（MCP / OAuth 的 issuer 固定于此，与访问入口无关） */
    CANONICAL_API_URL: import.meta.env.VITE_API_BASE_URL,

    /** 请求超时时间 */
    TIMEOUT: Number(env.VITE_REQUEST_TIMEOUT) || 15000,

    /** OSS 访问路径 */
    OSS_DOMAIN:
        env.VITE_OSS_DOMAIN ||
        "https://food-cinder.oss-cn-beijing.aliyuncs.com",
};

export default ENV_CONFIG;
