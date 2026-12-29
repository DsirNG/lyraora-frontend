export const MAX_DICTATION_SECONDS = 60;
export const TARGET_WAV_SAMPLE_RATE = 16000;

/** Encodes mono float32 PCM samples into a 16-bit little-endian WAV Blob. */
export function encodeWav(samples, sampleRate = TARGET_WAV_SAMPLE_RATE) {
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);
    const writeString = (offset, text) => {
        for (let i = 0; i < text.length; i += 1) {
            view.setUint8(offset + i, text.charCodeAt(i));
        }
    };
    writeString(0, "RIFF");
    view.setUint32(4, 36 + samples.length * 2, true);
    writeString(8, "WAVEfmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true); // 16-bit
    writeString(36, "data");
    view.setUint32(40, samples.length * 2, true);
    for (let i = 0; i < samples.length; i += 1) {
        const clamped = Math.max(-1, Math.min(1, samples[i]));
        view.setInt16(44 + i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    }
    return new Blob([buffer], { type: "audio/wav" });
}

export function canResampleToWav16k() {
    if (typeof window === "undefined") return false;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    return Boolean(AudioCtx && OfflineCtx);
}

/** Decodes recorded browser audio (e.g. webm/mp4/ogg) and resamples it to 16kHz mono PCM WAV for Tencent ASR. */
export async function toWav16k(blob) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!AudioCtx || !OfflineCtx) {
        throw new Error("Web Audio API is unavailable");
    }
    const raw = await blob.arrayBuffer();
    const ctx = new AudioCtx();
    try {
        const decoded = await ctx.decodeAudioData(raw);
        const frameCount = Math.max(1, Math.ceil(decoded.duration * TARGET_WAV_SAMPLE_RATE));
        const offline = new OfflineCtx(1, frameCount, TARGET_WAV_SAMPLE_RATE);
        const source = offline.createBufferSource();
        source.buffer = decoded;
        source.connect(offline.destination);
        source.start();
        const rendered = await offline.startRendering();
        return encodeWav(rendered.getChannelData(0), TARGET_WAV_SAMPLE_RATE);
    } finally {
        await ctx.close?.().catch?.(() => {});
    }
}
