import React from "react";
import { HtmlSandboxPreview } from "@features/htmlPreview";
import AbcSheetMusicPreview from "./AbcSheetMusicPreview";

export default function AgentCodePreview(props) {
    const lang = String(props?.language || "").toLowerCase();
    if (lang === "abc") {
        return (
            <AbcSheetMusicPreview
                code={props.code}
                title={props.title}
                fullHeight={props.fullHeight}
            />
        );
    }
    const agentMedia = String(props.code).includes(
        "https://api.xiaodongding.dpdns.org/api/public/blog/media/",
    );
    return (
        <HtmlSandboxPreview
            key={String(agentMedia)}
            {...props}
            agentMedia={agentMedia}
        />
    );
}
