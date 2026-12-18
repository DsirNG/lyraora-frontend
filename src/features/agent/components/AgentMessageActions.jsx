import { useEffect, useId, useRef, useState } from "react";
import { Check, Copy, Pencil, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { useTranslation } from "react-i18next";
import Button from "@shared/ui/primitives/Button";
import { isRequestCancelled } from "@api";
import { agentTtsService } from "../services/agentTtsService";

// Only one reply speaks at a time across the conversation.
const TTS_PLAY_EVENT = "dinqor:agent-tts-play";

export default function AgentMessageActions({
    content,
    role,
    isStreaming,
    onEdit,
    onRegenerate,
}) {
    const { t } = useTranslation();
    const [status, setStatus] = useState("");
    // idle | loading (synthesizing) | speaking (Azure audio or browser voice)
    const [speechState, setSpeechState] = useState("idle");
    const pending = useRef(false);
    const instanceId = useId();
    const audioRef = useRef(null);
    const objectUrlRef = useRef(null);
    const abortRef = useRef(null);
    const requestSeqRef = useRef(0);

    useEffect(() => {
        if (status !== "copied" && status !== "error") return;
        const timer = window.setTimeout(() => setStatus(""), 2000);
        return () => window.clearTimeout(timer);
    }, [status]);

    const releaseAudio = () => {
        if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current.onended = null;
            audioRef.current.onerror = null;
            audioRef.current = null;
        }
        if (objectUrlRef.current) {
            URL.revokeObjectURL(objectUrlRef.current);
            objectUrlRef.current = null;
        }
    };

    const stopSpeech = () => {
        requestSeqRef.current += 1;
        abortRef.current?.abort();
        abortRef.current = null;
        releaseAudio();
        window.speechSynthesis?.cancel();
        setSpeechState("idle");
    };

    // Another message started speaking: stop this one.
    useEffect(() => {
        const onOtherPlay = (event) => {
            if (event.detail !== instanceId) stopSpeech();
        };
        window.addEventListener(TTS_PLAY_EVENT, onOtherPlay);
        return () => window.removeEventListener(TTS_PLAY_EVENT, onOtherPlay);
        // stopSpeech only touches refs and setState, safe to bind once.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [instanceId]);

    useEffect(() => {
        return () => {
            requestSeqRef.current += 1;
            abortRef.current?.abort();
            releaseAudio();
            window.speechSynthesis?.cancel();
        };
    }, []);

    if (!content || isStreaming) return null;

    const copy = async () => {
        if (pending.current) return;
        pending.current = true;
        setStatus("pending");
        try {
            await navigator.clipboard.writeText(content);
            setStatus("copied");
        } catch {
            setStatus("error");
        } finally {
            pending.current = false;
        }
    };

    const speakWithBrowser = () => {
        if (!window.speechSynthesis) {
            setSpeechState("idle");
            return;
        }
        const utterance = new SpeechSynthesisUtterance(content);
        utterance.lang = document.documentElement.lang || "zh-CN";
        utterance.onend = () => setSpeechState("idle");
        utterance.onerror = () => setSpeechState("idle");
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utterance);
        setSpeechState("speaking");
    };

    const toggleSpeech = async () => {
        if (speechState !== "idle") {
            stopSpeech();
            return;
        }
        window.dispatchEvent(
            new CustomEvent(TTS_PLAY_EVENT, { detail: instanceId }),
        );
        const seq = requestSeqRef.current + 1;
        requestSeqRef.current = seq;
        const controller = new AbortController();
        abortRef.current = controller;
        setSpeechState("loading");
        try {
            // Azure voice first (click-to-play only, protecting the shared
            // free quota); any failure falls back to browser read-aloud.
            const blob = await agentTtsService.synthesize(content, {
                signal: controller.signal,
            });
            if (requestSeqRef.current !== seq) return;
            if (!blob || blob.size === 0 || blob.type.includes("json")) {
                throw new Error("TTS synthesis unavailable");
            }
            const objectUrl = URL.createObjectURL(blob);
            objectUrlRef.current = objectUrl;
            const audio = new Audio(objectUrl);
            audioRef.current = audio;
            audio.onended = () => {
                releaseAudio();
                setSpeechState("idle");
            };
            audio.onerror = () => {
                releaseAudio();
                if (requestSeqRef.current === seq) speakWithBrowser();
            };
            await audio.play();
            if (requestSeqRef.current !== seq) {
                releaseAudio();
                return;
            }
            setSpeechState("speaking");
        } catch (error) {
            if (requestSeqRef.current !== seq || isRequestCancelled(error)) {
                return;
            }
            releaseAudio();
            speakWithBrowser();
        } finally {
            if (abortRef.current === controller) abortRef.current = null;
        }
    };

    const label = t(status === "copied" ? "common.copied" : "common.copy");
    const speechLabel = t(
        speechState === "loading"
            ? "blog.agentChat.synthesizingVoice"
            : speechState === "speaking"
              ? "blog.agentChat.stopReading"
              : "blog.agentChat.readAloud",
    );
    return (
        <div
            className={`flex items-center gap-0.5 ${role === "user" ? "justify-end" : "justify-start"}`}
        >
            <Button
                variant="ghost"
                size="xs"
                icon={status === "copied" ? Check : Copy}
                loading={status === "pending"}
                onClick={copy}
                aria-label={label}
                title={label}
            />
            {role === "assistant" && onRegenerate ? (
                <Button
                    variant="ghost"
                    size="xs"
                    icon={RotateCcw}
                    onClick={() => onRegenerate(content)}
                    aria-label={t("blog.agentChat.regenerate")}
                    title={t("blog.agentChat.regenerate")}
                />
            ) : null}
            {role === "assistant" ? (
                <Button
                    variant="ghost"
                    size="xs"
                    icon={speechState === "speaking" ? VolumeX : Volume2}
                    loading={speechState === "loading"}
                    onClick={toggleSpeech}
                    aria-label={speechLabel}
                    title={speechLabel}
                />
            ) : null}
            {role === "user" && onEdit ? (
                <Button
                    variant="ghost"
                    size="xs"
                    icon={Pencil}
                    onClick={() => onEdit(content)}
                    aria-label={t("blog.agentChat.editMessage")}
                    title={t("blog.agentChat.editMessage")}
                />
            ) : null}
            <span
                role="status"
                className={
                    status === "error" ? "text-caption text-danger" : "sr-only"
                }
            >
                {status === "error"
                    ? t("common.copyFailed")
                    : status === "copied"
                      ? label
                      : ""}
            </span>
        </div>
    );
}
