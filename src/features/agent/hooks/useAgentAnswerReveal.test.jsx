import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAgentAnswerReveal } from "./useAgentAnswerReveal";

const base = { steps: [], timeline: [], active: true, generation: 1 };
const live = (content) => ({ type: "answer_delta", content });
const saved = (content) => ({ id: 9, role: "assistant", kind: "answer", content });
const tick = (ms = 24) => act(() => vi.advanceTimersByTime(ms));

describe("answer presentation pacing", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

    it("respects reduced motion without starting an animation timer", () => {
        vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
        const { result } = renderHook(useAgentAnswerReveal, { initialProps: { ...base, steps: [live("直接显示完整回答")] } });
        expect(result.current.content).toBe("直接显示完整回答");
        expect(vi.getTimerCount()).toBe(0);
    });

    it("reveals a burst over several frames and continues during continuous tokens", () => {
        const { result, rerender } = renderHook(useAgentAnswerReveal, { initialProps: base });
        rerender({ ...base, steps: [live("已选第 1 种：苹果磨砂玻璃 3D。")] });
        expect(result.current.content).toBe("");
        tick();
        expect(result.current.content).toBe("已");
        for (let n = 0; n < 10; n++) {
            rerender({ ...base, steps: [live("已选第 1 种：苹果磨砂玻璃 3D。" + "还".repeat(n))] });
            tick(12);
        }
        expect(result.current.content.length).toBeGreaterThan(1);
        expect(result.current.content).not.toContain("3D");
        tick(3000);
        expect(result.current.content).toBe("已选第 1 种：苹果磨砂玻璃 3D。" + "还".repeat(9));
    });

    it("drains the same queue when a final snapshot replaces a live answer", () => {
        const text = "已选第 1 种。还需要文章主题或标题，我才能制作封面。";
        const { result, rerender } = renderHook(useAgentAnswerReveal, { initialProps: { ...base, steps: [live(text)] } });
        tick(72);
        const prefix = result.current.content;
        const answer = saved(text);
        rerender({ ...base, active: false, timeline: [answer] });
        expect(result.current.content).toBe(prefix);
        expect(result.current.isStreaming).toBe(true);
        expect(result.current.matches({ ...answer, presentationDeliveries: [] })).toBe(true);
        tick(3000);
        expect(result.current.content).toBe(text);
        expect(result.current.isStreaming).toBe(false);
        expect(vi.getTimerCount()).toBe(0);
    });

    it("displays restored history immediately", () => {
        const { result } = renderHook(useAgentAnswerReveal, { initialProps: { ...base, active: false, timeline: [saved("历史回答")] } });
        expect(result.current.content).toBe("历史回答");
        expect(result.current.isStreaming).toBe(false);
        expect(vi.getTimerCount()).toBe(0);
    });

    it("resets on a new run or correction and never leaks the previous answer", () => {
        const { result, rerender, unmount } = renderHook(useAgentAnswerReveal, { initialProps: { ...base, steps: [live("old answer")] } });
        tick(96);
        rerender({ ...base, generation: 2, steps: [live("new answer")] });
        expect(result.current.content).toBe("");
        tick();
        expect(result.current.content).toBe("n");
        rerender({ ...base, generation: 2 });
        expect(result.current.content).toBe("");
        unmount();
        expect(vi.getTimerCount()).toBe(0);
    });

    it("does not duplicate a replayed checkpoint and keeps Unicode code points intact", () => {
        const { result, rerender } = renderHook(useAgentAnswerReveal, { initialProps: { ...base, steps: [live("😀苹果")] } });
        tick();
        expect(result.current.content).toBe("😀");
        rerender({ ...base, steps: [live("😀苹果")] });
        tick(72);
        expect(result.current.content).toBe("😀苹果");
    });
});
