import { describe, expect, it } from "vitest";
import {
    getActiveImageGeneration,
    hasStreamingAnswer,
    restoreProgressOrder,
} from "./conversationState";

describe("agent conversation presentation state", () => {
    it("restores receipts between recorded updates without moving other turns or terminal answers", () => {
        const make = (id, kind, second, runVersion = 1) => ({
            id, kind, runVersion, role: kind === "message" ? "user" : kind === "tool_result" ? "tool" : "assistant",
            createdAt: new Date(second * 1000).toISOString(),
        });
        const rows = [make(1, "message", 0), make(-1, "tool_result", 22), make(-2, "tool_result", 24),
            make(2, "commentary", 1), make(3, "plan", 5), make(4, "thought", 12), make(5, "commentary", 23),
            make(6, "answer", 25), make(7, "message", 0, 2), make(-3, "tool_result", 1, 2), make(8, "commentary", 2, 2)];
        const restored = restoreProgressOrder(rows);
        expect(restored.map((r) => r.id)).toEqual([1, 2, 3, 4, -1, 5, -2, 6, 7, -3, 8]);
        expect(rows[1].id).toBe(-1);
        expect(restoreProgressOrder(restored)).toEqual(restored);
        const legacy = [rows[1], { ...rows[3], createdAt: "" }];
        expect(restoreProgressOrder(legacy)).toEqual(legacy);
    });

    it("keeps estimated image progress monotonic and clears it on terminal errors", () => {
        const steps = [
            { type: "tool", tool: "image_generate", phase: "start" },
            { type: "tool", tool: "image_generate", phase: "progress", progress: 52 },
            { type: "tool", tool: "image_generate", phase: "progress", progress: 20 },
        ];
        expect(getActiveImageGeneration(steps)).toEqual({
            message: "",
            progress: 52,
            requestedCount: 1,
            currentIndex: 1,
            completedCount: 0,
        });
        expect(getActiveImageGeneration([...steps, { type: "error" }])).toBeNull();
        expect(getActiveImageGeneration([...steps, { type: "tool", tool: "image_generate", phase: "end" }])).toBeNull();
    });
    it("detects answer and answer delta steps", () => {
        expect(hasStreamingAnswer([{ type: "thought" }])).toBe(false);
        expect(hasStreamingAnswer([{ type: "answer_delta" }])).toBe(true);
        expect(hasStreamingAnswer([{ type: "answer" }])).toBe(true);
    });

    it("tracks the latest image generation progress message", () => {
        expect(
            getActiveImageGeneration([
                { type: "tool", tool: "image_generate", phase: "start" },
                {
                    type: "tool",
                    tool: "image_generate",
                    phase: "progress",
                    message: "正在生成",
                },
            ]),
        ).toEqual({
            message: "正在生成",
            requestedCount: 1,
            currentIndex: 1,
            completedCount: 0,
        });
        expect(
            getActiveImageGeneration([
                { type: "tool", tool: "image_generate", phase: "end" },
            ]),
        ).toBeNull();
    });

    it("tracks active image_edit progress and clears it on preview or completion", () => {
        const steps = [
            { type: "tool", tool: "image_edit", phase: "start" },
            { type: "tool", tool: "image_edit", phase: "progress", progress: 40 },
        ];
        expect(getActiveImageGeneration(steps)).toEqual({
            message: "",
            progress: 40,
            requestedCount: 1,
            currentIndex: 1,
            completedCount: 0,
        });
        expect(getActiveImageGeneration([...steps, { type: "image_preview" }])).toBeNull();
        expect(getActiveImageGeneration([...steps, { type: "tool", tool: "image_edit", phase: "end" }])).toBeNull();
    });
});
