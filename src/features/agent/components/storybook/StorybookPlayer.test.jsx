import React from "react";
import { render, waitFor, fireEvent, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import StorybookPlayer from "./StorybookPlayer";
import { runtimeMentions } from "../../utils/runtimeMentions";

const { read, toast } = vi.hoisted(() => ({
    read: vi.fn(),
    toast: { error: vi.fn() },
}));
vi.mock("@shared/hooks/useToast", () => ({ useToast: () => toast }));
vi.mock("@api", () => ({ isRequestCancelled: () => false }));
vi.mock("../../services/agentConversationService", () => ({
    agentConversationService: { readAttachment: read },
}));
it("opens a private movie with native playback and releases its URL", async () => {
    expect(runtimeMentions("@绘本 小猫")).toEqual({
        requestedTools: ["create_storybook"],
    });
    read.mockResolvedValueOnce(new ArrayBuffer(64));
    const create = vi
        .spyOn(URL, "createObjectURL")
        .mockReturnValue("blob:movie");
    const revoke = vi
        .spyOn(URL, "revokeObjectURL")
        .mockImplementation(() => {});
    const { container, unmount } = render(
        <StorybookPlayer id={42} title="Moon" />,
    );
    await waitFor(() => expect(container.querySelector("video")).toBeTruthy());
    const movie = container.querySelector("video");
    expect(
        movie.autoplay && movie.controls && movie.muted && movie.playsInline,
    ).toBe(true);
    expect(read).toHaveBeenCalledWith(
        42,
        expect.objectContaining({ signal: expect.anything() }),
    );
    expect(create.mock.calls[0][0].type).toBe("video/mp4");
    const click = vi
        .spyOn(HTMLAnchorElement.prototype, "click")
        .mockImplementation(() => {});
    fireEvent.click(screen.getByRole("button"));
    expect(click.mock.instances[0].download).toBe("Moon.mp4");
    unmount();
    expect(revoke).toHaveBeenCalledWith("blob:movie");
    vi.restoreAllMocks();
});
