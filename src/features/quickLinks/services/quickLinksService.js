import { get, post, put, delete as del } from "@api";

export const quickLinksService = {
    listPublic: (config) => get("/api/quick-links", undefined, config),
    listAdmin: (config) => get("/api/admin/quick-links", undefined, config),
    create: (payload, config) => post("/api/admin/quick-links", payload, config),
    update: (id, payload, config) =>
        put(`/api/admin/quick-links/${encodeURIComponent(id)}`, payload, config),
    remove: (id, config) =>
        del(`/api/admin/quick-links/${encodeURIComponent(id)}`, undefined, config),
};

export default quickLinksService;
