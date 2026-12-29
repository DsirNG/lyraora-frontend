import { act, render } from "@testing-library/react";
import { expect, it } from "vitest";
import AgentThinkingOrb from "./AgentThinkingOrb";

it("uses the requested orb settings and follows an in-place theme change", async () => {
    document.documentElement.dataset.theme = "light";
    const { container, unmount } = render(<AgentThinkingOrb />);
    const orb = container.querySelector("lyraora-thinking-orb");
    expect(orb).toHaveAttribute("state", "working");
    expect(orb).toHaveAttribute("size", "16");
    expect(orb).toHaveAttribute("point-count", "420");
    expect(orb).toHaveAttribute("theme", "light");
    await act(async () => { document.documentElement.dataset.theme = "dark"; });
    expect(orb).toHaveAttribute("theme", "dark");
    unmount();
    delete document.documentElement.dataset.theme;
});
