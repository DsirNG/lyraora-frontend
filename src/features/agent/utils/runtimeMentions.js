import { readPresentationReferences } from "./presentationReferences.js";

// Mentions are routing hints only. The server checks names against the current turn.
export function runtimeMentions(content) {
    const requestedTools = new Set();
    const requestedCapabilities = new Set();
    for (const [, mention] of readPresentationReferences(String(content ?? "")).text.matchAll(
        /(?:^|\s)@(AI绘本|绘本|3D建模|[a-zA-Z0-9_-]{1,64})(?=$|[\s,，.。!！?？;；:：])/gu,
    )) {
        if (mention.startsWith("pack_") && mention.length > 5) {
            requestedCapabilities.add(mention.slice(5));
        } else if (mention === "AI绘本" || mention === "绘本") {
            requestedTools.add("create_storybook");
        } else if (mention === "3D建模") {
            requestedTools.add("generate_3d_model");
        } else if (mention.includes("_")) {
            requestedTools.add(mention);
        }
    }
    return {
        ...(requestedTools.size && { requestedTools: [...requestedTools] }),
        ...(requestedCapabilities.size && { requestedCapabilities: [...requestedCapabilities] }),
    };
}
