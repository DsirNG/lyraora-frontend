import { lazy } from "react";

const loadQuickLinksPage = () => import("./pages/QuickLinksPage");

export const QuickLinksPage = lazy(loadQuickLinksPage);
export const prefetchQuickLinksPage = () => loadQuickLinksPage();
export { quickLinksService } from "./services/quickLinksService";
export { default as SiteFavicon } from "./components/SiteFavicon";
export { getSiteHostname, parseSafeHttpUrl } from "./utils/url";
