export const RUNTIME_OWNERS = [
    "shared",
    "gateway",
    "core",
    "agent",
    "document-service",
    "code-sandbox",
    "payment",
    "content-automation",
    "platform-integration",
    "bloghtml-preview",
    "sms",
];

export const OWNER_CONFIG_SECTIONS = {
    shared: ["all", "runtime", "storage", "mail"],
    gateway: ["runtime"],
    core: ["all", "runtime", "storage", "models", "search", "billing", "wechat", "platform"],
    agent: ["all", "runtime", "storage", "models", "search"],
    "document-service": ["runtime"],
    "code-sandbox": ["runtime"],
    payment: ["all", "payment"],
    "content-automation": ["all", "storage", "mail"],
    "platform-integration": ["all", "runtime", "storage", "mail", "platform", "publishing"],
    "bloghtml-preview": ["all", "runtime", "storage"],
    sms: ["all", "runtime"],
};

export function resolveOwnerConfigSection(owner, requestedSection) {
    const allowed = OWNER_CONFIG_SECTIONS[owner] || ["runtime"];
    if (requestedSection && allowed.includes(requestedSection)) {
        return requestedSection;
    }
    if (allowed.includes("runtime")) {
        return "runtime";
    }
    return allowed[0];
}

export const SETTINGS_PAGES = {
    "billing-rules": { section: "billing", owners: ["core"] },
    "payment-settings": { section: "payment", owners: ["payment"] },
    "wechat-settings": { section: "wechat", owners: ["core"] },
    "mail-settings": {
        section: "mail",
        owners: ["shared", "content-automation", "platform-integration"],
    },
    "model-defaults": { section: "models", owners: ["agent", "core"] },
    "search-defaults": { section: "search", owners: ["agent", "core"] },
    "platform-settings": {
        section: "platform",
        owners: ["core", "platform-integration"],
    },
    "publishing-settings": {
        section: "publishing",
        owners: ["platform-integration"],
    },
    "storage-compatibility": {
        section: "storage",
        owners: [
            "shared",
            "core",
            "agent",
            "content-automation",
            "platform-integration",
            "bloghtml-preview",
        ],
    },
};
