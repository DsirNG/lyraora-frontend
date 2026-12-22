export const partLabels = t => Object.fromEntries(
    "parts explode assemble distance play stop part all hide solo export restore other single failed".split(" ")
        .map(key => [key,t("blog.agentChat.model3d."+key)]));
