import { useEffect, useRef, useState } from "react";
import { agentPluginService } from "@features/agent";

const asList = (value) => (Array.isArray(value) ? value : []);

/**
 * Plugin catalog, skills and MCP servers for the chat composer's plugin menu.
 *
 * They only matter while a chat view is on screen, so other views (images, hot topics, articles,
 * plans, publish, authenticator) never trigger these three requests. The plugins page owns and
 * changes the same data, so leaving it marks the lists stale and the next chat visit reloads them;
 * otherwise they load once per session, not on every view switch.
 */
export function useChatPluginLists({ enabled, activeView }) {
    const [lists, setLists] = useState({
        catalogPlugins: [],
        skills: [],
        mcpServers: [],
    });
    const staleRef = useRef(true);

    useEffect(() => {
        if (activeView === "plugins") staleRef.current = true;
    }, [activeView]);

    useEffect(() => {
        if (!enabled || !staleRef.current) return undefined;
        staleRef.current = false;
        let active = true;
        Promise.allSettled([
            agentPluginService.listCatalog(),
            agentPluginService.listSkills(),
            agentPluginService.listMcpServers(),
        ]).then(([catalog, skills, servers]) => {
            if (!active) {
                // Superseded before it resolved: let the next chat visit load them instead.
                staleRef.current = true;
                return;
            }
            setLists((current) => ({
                catalogPlugins:
                    catalog.status === "fulfilled"
                        ? asList(catalog.value)
                        : current.catalogPlugins,
                skills:
                    skills.status === "fulfilled"
                        ? asList(skills.value)
                        : current.skills,
                mcpServers:
                    servers.status === "fulfilled"
                        ? asList(servers.value)
                        : current.mcpServers,
            }));
        });
        return () => {
            active = false;
        };
    }, [enabled, activeView]);

    return lists;
}
