import { act, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import AgentConversationTimeline from "./AgentConversationTimeline";

const Message = ({ content, isStreaming }) => <div data-testid="answer" data-streaming={String(Boolean(isStreaming))}>{content}</div>;
const props = {
    chatScrollRef: { current: null }, stickToBottomRef: { current: true }, chatEndRef: { current: null },
    steps: [], timeline: [], messages: [], approvals: [], t: key => key, messageComponent: Message, answerGeneration: 1,
};
afterEach(() => vi.useRealTimers());

it("keeps typing after complete replaces live text with a durable answer", () => {
    vi.useFakeTimers();
    const text = "已选第 1 种：苹果磨砂玻璃 3D。还需要文章主题或标题，我才能按主题制作封面。";
    const { rerender } = render(<AgentConversationTimeline {...props} running isActive />);
    rerender(<AgentConversationTimeline {...props} running isActive steps={[{ type: "answer_delta", content: text }]} />);
    act(() => vi.advanceTimersByTime(72));
    const prefix = screen.getByTestId("answer").textContent;
    expect(prefix.length).toBeGreaterThan(0);
    expect(prefix.length).toBeLessThan(text.length);
    rerender(<AgentConversationTimeline {...props} timeline={[{ id: 2, role: "assistant", kind: "answer", content: text }]} />);
    expect(screen.getByTestId("answer")).toHaveTextContent(prefix);
    expect(screen.getByTestId("answer")).toHaveAttribute("data-streaming", "true");
    expect(screen.getByTestId("answer").textContent).not.toBe(text);
    act(() => vi.advanceTimersByTime(3000));
    expect(screen.getByTestId("answer")).toHaveTextContent(text);
    expect(screen.getByTestId("answer")).toHaveAttribute("data-streaming", "false");
});
