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
    it("shows public saved and live progress outside assistant answers", () => {
        render(<AgentConversationTimeline {...baseProps()}
            timeline={[{id:1,role:"assistant",kind:"commentary",content:'{"message":"I checked the product catalog."}'}]}
            steps={[{type:"commentary",content:'{"stage":"draft","count":3,"title":""}'}]} />);
        expect(screen.getByText("I checked the product catalog.")).toBeInTheDocument();
        expect(screen.getByText("blog.agentChat.slideDraft")).toBeInTheDocument();
        expect(screen.queryByTestId("message-assistant")).toBeNull();
    });

    it("uses the current plan and hides a redundant heading but keeps other milestones", () => {
        render(<AgentConversationTimeline {...baseProps()} isActive steps={[
            {type:"commentary",content:'{"message":"我会先核对试饮转化率和两款咖啡的购买占比。"}'},
            {type:"plan",items:[{title:"编排三页试饮复盘",status:"IN_PROGRESS"}]},
            {type:"thought",content:"**我先核对试饮转化率和购买占比。**"},
            {type:"thought",content:"**检查标题对齐**"},
        ]} />);
        expect(screen.getByRole("status", {name:"编排三页试饮复盘"})).toBeInTheDocument();
        expect(screen.queryByText("我先核对试饮转化率和购买占比。")).toBeNull();
        expect(screen.getByText("检查标题对齐")).toBeInTheDocument();
    });

    it("uses live activity ahead of a saved plan and never reuses the last turn's step", () => {
        const props = { ...baseProps(), isActive: true, timeline: [
            { id: 1, kind: "plan", content: '[{"title":"检查版面","status":"IN_PROGRESS"}]' },
        ] };
        const { rerender } = render(<AgentConversationTimeline {...props} />);
        expect(screen.getByRole("status", { name: "检查版面" })).toBeInTheDocument();
        rerender(<AgentConversationTimeline {...props} activityTitle="核对条形图" />);
        expect(screen.getByRole("status", { name: "核对条形图" })).toBeInTheDocument();
        rerender(<AgentConversationTimeline {...props} steps={[{type:"user", content:"其他问题"}]} />);
        expect(screen.getByRole("status", { name:"blog.agentChat.thinking" })).toBeInTheDocument();
    });

    it("keeps the newly changed numbers and detailed summaries when playback suppresses an introductory heading", () => {
        render(<AgentConversationTimeline {...baseProps()} timeline={[
            {id:1, kind:"commentary", content:'{"message":"我会先核对试饮转化率和两款咖啡的购买占比，再制作三页文稿。"}'},
            {id:2, kind:"thought", content:"**我先核对试饮转化率和购买占比。**"},
            {id:3, kind:"thought", content:"**我先核对试饮转化率和购买占比。**\n\n正文"},
            {id:4, kind:"commentary", content:'{"message":"已经保存了第 12 页。"}'},
            {id:5, kind:"thought", content:"**已经保存了第 1 页。**"},
            {id:6, role:"user", kind:"message", content:"新任务"},
            {id:7, kind:"thought", content:"**已经保存了第 12 页。**"},
        ]} />);
        expect(screen.getAllByText(/我先核对试饮转化率和购买占比。/)).toHaveLength(1);
        fireEvent.click(screen.getByRole("button", { expanded: false }));
        expect(screen.getByText("正文")).toBeInTheDocument();
        expect(screen.getByText("已经保存了第 1 页。")).toBeInTheDocument();
        expect(screen.getAllByText("已经保存了第 12 页。")).toHaveLength(2);
    });

    it("keeps each finding once across saved and live rows without hiding edited or unrelated plan notes", () => {
        const note = "120 ÷ 160 = 75%，剩余 40 本。";
        const plan = (text) => [{ title: "换出率", status: "DONE", note: text }];
        const saved = [{id:1,kind:"plan",content:JSON.stringify(plan(note))}];
        const update = {type:"commentary",content:JSON.stringify({message:note})};
        const { rerender } = render(<AgentConversationTimeline {...baseProps()} timeline={saved} steps={[update]} />);
        expect(screen.getAllByText(note)).toHaveLength(1);
        expect(screen.getByText(note).closest("li")).toBeNull();
        const revised = "剩余 38 本。";
        rerender(<AgentConversationTimeline {...baseProps()} steps={[{type:"plan",items:plan(revised)},update]} />);
        expect(screen.getByText(revised)).toBeInTheDocument();
        expect(screen.getByText(note)).toBeInTheDocument();
        rerender(<AgentConversationTimeline {...baseProps()} timeline={saved} steps={[{type:"user",content:"下一场"}, update]} />);
        expect(screen.getAllByText(note)).toHaveLength(2);
        rerender(<AgentConversationTimeline {...baseProps()} timeline={[...saved,{id:2,kind:"commentary",content:update.content}]} />);
        expect(screen.getAllByText(note)).toHaveLength(1);
    });

    it("keeps useful same-language headings in narrated turns and preserves detailed summaries", () => {
        const saved = [{id:1,kind:"commentary",content:'{"message":"我会核算旧书交换比例。"}'}];
        const steps = [
            {type:"plan",items:[{title:"编排书脊图", status:"IN_PROGRESS"}]},
            {type:"thought",content:"**Planning page structure**"},
            {type:"thought",content:"**我校准横向条形图刻度**\n\n**Creating now**"},
            {type:"thought",content:"**Review**\n\n正文"},
        ];
        const { rerender } = render(<AgentConversationTimeline {...baseProps()} timeline={saved} isActive
            activityTitle="Designing the title slide" steps={steps} />);
        expect(screen.queryByText(/Planning page|Creating now|Designing the title/)).toBeNull();
        expect(screen.getByText("我校准横向条形图刻度")).toBeInTheDocument();
        expect(screen.getByRole("status",{name:"编排书脊图"})).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button",{expanded:false}));
        expect(screen.getByText("正文")).toBeInTheDocument();
        rerender(<AgentConversationTimeline {...baseProps()} timeline={saved} steps={[
            {type:"user",content:"Next task"},
            {type:"commentary",content:'{"message":"I checked the inventory."}'},
            {type:"thought",content:"**Checking remaining stock**\n\n**核对库存**"},
        ]} />);
        expect(screen.getByText("Checking remaining stock")).toBeInTheDocument();
        expect(screen.queryByText("核对库存")).toBeNull();
    });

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

    it("replaces the queue receipt with thinking when execution starts", () => {
        const props = baseProps();
        const { rerender } = render(
            <AgentConversationTimeline {...props} isActive queued />,
        );
        expect(screen.getByRole("status")).toHaveAccessibleName(
            "blog.agentChat.backgroundQueued",
        );
        expect(screen.queryByTestId("message-assistant")).toBeNull();
        rerender(<AgentConversationTimeline {...props} isActive />);
        expect(screen.getByRole("status")).toHaveAccessibleName(
            "blog.agentChat.thinking",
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
