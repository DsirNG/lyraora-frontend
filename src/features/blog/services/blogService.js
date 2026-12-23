/**
 * 博客数据服务（对接后端 REST API）
 * Blog Data Service - connects to Spring Boot backend
 *
 * 已迁移至企业级 axios 封装 / Migrated to enterprise axios http client
 * @module blog/services
 */

import { delete as del, get, patch, post, put } from "@api";

const BASE = "/api/blog";

/** 只有明确选了投放形态才带请求体，避免把 undefined 写成 JSON 字段。 */
const deliveryBody = (delivery, force, includeSourceLink) => {
    const body = {};
    if (includeSourceLink) body.includeSourceLink = true;
    if (delivery === "draft" || delivery === "published") body.delivery = delivery;
    // 重新同步：只对支持原地覆盖的平台（掘金 / 公众号草稿）生效，服务端会再校验一次。
    if (force === true) body.force = true;
    return Object.keys(body).length ? body : undefined;
};

export const BLOG_STATUS = {
    DRAFT: 0,
    PUBLISHED: 1,
    TRASH: -1,
};

export const blogService = {
    /**
     * 发布博客或保存草稿（publish=false）
     * POST /api/blog/posts
     */
    publishBlog: (blogData, config) => {
        return post(`${BASE}/posts`, blogData, config);
    },
    getPublishStatus: (requestId, config) =>
        get(`${BASE}/posts/publish-status`, { requestId }, config),

    /**
     * 我的文章管理列表
     * GET /api/blog/posts/mine?status=&search=&page=&size=
     * status 不传 = 草稿+已发布；0 草稿；1 已发布；-1 回收站
     */
    getMyBlogs: ({ status, search = "", page = 1, size = 10 } = {}, config) => {
        const params = Object.fromEntries(
            Object.entries({ status, search, page, size }).filter(
                ([, v]) => v !== "" && v !== undefined && v !== null,
            ),
        );
        return get(`${BASE}/posts/mine`, params, config);
    },

    /** GET /api/blog/posts/mine/{id} */
    getMyBlogById: (id, config) =>
        get(`${BASE}/posts/mine/${id}`, undefined, config),

    /**
     * 平台账号下的文章列表（不限于本站同步过去的）
     * GET /api/blog/posts/mine?platform=csdn|juejin&kind=published|draft&cursor=&size=
     * postId 非空表示这篇文章是本站同步过去的。
     */
    getPlatformArticles: (
        { platform, kind, cursor, size = 20 } = {},
        config,
    ) => {
        const params = Object.fromEntries(
            Object.entries({ platform, kind, cursor, size }).filter(
                ([, v]) => v !== "" && v !== undefined && v !== null,
            ),
        );
        return get(`${BASE}/posts/mine`, params, config);
    },

    /**
     * DELETE /api/blog/posts/mine/{platform}/articles?externalId=&kind=
     * 直接删除平台账号下的文章；这些文章可能从未经过本站，所以按平台自己的标识定位，
     * 也不触碰本站的同步记录。公众号不支持。
     */
    deletePlatformArticle: ({ platform, externalId, kind = "published" } = {}, config) =>
        del(`${BASE}/posts/mine/${platform}/articles`, { externalId, kind }, config),

    /** POST /api/blog/posts/{id}/sync/csdn */
    /**
     * POST /api/blog/posts/{id}/sync/{platform}
     * `delivery` 决定云端落成草稿还是直接公开；不传则按平台原有默认形态。
     */
    syncToCsdn: (id, delivery, config, force, includeSourceLink) =>
        post(`${BASE}/posts/${id}/sync/csdn`, deliveryBody(delivery, force, includeSourceLink), config),

    /** POST /api/blog/posts/{id}/sync/juejin */
    syncToJuejin: (id, delivery, config, force, includeSourceLink) =>
        post(`${BASE}/posts/${id}/sync/juejin`, deliveryBody(delivery, force, includeSourceLink), config),

    /** POST /api/blog/posts/{id}/sync/wechat_mp */
    syncToWechatMp: (id, delivery, config, force) =>
        post(`${BASE}/posts/${id}/sync/wechat_mp`, deliveryBody(delivery, force), config),

    /**
     * DELETE /api/blog/posts/{id}/sync/{platform}
     * 取消同步：删除该平台上的这篇文章并清掉同步记录。
     */
    unsyncFrom: (id, platform, config) =>
        del(`${BASE}/posts/${id}/sync/${platform}`, undefined, config),

    /** PUT /api/blog/posts/{id} */
    updateBlog: (id, blogData, config) =>
        put(`${BASE}/posts/${id}`, blogData, config),

    /** PATCH /api/blog/posts/{id}/status */
    updateBlogStatus: (id, status, config) =>
        patch(`${BASE}/posts/${id}/status`, { status }, config),

    /** DELETE /api/blog/posts/{id} — soft delete → trash */
    softDeleteBlog: (id, config) =>
        del(`${BASE}/posts/${id}`, undefined, config),

    /** DELETE /api/blog/posts/{id}/permanent — only from trash */
    permanentlyDeleteBlog: (id, config) =>
        del(`${BASE}/posts/${id}/permanent`, undefined, config),

    /**
     * 获取博客列表（支持搜索、分类、标签筛选，支持分页）
     * GET /api/blog/posts?search=&category=&tag=&page=1&size=10
     */
    getBlogs: (
        { search = "", category = "", tag = "", page = 1, size = 10 } = {},
        config,
    ) => {
        const params = Object.fromEntries(
            Object.entries({ search, category, tag, page, size }).filter(
                ([, v]) => v !== "" && v !== undefined && v !== null,
            ),
        );
        return get(`${BASE}/posts`, params, config);
    },

    getRecentBlogs: (limit = 5, config) => {
        return get(`${BASE}/posts/recent`, { limit }, config);
    },

    getBlogById: (id, config) => {
        return get(`${BASE}/posts/${id}`, undefined, config);
    },

    getCategories: (config) => {
        return get(`${BASE}/categories`, undefined, config);
    },

    getAllTags: (config) => {
        return get(`${BASE}/tags`, undefined, config);
    },

    getPopularTags: (limit = 8, config) => {
        return get(`${BASE}/tags/popular`, { limit }, config);
    },

    recordView: (id, config) => {
        return post(`${BASE}/posts/${id}/view`, undefined, config);
    },
};
