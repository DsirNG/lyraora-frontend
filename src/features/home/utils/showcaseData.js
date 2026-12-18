/**
 * Pure domain helpers and static descriptors for the Lyraora official website.
 * Kept free of UI/i18n side effects so they can be verified directly with node:test.
 */

export const WORKFLOW_IDS = ["ppt", "documents", "visual", "reasoning"];

export const DOCUMENT_FORMATS = ["docx", "pdf", "html", "code"];

export const PLATFORM_LOGOS = [
    {
        id: "wechat",
        logo: "/assets/platform-logos/wechat.svg",
        mode: "cloud",
    },
    {
        id: "csdn",
        logo: "/assets/platform-logos/csdn.svg",
        mode: "cloud",
    },
    {
        id: "juejin",
        logo: "/assets/platform-logos/juejin.svg",
        mode: "cloud",
    },
    {
        id: "zhihu",
        logo: "/assets/platform-logos/zhihu.svg",
        mode: "local",
    },
    {
        id: "xiaohongshu",
        logo: "/assets/platform-logos/xiaohongshu.svg",
        mode: "local",
    },
    {
        id: "bilibili",
        logo: "/assets/platform-logos/bilibili.svg",
        mode: "local",
    },
    {
        id: "weibo",
        logo: "/assets/platform-logos/sinaweibo.svg",
        mode: "local",
    },
    {
        id: "alibabacloud",
        logo: "/assets/platform-logos/alibabacloud.svg",
        mode: "local",
    },
];

export const PLATFORM_METRICS = [
    { id: "tools", value: "27+" },
    { id: "platforms", value: "8" },
    { id: "modalities", value: "4" },
    { id: "clients", value: "2" },
];

export const DEMO_QUIZ_CORRECT_OPTION = "b";

/**
 * Resolves the primary workspace route based on authentication state.
 */
export function getWorkspaceEntryPath(isAuthenticated) {
    return isAuthenticated ? "/app" : "/app";
}

/**
 * Resolves the secondary account route based on authentication state.
 */
export function getAccountEntryPath(isAuthenticated) {
    return isAuthenticated ? "/creator" : "/login";
}

/**
 * Normalizes a requested workflow ID to a supported tab ID.
 */
export function resolveActiveWorkflow(candidateId) {
    return WORKFLOW_IDS.includes(candidateId) ? candidateId : WORKFLOW_IDS[0];
}

/**
 * Clamps a slide index within [0, total - 1].
 */
export function clampSlideIndex(index, total = 3) {
    if (!Number.isFinite(index) || total <= 0) return 0;
    return Math.max(0, Math.min(Math.trunc(index), total - 1));
}

/**
 * Evaluates a user's answer in the interactive landing-page quiz preview.
 */
export function evaluateDemoQuiz(selectedOption) {
    if (!selectedOption) {
        return { answered: false, isCorrect: false };
    }
    return {
        answered: true,
        isCorrect: selectedOption === DEMO_QUIZ_CORRECT_OPTION,
    };
}

/**
 * Computes the next theme mode when toggling between light and dark.
 */
export function resolveNextTheme(currentResolvedTheme) {
    return currentResolvedTheme === "dark" ? "light" : "dark";
}

/**
 * Splits CJK comma/semicolon-separated display titles into natural phrase clauses
 * so multi-line headlines break cleanly after punctuation instead of splitting words
 * like "而 / 是" or leaving 1-character orphans like "链 / 路".
 */
export function splitBalancedHeadlineClauses(text) {
    const raw = String(text ?? "").trim();
    if (!raw) return [];
    const parts = raw.match(/[^，、；：]+[，、；：]?/g);
    if (!parts || parts.length <= 1) {
        return [raw];
    }
    return parts.map((segment) => segment.trim()).filter(Boolean);
}

