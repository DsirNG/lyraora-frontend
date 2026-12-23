import { lazy } from "react";
/** Public capabilities exposed by external publishing integrations. */
export const CsdnAuthorizationPanel = lazy(() => import("./components/CsdnAuthorizationPanel"));
export const CsdnSyncDialog = lazy(() => import("./components/CsdnSyncDialog"));
export const JuejinAuthorizationPanel = lazy(() => import("./components/JuejinAuthorizationPanel"));
export const PlatformConnectionsPanel = lazy(() => import("./components/PlatformConnectionsPanel"));
export const JuejinSyncDialog = lazy(() => import("./components/JuejinSyncDialog"));

export { getPlatformLogoSrc } from "./platformLogos";
export {
    CLOUD_PUBLISHING_PLATFORMS,
    EXTENSION_DOWNLOAD_URL,
    EXTENSION_FILENAME,
    getLocalSyncDetails,
    getLocalSyncedPlatforms,
    LOCAL_PUBLISHING_PLATFORMS,
    markLocalPlatformSynced,
    PUBLISHING_PLATFORMS,
    PUBLISHING_TRACK,
} from "./platformCatalog";
export {
    authorizeTavilyConsoleSession,
    checkLocalPlatformAuthStatuses,
    getPlatformConnectorInfo,
    openLocalPlatformLogin,
    syncArticleViaLocalConnector,
} from "./connectorBridge";
export { wechatMpService } from "./services/publishingService";
