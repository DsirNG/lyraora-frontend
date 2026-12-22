/**
 * Public capabilities exposed by the blog feature.
 */
export { default as AgentPreviewPanel } from "./components/agent/AgentPreviewPanel";
export { default as BlogMarkdown } from "./components/BlogMarkdown";
export {
    default as WechatMpPreview,
    PreviewStyleSwitch,
} from "./components/WechatMpPreview";
export { NotificationProvider } from "./context/NotificationContext";
import { lazy } from "react";
export const preloadBlogManagePage = () => import("./pages/BlogManagePage");
export const preloadBlogPlansPage = () => import("./pages/BlogPlans");
export const preloadBlogPublishPage = () => import("./pages/BlogPublish");
export const BlogManagePage = lazy(preloadBlogManagePage);
export {
    getBlogAgentTask,
    getArticleDraft,
    listArticleCategories,
    saveArticleDraft,
    listBlogPlans,
    listMyBlogs,
    publishBlogAgentTask,
} from "./capabilities";

export const BlogPlansPage = lazy(preloadBlogPlansPage);
export const BlogPlanDetailPage = lazy(() => import("./pages/BlogPlanDetail"));
export const BlogPublishPage = lazy(preloadBlogPublishPage);
