import { setEffortCatalog } from "../utils/reasoningEffort";
import { agentConversationService } from "./agentConversationService";

let cachedConfig = null;
let inFlightPromise = null;

/** Returns the already-resolved `/api/agent/config` payload, or null if not ready yet. */
export const getCachedAgentConfig = () => cachedConfig;

/**
 * Starts (or reuses) a single `/api/agent/config` request so app bootstrap can
 * fetch chat availability in parallel with lazy route chunks.
 */
export const prefetchAgentConfig = () => {
    if (cachedConfig !== null) return Promise.resolve(cachedConfig);
    if (inFlightPromise) return inFlightPromise;
    inFlightPromise = agentConversationService
        .getConfig()
        .then((config) => {
            cachedConfig = config || {};
            setEffortCatalog(cachedConfig.availableModels);
            return cachedConfig;
        })
        .catch(() => {
            cachedConfig = null;
            return null;
        })
        .finally(() => {
            inFlightPromise = null;
        });
    return inFlightPromise;
};

/** Clears cached config (used by tests or explicit session resets). */
export const resetAgentConfigCache = () => {
    cachedConfig = null;
    inFlightPromise = null;
};
