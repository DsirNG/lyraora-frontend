/**
 * PPT 案例清单：只保存稳定标识与分类，标题/风格/提示词全部走 i18n
 * （agent.pptCases.items.<id>.*），封面图在 public/ppt-cases/<id>.webp。
 */
export const PPT_CASE_CATEGORIES = [
    "report",
    "product",
    "finance",
    "brand",
    "culture",
];

export const PPT_CASES = [
    { id: "report-annual", category: "report" },
    { id: "report-kpi", category: "report" },
    { id: "report-strategy", category: "report" },
    { id: "product-agent", category: "product" },
    { id: "product-launch", category: "product" },
    { id: "product-engineering", category: "product" },
    { id: "finance-ic", category: "finance" },
    { id: "finance-research", category: "finance" },
    { id: "brand-fashion", category: "brand" },
    { id: "brand-magazine", category: "brand" },
    { id: "brand-minimal", category: "brand" },
    { id: "brand-programme", category: "brand" },
    { id: "culture-architecture", category: "culture" },
    { id: "culture-museum", category: "culture" },
    { id: "culture-craft", category: "culture" },
    { id: "culture-public", category: "culture" },
];

export const pptCaseImage = (id) => `/ppt-cases/${id}.webp`;
