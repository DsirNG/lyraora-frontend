import React, { createRef } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import DictationButton from "./DictationButton";
import { agentConversationService } from "../services/agentConversationService";

describe("DictationButton", () => {
    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it("records via MediaRecorder, displays waveform/timer controls, uploads to backend ASR, and inserts text", async () => {
        const stopTrack = vi.fn();
        const stream = { getTracks: () => [{ stop: stopTrack }] };
        vi.stubGlobal("navigator", {
            language: "zh-CN",
            mediaDevices: { getUserMedia: vi.fn().mockResolvedValue(stream) },
        });

        let recorderInstance;
        class FakeMediaRecorder {
            static isTypeSupported() {
                return true;
            }
            constructor() {
                this.state = "inactive";
                this.mimeType = "audio/webm";
                recorderInstance = this;
            }
            start() {
                this.state = "recording";
                this.ondataavailable?.({ data: new Blob(["audio-bytes"], { type: "audio/webm" }) });
            }
            stop() {
                this.state = "inactive";
                this.onstop?.();
            }
        }
        vi.stubGlobal("MediaRecorder", FakeMediaRecorder);

        const transcribeSpy = vi
            .spyOn(agentConversationService, "transcribeSpeech")
            .mockResolvedValue({ text: "你好，帮我做个PPT" });

        const textarea = {
            value: "",
            selectionStart: 0,
            selectionEnd: 0,
            focus: vi.fn(),
            setSelectionRange: vi.fn(),
        };
        const textareaRef = createRef();
        textareaRef.current = textarea;
        const onInputChange = vi.fn();

        render(
            <DictationButton
                textareaRef={textareaRef}
                onInputChange={onInputChange}
                t={(key) => key}
            />,
        );

        fireEvent.click(screen.getByRole("button", { name: "blog.agentChat.voice.start" }));

        const stopBtn = await screen.findByRole("button", {
            name: "blog.agentChat.voice.stop",
        });
        expect(screen.getByRole("button", { name: "blog.agentChat.voice.cancel" })).toBeInTheDocument();
        expect(screen.getByText("0:00")).toBeInTheDocument();
        expect(recorderInstance.state).toBe("recording");

        fireEvent.click(stopBtn);

        await waitFor(() => {
            expect(transcribeSpy).toHaveBeenCalledOnce();
            expect(onInputChange).toHaveBeenCalledWith("你好，帮我做个PPT");
        });
        expect(stopTrack).toHaveBeenCalledOnce();
    });

    it("falls back to browser SpeechRecognition interim transcript when gateway lacks ASR models and skips backend on subsequent clicks", async () => {
        const stream = { getTracks: () => [{ stop: vi.fn() }] };
        vi.stubGlobal("navigator", {
            language: "zh-CN",
            mediaDevices: { getUserMedia: vi.fn().mockResolvedValue(stream) },
        });

        let recorderInstance;
        class FakeMediaRecorder {
            static isTypeSupported() {
                return true;
            }
            constructor() {
                this.state = "inactive";
                this.mimeType = "audio/webm";
                recorderInstance = this;
            }
            start() {
                this.state = "recording";
                this.ondataavailable?.({ data: new Blob(["audio"], { type: "audio/webm" }) });
            }
            stop() {
                this.state = "inactive";
                this.onstop?.();
            }
        }
        vi.stubGlobal("MediaRecorder", FakeMediaRecorder);

        const startedRecognitions = [];
        class FakeSpeechRecognition {
            constructor() {
                this.lang = "";
                this.continuous = false;
                this.interimResults = false;
                startedRecognitions.push(this);
            }
            start() {
                this.onresult?.({
                    resultIndex: 0,
                    results: [Object.assign([{ transcript: "帮我做一份年度复盘" }], { isFinal: false })],
                });
            }
            stop() {
                this.onend?.();
            }
            abort() {
                this.onend?.();
            }
        }
        vi.stubGlobal("SpeechRecognition", FakeSpeechRecognition);

        const transcribeSpy = vi
            .spyOn(agentConversationService, "transcribeSpeech")
            .mockRejectedValue(new Error("当前模型网关不支持该语音转写模型"));

        const textareaRef = createRef();
        textareaRef.current = {
            value: "",
            selectionStart: 0,
            selectionEnd: 0,
            focus: vi.fn(),
            setSelectionRange: vi.fn(),
        };
        const onInputChange = vi.fn();

        render(
            <DictationButton
                textareaRef={textareaRef}
                onInputChange={onInputChange}
                t={(key) => key}
            />,
        );

        fireEvent.click(screen.getByRole("button", { name: "blog.agentChat.voice.start" }));
        const stopBtn = await screen.findByRole("button", { name: "blog.agentChat.voice.stop" });
        expect(recorderInstance.state).toBe("recording");
        fireEvent.click(stopBtn);

        await waitFor(() => {
            expect(transcribeSpy).toHaveBeenCalledTimes(1);
            expect(onInputChange).toHaveBeenCalledWith("帮我做一份年度复盘");
        });

        // Next click switches straight to browser SpeechRecognition without calling the unsupported gateway again.
        fireEvent.click(screen.getByRole("button", { name: "blog.agentChat.voice.start" }));
        expect(transcribeSpy).toHaveBeenCalledTimes(1);
        expect(startedRecognitions.length).toBe(2);
    });

    it("resamples recorded webm audio to 16kHz mono PCM WAV before uploading and closes AudioContext", async () => {
        const stream = { getTracks: () => [{ stop: vi.fn() }] };
        vi.stubGlobal("navigator", {
            language: "zh-CN",
            mediaDevices: { getUserMedia: vi.fn().mockResolvedValue(stream) },
        });

        class FakeMediaRecorder {
            static isTypeSupported() {
                return true;
            }
            constructor() {
                this.state = "inactive";
                this.mimeType = "audio/webm";
            }
            start() {
                this.state = "recording";
                this.ondataavailable?.({ data: new Blob(["webm-bytes"], { type: "audio/webm" }) });
            }
            stop() {
                this.state = "inactive";
                this.onstop?.();
            }
        }
        vi.stubGlobal("MediaRecorder", FakeMediaRecorder);

        const closeSpy = vi.fn().mockResolvedValue(undefined);
        class FakeAudioContext {
            createMediaStreamSource() {
                return { connect: vi.fn() };
            }
            createAnalyser() {
                return { fftSize: 64, frequencyBinCount: 32, getByteFrequencyData: vi.fn() };
            }
            async decodeAudioData() {
                return { duration: 0.25 };
            }
            close() {
                return closeSpy();
            }
        }
        const samples = new Float32Array([0, 0.5, -0.5, 1, -1]);
        class FakeOfflineAudioContext {
            constructor(channels, length, sampleRate) {
                this.channels = channels;
                this.length = length;
                this.sampleRate = sampleRate;
                this.destination = {};
            }
            createBufferSource() {
                return { buffer: null, connect: vi.fn(), start: vi.fn() };
            }
            async startRendering() {
                expect(this.channels).toBe(1);
                expect(this.sampleRate).toBe(16000);
                expect(this.length).toBe(4000);
                return { getChannelData: () => samples };
            }
        }
        vi.stubGlobal("AudioContext", FakeAudioContext);
        vi.stubGlobal("OfflineAudioContext", FakeOfflineAudioContext);

        let uploadedFile;
        vi.spyOn(agentConversationService, "transcribeSpeech").mockImplementation(async (file) => {
            uploadedFile = file;
            return { text: "测试WAV转写" };
        });

        const textareaRef = createRef();
        textareaRef.current = {
            value: "",
            selectionStart: 0,
            selectionEnd: 0,
            focus: vi.fn(),
            setSelectionRange: vi.fn(),
        };
        const onInputChange = vi.fn();

        render(
            <DictationButton
                textareaRef={textareaRef}
                onInputChange={onInputChange}
                t={(key) => key}
            />,
        );

        fireEvent.click(screen.getByRole("button", { name: "blog.agentChat.voice.start" }));
        const stopBtn = await screen.findByRole("button", { name: "blog.agentChat.voice.stop" });
        fireEvent.click(stopBtn);

        await waitFor(() => {
            expect(onInputChange).toHaveBeenCalledWith("测试WAV转写");
        });
        expect(uploadedFile.name).toBe("voice-dictation.wav");
        expect(uploadedFile.type).toBe("audio/wav");
        const bytes = new Uint8Array(await uploadedFile.arrayBuffer());
        const view = new DataView(bytes.buffer);
        expect(String.fromCharCode(...bytes.slice(0, 4))).toBe("RIFF");
        expect(String.fromCharCode(...bytes.slice(8, 16))).toBe("WAVEfmt ");
        expect(view.getUint16(20, true)).toBe(1); // PCM
        expect(view.getUint16(22, true)).toBe(1); // mono
        expect(view.getUint32(24, true)).toBe(16000);
        expect(view.getUint16(34, true)).toBe(16); // 16-bit
        expect(bytes.byteLength).toBe(44 + samples.length * 2);
        expect(closeSpy).toHaveBeenCalled();
    });
});
