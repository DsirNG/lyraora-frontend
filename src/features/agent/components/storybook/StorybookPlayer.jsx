import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Download, RefreshCw } from "lucide-react";
import Button from "@shared/ui/primitives/Button";
import LoadingSpinner from "@shared/ui/feedback/LoadingSpinner";
import { useToast } from "@shared/hooks/useToast";
import { isRequestCancelled } from "@api";
import { agentConversationService } from "../../services/agentConversationService";

export default function StorybookPlayer({ id, title }) {
    const { t } = useTranslation();
    const toast = useToast();
    const [url, setUrl] = useState("");
    const [attempt, retry] = useState(0);
    const [failed, fail] = useState(false);
    useEffect(() => {
        let resource;
        const controller = new AbortController();
        const { signal } = controller;
        agentConversationService
            .readAttachment(id, { signal, _bypassCache: attempt > 0 })
            .then((bytes) => {
                if (signal.aborted) return;
                resource = URL.createObjectURL(
                    new Blob([bytes], { type: "video/mp4" }),
                );
                setUrl(resource);
            })
            .catch((error) => {
                if (signal.aborted) return;
                fail(true);
                if (!isRequestCancelled(error))
                    toast.error(t("storybook.error"));
            });
        return () => {
            controller.abort();
            if (resource) URL.revokeObjectURL(resource);
        };
    }, [id, attempt, t, toast]);
    const download = () => {
        const link = document.createElement("a");
        link.download = title.replace(/[\\/:*?"<>|]/g, "_") + ".mp4";
        link.href = url;
        link.click();
    };
    return (
        <section
            aria-label={title}
            className="my-3 w-full max-w-3xl overflow-hidden rounded-2xl border border-border bg-surface-elevated shadow-subtle"
        >
            <div className="grid aspect-video place-items-center bg-surface-muted">
                {failed ? (
                    <Button
                        icon={RefreshCw}
                        variant="outline"
                        size="sm"
                        onClick={() => {
                            fail(false);
                            setUrl("");
                            retry((n) => n + 1);
                        }}
                    >
                        {t("storybook.retry")}
                    </Button>
                ) : url ? (
                    <video
                        aria-label={title}
                        className="h-full w-full"
                        src={url}
                        controls
                        playsInline
                        muted
                        autoPlay
                        onError={() => {
                            fail(true);
                            toast.error(t("storybook.error"));
                        }}
                    />
                ) : (
                    <LoadingSpinner />
                )}
            </div>
            <div className="flex items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                    <div className="text-caption text-ink-muted">
                        {t("storybook.brand")}
                    </div>
                    <h3 className="truncate text-body font-semibold text-ink">
                        {title}
                    </h3>
                </div>
                <Button
                    size="sm"
                    variant="outline"
                    className="shrink-0"
                    icon={Download}
                    disabled={!url}
                    onClick={download}
                >
                    {t("storybook.download")}
                </Button>
            </div>
        </section>
    );
}
