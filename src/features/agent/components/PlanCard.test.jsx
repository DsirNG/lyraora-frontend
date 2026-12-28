import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PlanCard } from "./AgentMessageParts";

describe("PlanCard", () => {
    const sampleItems = [
        { title: "核对第一集索引", status: "DONE" },
        { title: "逐页补核前两集并更新档案", status: "IN_PROGRESS" },
        { title: "整理全剧正文供审阅", status: "PENDING" },
    ];

    it("renders static non-collapsible plan with progress counter and active IN_PROGRESS label", () => {
        render(<PlanCard items={sampleItems} active />);
        expect(screen.getByText("1/3")).toBeInTheDocument();
        expect(screen.getByText(/^(?:进行中|In progress)$/)).toBeInTheDocument();
        expect(screen.queryByRole("button")).toBeNull();
        expect(screen.queryByText(/^(?:已暂停|Paused)$/)).toBeNull();
    });

    it("renders lingering IN_PROGRESS as paused when the turn has stopped, and supports explicit PAUSED items with notes", () => {
        const { rerender } = render(<PlanCard items={sampleItems} active={false} />);
        expect(screen.getByText(/^(?:已暂停|Paused)$/)).toBeInTheDocument();
        expect(screen.queryByText(/^(?:进行中|In progress)$/)).toBeNull();
        expect(screen.getByText("整理全剧正文供审阅")).toBeInTheDocument();

        rerender(
            <PlanCard
                active
                items={[
                    {
                        title: "逐页补核前两集并更新档案",
                        status: "PAUSED",
                        note: "本轮已暂停，待继续执行",
                    },
                ]}
            />,
        );
        expect(screen.getByText(/^(?:已暂停|Paused)$/)).toBeInTheDocument();
        expect(screen.getByText(/本轮已暂停，待继续执行/)).toBeInTheDocument();
    });
});
