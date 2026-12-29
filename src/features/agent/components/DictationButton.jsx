import i18n from "@/locales";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { Check, Loader2, Mic, X } from "lucide-react";
import ToastContext from "@shared/ui/feedback/Toast/toastContextValue";
import { agentConversationService } from "../services/agentConversationService";
import { canResampleToWav16k, MAX_DICTATION_SECONDS, toWav16k } from "../utils/audioWav";

const WAVE_BARS = [0.35, 0.55, 0.8, 1, 0.78, 0.52, 0.36];

function pickRecordingMime() {
    if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
        return { mimeType: "", extension: "webm" };
    }
    const candidates = [
        { mimeType: "audio/webm;codecs=opus", extension: "webm" },
        { mimeType: "audio/webm", extension: "webm" },
        { mimeType: "audio/mp4", extension: "m4a" },
        { mimeType: "audio/ogg;codecs=opus", extension: "ogg" },
        { mimeType: "audio/ogg", extension: "ogg" },
    ];
    return candidates.find((item) => MediaRecorder.isTypeSupported(item.mimeType)) ?? { mimeType: "", extension: "webm" };
}

function formatTimer(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${String(secs).padStart(2, "0")}`;
}

export default function DictationButton({ textareaRef, onInputChange, disabled, t }) {
    const toast = useContext(ToastContext);
    const recognitionRef = useRef(null);
    const recorderRef = useRef(null);
    const streamRef = useRef(null);
    const audioContextRef = useRef(null);
    const rafRef = useRef(0);
    const abortRef = useRef(null);
    const chunksRef = useRef([]);
    const cancelledRef = useRef(false);
    const silentTranscriptRef = useRef("");
    const silentInterimRef = useRef("");
    const backendAsrUnavailableRef = useRef(false);
    const [listening, setListening] = useState(false);
    const [transcribing, setTranscribing] = useState(false);
    const [elapsedSeconds, setElapsedSeconds] = useState(0);
    const [levels, setLevels] = useState(WAVE_BARS.map((weight) => Math.round(weight * 6)));

    const Recognition =
        typeof window !== "undefined"
            ? window.SpeechRecognition || window.webkitSpeechRecognition
            : undefined;
    const canRecord =
        typeof navigator !== "undefined" &&
        Boolean(navigator.mediaDevices?.getUserMedia) &&
        typeof MediaRecorder !== "undefined";

    const insertText = useCallback(
        (rawText) => {
            const text = String(rawText || "");
            const el = textareaRef.current;
            if (!text || !el) return;
            const start = Number.isInteger(el.selectionStart) ? el.selectionStart : el.value.length;
            const end = Number.isInteger(el.selectionEnd) ? el.selectionEnd : el.value.length;
            const next = el.value.slice(0, start) + text + el.value.slice(end);
            onInputChange(next);
            requestAnimationFrame(() => {
                if (el.value === next) {
                    el.focus?.();
                    el.setSelectionRange?.(start + text.length, start + text.length);
                }
            });
        },
        [onInputChange, textareaRef],
    );

    const releaseAudioGraph = useCallback(() => {
        if (rafRef.current) {
            cancelAnimationFrame(rafRef.current);
            rafRef.current = 0;
        }
        const ctx = audioContextRef.current;
        audioContextRef.current = null;
        ctx?.close?.().catch?.(() => {});
        const stream = streamRef.current;
        streamRef.current = null;
        stream?.getTracks?.().forEach((track) => track.stop());
    }, []);

    const stopSilentRecognition = useCallback(() => {
        const speech = recognitionRef.current;
        recognitionRef.current = null;
        if (!speech) return;
        try {
            speech.abort?.();
        } catch {
            /* ignore */
        }
    }, []);

    useEffect(() => {
        if (!listening) {
            setElapsedSeconds(0);
            return undefined;
        }
        const timer = window.setInterval(() => {
            setElapsedSeconds((sec) => sec + 1);
        }, 1000);
        const maxTimer = window.setTimeout(() => {
            if (recorderRef.current && recorderRef.current.state !== "inactive") {
                recorderRef.current.stop();
            } else if (recognitionRef.current) {
                recognitionRef.current.stop();
            }
        }, MAX_DICTATION_SECONDS * 1000);
        return () => {
            window.clearInterval(timer);
            window.clearTimeout(maxTimer);
        };
    }, [listening]);

    useEffect(() => {
        if (disabled) return undefined;
        return () => {
            cancelledRef.current = true;
            abortRef.current?.abort();
            abortRef.current = null;
            const recorder = recorderRef.current;
            recorderRef.current = null;
            if (recorder && recorder.state !== "inactive") {
                try {
                    recorder.stop();
                } catch {
                    /* ignore */
                }
            }
            stopSilentRecognition();
            releaseAudioGraph();
            setListening(false);
            setTranscribing(false);
        };
    }, [disabled, releaseAudioGraph, stopSilentRecognition]);

    const attachLevelMeter = (stream) => {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        try {
            const ctx = new AudioCtx();
            audioContextRef.current = ctx;
            const source = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 64;
            source.connect(analyser);
            const bins = new Uint8Array(analyser.frequencyBinCount);
            let lastUpdate = 0;
            const sample = (now) => {
                if (!audioContextRef.current) return;
                if (now - lastUpdate >= 60) {
                    lastUpdate = now;
                    analyser.getByteFrequencyData(bins);
                    let sum = 0;
                    for (let i = 0; i < Math.min(16, bins.length); i++) sum += bins[i];
                    const energy = Math.min(1, sum / (16 * 140));
                    setLevels(
                        WAVE_BARS.map((weight, idx) => {
                            const shimmer = ((now / 120 + idx) % 3) * 0.08;
                            return Math.max(4, Math.min(16, Math.round(4 + (energy + shimmer) * weight * 12)));
                        }),
                    );
                }
                rafRef.current = requestAnimationFrame(sample);
            };
            rafRef.current = requestAnimationFrame(sample);
        } catch {
            /* graceful visual fallback without analyser */
        }
    };

    const startSpeechRecognitionOnly = () => {
        try {
            const speech = new Recognition();
            recognitionRef.current = speech;
            speech.lang = (i18n.resolvedLanguage || i18n.language || navigator.language).startsWith("zh")
                ? "zh-CN"
                : "en-US";
            speech.continuous = true;
            speech.interimResults = false;
            speech.onresult = (event) => {
                if (recognitionRef.current !== speech) return;
                let text = "";
                for (let i = event.resultIndex; i < event.results.length; i++) {
                    if (event.results[i].isFinal) text += event.results[i][0].transcript;
                }
                if (text) insertText(text);
            };
            speech.onerror = (event) => {
                if (recognitionRef.current !== speech) return;
                const key = ["not-allowed", "service-not-allowed"].includes(event.error)
                    ? "denied"
                    : event.error === "no-speech"
                      ? "empty"
                      : "failed";
                toast?.error(t("blog.agentChat.voice." + key));
                speech.onend?.();
            };
            speech.onend = () => {
                if (recognitionRef.current !== speech) return;
                recognitionRef.current = null;
                setListening(false);
            };
            speech.start();
            setListening(true);
        } catch {
            recognitionRef.current = null;
            setListening(false);
            toast?.error(t("blog.agentChat.voice.failed"));
        }
    };

    const start = async () => {
        if (listening || transcribing || disabled) return;
        if (!canRecord || backendAsrUnavailableRef.current) {
            if (!Recognition) {
                toast?.info(t("blog.agentChat.voice.unsupported"));
                return;
            }
            startSpeechRecognitionOnly();
            return;
        }

        cancelledRef.current = false;
        chunksRef.current = [];
        silentTranscriptRef.current = "";
        silentInterimRef.current = "";

        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            if (cancelledRef.current) {
                stream.getTracks().forEach((track) => track.stop());
                return;
            }
            streamRef.current = stream;
            attachLevelMeter(stream);

            const { mimeType, extension } = pickRecordingMime();
            const recorder = mimeType
                ? new MediaRecorder(stream, { mimeType })
                : new MediaRecorder(stream);
            recorderRef.current = recorder;

            recorder.ondataavailable = (event) => {
                if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
            };

            recorder.onstop = async () => {
                const recordedChunks = chunksRef.current;
                chunksRef.current = [];
                recorderRef.current = null;
                releaseAudioGraph();
                setListening(false);

                const speechFallback = `${silentTranscriptRef.current}${silentInterimRef.current}`.trim();
                silentTranscriptRef.current = "";
                silentInterimRef.current = "";
                stopSilentRecognition();

                if (cancelledRef.current) return;

                const blobType = recorder.mimeType || mimeType || "audio/webm";
                const blob = new Blob(recordedChunks, { type: blobType });
                if (!blob.size) {
                    if (speechFallback) {
                        insertText(speechFallback);
                    } else {
                        toast?.info(t("blog.agentChat.voice.empty"));
                    }
                    return;
                }

                const langCode = (i18n.resolvedLanguage || i18n.language || navigator.language || "zh")
                    .toLowerCase()
                    .startsWith("zh")
                    ? "zh"
                    : "en";
                const controller = new AbortController();
                abortRef.current = controller;
                setTranscribing(true);

                try {
                    let uploadBlob = blob;
                    let uploadName = `voice-dictation.${extension}`;
                    let uploadType = blobType;
                    if (canResampleToWav16k()) {
                        try {
                            uploadBlob = await toWav16k(blob);
                            uploadName = "voice-dictation.wav";
                            uploadType = "audio/wav";
                        } catch {
                            /* Fall back to raw recording when Web Audio decoding is unsupported. */
                        }
                    }
                    if (cancelledRef.current || controller.signal.aborted) return;

                    const file = new File([uploadBlob], uploadName, { type: uploadType });
                    const result = await agentConversationService.transcribeSpeech(file, {
                        language: langCode,
                        signal: controller.signal,
                    });
                    if (cancelledRef.current) return;
                    const text = String(result?.text ?? result?.transcript ?? "").trim();
                    if (text) {
                        insertText(text);
                    } else if (speechFallback) {
                        insertText(speechFallback);
                    } else {
                        toast?.info(t("blog.agentChat.voice.empty"));
                    }
                } catch (error) {
                    if (cancelledRef.current || controller.signal.aborted) return;
                    const errCode = error?.response?.data?.code || error?.code || "";
                    const errMessage = String(
                        error?.response?.data?.message || error?.message || "",
                    );
                    const gatewayUnsupported =
                        errCode === "AUDIO_MODEL_UNSUPPORTED" ||
                        errCode === "MODEL_UNCONFIGURED" ||
                        errMessage.includes("不支持该语音转写模型");
                    if (gatewayUnsupported && Recognition) {
                        backendAsrUnavailableRef.current = true;
                    }
                    if (speechFallback) {
                        insertText(speechFallback);
                    } else if (gatewayUnsupported && Recognition) {
                        toast?.info(t("blog.agentChat.voice.empty"));
                    } else {
                        toast?.error(
                            errMessage ||
                                t("blog.agentChat.voice.failed"),
                        );
                    }
                } finally {
                    if (abortRef.current === controller) abortRef.current = null;
                    setTranscribing(false);
                }
            };

            if (Recognition) {
                try {
                    const silentSpeech = new Recognition();
                    recognitionRef.current = silentSpeech;
                    silentSpeech.lang = (
                        i18n.resolvedLanguage ||
                        i18n.language ||
                        navigator.language
                    ).startsWith("zh")
                        ? "zh-CN"
                        : "en-US";
                    silentSpeech.continuous = true;
                    silentSpeech.interimResults = true;
                    silentSpeech.onresult = (event) => {
                        let interim = "";
                        for (let i = event.resultIndex; i < event.results.length; i++) {
                            const chunk = event.results[i][0]?.transcript || "";
                            if (event.results[i].isFinal) {
                                silentTranscriptRef.current += chunk;
                            } else {
                                interim += chunk;
                            }
                        }
                        silentInterimRef.current = interim;
                    };
                    silentSpeech.onerror = () => {};
                    silentSpeech.start();
                } catch {
                    recognitionRef.current = null;
                }
            }

            recorder.start(250);
            setListening(true);
        } catch (error) {
            releaseAudioGraph();
            stopSilentRecognition();
            setListening(false);
            const denied =
                error?.name === "NotAllowedError" || error?.name === "PermissionDeniedError";
            toast?.error(t(denied ? "blog.agentChat.voice.denied" : "blog.agentChat.voice.failed"));
        }
    };

    const finishRecording = () => {
        if (recorderRef.current && recorderRef.current.state !== "inactive") {
            recorderRef.current.stop();
            return;
        }
        if (recognitionRef.current) {
            recognitionRef.current.stop();
        }
    };

    const cancelRecording = () => {
        cancelledRef.current = true;
        if (abortRef.current) {
            abortRef.current.abort();
            abortRef.current = null;
            setTranscribing(false);
            return;
        }
        if (recorderRef.current && recorderRef.current.state !== "inactive") {
            try {
                recorderRef.current.stop();
            } catch {
                /* ignore */
            }
        }
        stopSilentRecognition();
        releaseAudioGraph();
        setListening(false);
    };

    if (transcribing) {
        return (
            <div
                className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full bg-surface-muted/85 pl-3 pr-1.5 text-caption text-ink-secondary md:h-8"
                role="status"
                aria-live="polite"
            >
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-brand" aria-hidden="true" />
                <span className="whitespace-nowrap text-micro font-medium">
                    {t("blog.agentChat.voice.transcribing")}
                </span>
                <button
                    type="button"
                    onClick={cancelRecording}
                    aria-label={t("blog.agentChat.voice.cancel")}
                    title={t("blog.agentChat.voice.cancel")}
                    className="grid h-6 w-6 shrink-0 cursor-pointer place-items-center rounded-full text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
                >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
            </div>
        );
    }

    if (listening) {
        return (
            <div
                className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full bg-surface-muted/85 px-1.5 text-caption text-ink md:h-8"
                role="group"
                aria-label={t("blog.agentChat.voice.start")}
            >
                <button
                    type="button"
                    onClick={cancelRecording}
                    aria-label={t("blog.agentChat.voice.cancel")}
                    title={t("blog.agentChat.voice.cancel")}
                    className="grid h-6 w-6 shrink-0 cursor-pointer place-items-center rounded-full text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
                >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <span className="flex h-4 items-center gap-[2.5px] px-0.5" aria-hidden="true">
                    {levels.map((height, idx) => (
                        <span
                            key={idx}
                            className="w-[2px] rounded-full bg-brand transition-[height] duration-75"
                            style={{ height: `${height}px` }}
                        />
                    ))}
                </span>
                <span className="text-micro font-medium tabular-nums text-ink-secondary">
                    {formatTimer(elapsedSeconds)}
                </span>
                <button
                    type="button"
                    onClick={finishRecording}
                    aria-label={t("blog.agentChat.voice.stop")}
                    title={t("blog.agentChat.voice.stop")}
                    className="grid h-6 w-6 shrink-0 cursor-pointer place-items-center rounded-full bg-brand text-brand-contrast transition-opacity hover:opacity-90"
                >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
            </div>
        );
    }

    const startLabel = t("blog.agentChat.voice.start");
    return (
        <button
            type="button"
            title={startLabel}
            aria-label={startLabel}
            aria-pressed={false}
            disabled={disabled}
            onClick={start}
            className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-full text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-50 md:h-8 md:w-8"
        >
            <Mic className="h-4 w-4" aria-hidden="true" />
        </button>
    );
}
