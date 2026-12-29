import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import ModelSelectMenu from "./ModelSelectMenu";

describe("ModelSelectMenu reasoning effort indicator", () => {
    const astra = {
        model: "gpt-6.3-astra",
        label: "GPT-6.3 Astra",
        reasoningEfforts: ["low", "medium", "high", "xhigh", "max"],
    };

    it("offers Ultra only with the Agent capability and Max, and ignores a stale selection", () => {
        const model = { ...astra, supportsUltra: true };
        const menu = item => <ModelSelectMenu models={[item]} value={item.model} t={key => key} />;
        const { rerender } = render(menu(model));
        fireEvent.click(screen.getByRole("button", { name: "blog.agentChat.selectModel" }));
        const slider = screen.getByRole("slider");
        expect(slider).toHaveAttribute("max", "5");
        fireEvent.change(slider, { target: { value: "5" } });
        expect(screen.getByText("blog.agentChat.effort.ultraHint")).toBeVisible();
        expect(localStorage.getItem("agent.reasoningEffort.gpt-6.3-astra")).toBe("ultra");
        rerender(menu(astra));
        expect(slider).toHaveAttribute("max", "4");
        expect(slider).toHaveAttribute("aria-valuetext", "blog.agentChat.effort.medium");
        rerender(menu({ ...model, reasoningEfforts: ["low", "medium"] }));
        expect(slider).toHaveAttribute("max", "1");
        localStorage.removeItem("agent.reasoningEffort.gpt-6.3-astra");
    });

    it("updates data-effort and renders dual animated particle streams as slider tier changes", () => {
        const { container } = render(
            <ModelSelectMenu
                models={[astra]}
                value={astra.model}
                t={(key) => key}
            />,
        );

        const root = container.querySelector(".agent-effort");
        expect(root).toHaveAttribute("data-effort", "medium");

        fireEvent.click(
            screen.getByRole("button", { name: "blog.agentChat.selectModel" }),
        );
        expect(container.querySelectorAll(".agent-effort-particles")).toHaveLength(2);

        const slider = screen.getByRole("slider");
        fireEvent.change(slider, { target: { value: "0" } });
        expect(root).toHaveAttribute("data-effort", "low");

        fireEvent.change(slider, { target: { value: "2" } });
        expect(root).toHaveAttribute("data-effort", "high");

        fireEvent.change(slider, { target: { value: "3" } });
        expect(root).toHaveAttribute("data-effort", "xhigh");

        fireEvent.change(slider, { target: { value: "4" } });
        expect(root).toHaveAttribute("data-effort", "max");

        localStorage.removeItem("agent.reasoningEffort.gpt-6.3-astra");
    });

    it("previews effort changes in the upper slider while dragging and updates the lower trigger button only after pointer release", () => {
        render(
            <ModelSelectMenu
                models={[astra]}
                value={astra.model}
                t={(key) => key}
            />,
        );

        const trigger = screen.getByRole("button", {
            name: "blog.agentChat.selectModel",
        });
        expect(trigger).toHaveTextContent("blog.agentChat.effort.medium");

        fireEvent.click(trigger);
        const slider = screen.getByRole("slider");
        fireEvent.pointerDown(slider);
        fireEvent.change(slider, { target: { value: "2" } });

        expect(slider).toHaveAttribute("aria-valuetext", "blog.agentChat.effort.high");
        expect(trigger).toHaveTextContent("blog.agentChat.effort.medium");

        fireEvent.pointerUp(slider);
        expect(trigger).toHaveTextContent("blog.agentChat.effort.high");

        localStorage.removeItem("agent.reasoningEffort.gpt-6.3-astra");
    });
});
