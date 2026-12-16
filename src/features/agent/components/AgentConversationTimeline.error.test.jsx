import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import AgentConversationTimeline from "./AgentConversationTimeline";

const StubMessage = ({ role, content, onRegenerate }) => (
    <div
        data-testid={`message-${role}`}
        data-has-regenerate={String(Boolean(onRegenerate))}
    >
        {content}
    </div>
);

const baseProps = () => ({
    chatScrollRef: { current: null },
    stickToBottomRef: { current: true },
    chatEndRef: { current: null },
    loading: false,
    creating: false,
    running: false,
    steps: [],
    messages: [],
    timeline: [],
    approvals: [],
    historicalImageUrls: new Set(),
    liveImageUrls: new Set(),
    isActive: false,
    onRegenerateMessage: vi.fn(),
    messageComponent: StubMessage,
    t: (key, params) =>
        key === "blog.agentChat.failureReply"
            ? `抱歉，这次未能完成：${params?.message}`
            : key,
});

describe("AgentConversationTimeline conversational error replies", () => {
    it("shows saved and live reviews as collapsed rows", () => {
        render(
            <AgentConversationTimeline
                {...baseProps()}
                timeline={[
                    {
                        id: 1,
                        role: "assistant",
                        kind: "reflection",
                        content: "saved review",
                    },
                ]}
                steps={[
                    { type: "reflection", content: "live review", round: 1 },
                ]}
            />,
        );
        expect(screen.getAllByRole("button", { expanded: false })).toHaveLength(
            2,
        );
        expect(screen.queryByText(/saved review|live review/)).toBeNull();
    });

    it("renders errorMessage as a conversational assistant reply instead of a standalone danger box", () => {
        const { container } = render(
            <AgentConversationTimeline
                {...baseProps()}
                errorMessage="图片生成模型调用失败，请检查图片模型接口配置或供应商状态"
            />,
        );

        const reply = screen.getByTestId("message-assistant");
        expect(reply).toHaveTextContent(
            "抱歉，这次未能完成：图片生成模型调用失败，请检查图片模型接口配置或供应商状态",
        );
        expect(reply).toHaveAttribute("data-has-regenerate", "true");
        expect(container.querySelector(".bg-danger-soft")).toBeNull();
    });

    it("deduplicates when live error step and errorMessage carry the same failure", () => {
        const errorText = "图片生成模型调用失败";
        render(
            <AgentConversationTimeline
                {...baseProps()}
                steps={[{ type: "error", message: errorText }]}
                errorMessage={errorText}
            />,
        );

        expect(screen.getAllByTestId("message-assistant")).toHaveLength(1);
        expect(screen.getByTestId("message-assistant")).toHaveTextContent(
            `抱歉，这次未能完成：${errorText}`,
        );
    });

    it("replaces thinking with one inline reconnecting indicator", () => {
        render(
            <AgentConversationTimeline
                {...baseProps()}
                isActive
                reconnecting
            />,
        );
        expect(screen.getByRole("status")).toHaveAccessibleName(
            "blog.agentChat.reconnecting",
        );
        expect(screen.queryByText("blog.agentChat.thinking")).toBeNull();
    });

    it("keeps neutral status indicator for cancelling", () => {
        render(<AgentConversationTimeline {...baseProps()} cancelling />);

        expect(screen.getByText("blog.agentChat.stopping")).toBeInTheDocument();
        expect(screen.queryByTestId("message-assistant")).toBeNull();
    });

    it("renders live compacting status without duplicate thinking indicator and expands handoff summary once compacted", () => {
        const { rerender } = render(
            <AgentConversationTimeline
                {...baseProps()}
                isActive
                running
                steps={[
                    {
                        type: "compaction",
                        compactionId: "c1",
                        status: "running",
                        archivedMessages: 24,
                    },
                ]}
            />,
        );

        expect(
            screen.getByText(/上下文压缩中|Compacting context|compactingCount/),
        ).toBeInTheDocument();
        expect(screen.queryByText("blog.agentChat.thinking")).toBeNull();

        rerender(
            <AgentConversationTimeline
                {...baseProps()}
                isActive
                running
                steps={[
                    {
                        type: "compaction",
                        compactionId: "c1",
                        status: "done",
                        archivedMessages: 24,
                        beforeTokens: 210000,
                        afterTokens: 96000,
                        summary: "【主要目标与意图】\n用户目标：继续创作第三集",
                    },
                ]}
            />,
        );

        const toggle = screen.getByRole("button", { expanded: false });
        expect(toggle).toHaveTextContent(
            /上下文已压缩|Context compacted|compactedContinueCount/,
        );
        expect(screen.getByText("210k → 96k")).toBeInTheDocument();
        fireEvent.click(toggle);
        expect(screen.getByText(/继续创作第三集/)).toBeInTheDocument();
    });
});
