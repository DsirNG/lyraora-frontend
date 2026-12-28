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
});
