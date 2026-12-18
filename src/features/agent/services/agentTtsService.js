/**
 * 对话语音回复 API 封装
 * Voice-reply synthesis API wrapper.
 *
 * The backend synthesizes with Azure Speech under a shared monthly free
 * quota (owner reserve + per-user caps). Any failure rejects so the caller
 * can fall back to browser speechSynthesis; _silent keeps that fallback
 * invisible, and _skipRetry guarantees one click never charges quota twice.
 */
import { post } from "@api";

export const agentTtsService = {
    /**
     * Synthesize one reply into an MP3 blob. Click-to-play only: callers
     * must not invoke this automatically, to protect the shared quota.
     */
    synthesize: (text, config) =>
        post(
            "/api/agent/tts/synthesize",
            { text },
            {
                responseType: "blob",
                timeout: 30_000,
                dedupe: false,
                _silent: true,
                _skipRetry: true,
                ...config,
            },
        ),
};
