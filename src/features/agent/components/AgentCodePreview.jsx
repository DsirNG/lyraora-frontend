import React from "react";
import { HtmlSandboxPreview } from "@features/htmlPreview";
import AbcSheetMusicPreview from "./AbcSheetMusicPreview";

const ModelPreview = React.lazy(() => import("./ModelPreview"));

export default function AgentCodePreview(props) {
    const lang = String(props?.language || "").toLowerCase();
    if (lang === "sculta" || lang === "lyraform") {
        return <React.Suspense fallback={<div className="h-64 animate-pulse bg-surface-muted" />}>
            <ModelPreview key={props.code} code={props.code} />
        </React.Suspense>;
    }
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
