import http from "@api";

const BASE = "/api/bill-studio";

/** 生成一次免水印下载的幂等键（同一文件重复点击不会重复扣费）。 */
export const generateDownloadKey = () => {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        return crypto.randomUUID();
    }
    return `bs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
};

/** base64 转为可下载的 Blob。 */
export const base64ToBlob = (base64, mime) => {
    const binary = atob(base64 || "");
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: mime || "application/octet-stream" });
};

/** 触发浏览器下载。 */
export const saveBlob = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 8000);
};

export const billStudioService = {
    /** 模板清单（公开，匿名可浏览）。 */
    templates: (config) => http.get(`${BASE}/templates`, {}, config),

    /** 当前用户首单免费状态与积分余额。 */
    entitlement: (config) => http.get(`${BASE}/entitlement`, {}, config),

    /** 读取模板可编辑字段清单。 */
    fields: (slug, config) => http.post(`${BASE}/fields`, { slug }, config),

    /** 带水印 PNG 预览（免费）。 */
    preview: (slug, fields, config) => http.post(`${BASE}/preview`, { slug, fields }, config),

    /** 免水印 PDF / PNG 下载（首单免费，之后 5 积分/次）。 */
    export: ({ slug, fields, format, bizKey }, config) =>
        http.post(`${BASE}/export`, { slug, fields, format, bizKey }, config),
};

export default billStudioService;
