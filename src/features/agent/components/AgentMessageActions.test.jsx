import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AgentMessageActions from "./AgentMessageActions";
import { AgentConversationMessage } from "./AgentConversationMessage";
import WorkspaceAgentConversationMessage from "./WorkspaceAgentConversationMessage";
import { agentTtsService } from "../services/agentTtsService";

vi.mock("../services/agentTtsService", () => ({
    agentTtsService: { synthesize: vi.fn() },
}));

const writeText = vi.fn();
const audioInstances = [];

class FakeAudio {
    constructor(src) {
        this.src = src;
        this.play = vi.fn().mockResolvedValue(undefined);
        this.pause = vi.fn();
        audioInstances.push(this);
    }
}

const speechSynthesisMock = {
    speak: vi.fn(),
    cancel: vi.fn(),
};

class FakeUtterance {
    constructor(text) {
        this.text = text;
    }
}

beforeEach(() => {
    writeText.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText },
    });
    agentTtsService.synthesize.mockReset();
    audioInstances.length = 0;
    speechSynthesisMock.speak.mockReset();
    speechSynthesisMock.cancel.mockReset();
    vi.stubGlobal("Audio", FakeAudio);
    vi.stubGlobal("speechSynthesis", speechSynthesisMock);
    vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
    URL.createObjectURL = vi.fn(() => "blob:voice");
    URL.revokeObjectURL = vi.fn();
});

describe("message actions", () => {
    it.each(["user", "assistant"])(
        "copies the complete %s message Markdown",
        async (role) => {
            const content =
                "正文\n```markdown\n![Stars](徽章图片地址)\n```\n结尾";
            render(<AgentMessageActions content={content} role={role} />);
            fireEvent.click(screen.getByRole("button", { name: "Copy" }));
            await waitFor(() =>
                expect(
                    screen.getByRole("button", { name: "Copied to clipboard" }),
                ).toBeInTheDocument(),
            );
            expect(writeText).toHaveBeenCalledExactlyOnceWith(content);
        },
    );

    it("hides actions until the answer finishes streaming", () => {
        const { rerender } = render(
            <AgentMessageActions content="回答" isStreaming />,
        );
        expect(screen.queryByRole("button")).not.toBeInTheDocument();
        rerender(<AgentMessageActions content="回答" isStreaming={false} />);
        expect(
            screen.getByRole("button", { name: "Copy" }),
        ).toBeInTheDocument();
    });

    it("reports clipboard failure and permits retry", async () => {
        writeText.mockRejectedValueOnce(new Error("denied"));
        render(<AgentMessageActions content="回答" />);
        fireEvent.click(screen.getByRole("button", { name: "Copy" }));
        await waitFor(() =>
            expect(screen.getByRole("status")).toHaveTextContent("Copy failed"),
        );
        fireEvent.click(screen.getByRole("button", { name: "Copy" }));
        await waitFor(() =>
            expect(
                screen.getByRole("button", { name: "Copied to clipboard" }),
            ).toBeInTheDocument(),
        );
        expect(writeText).toHaveBeenCalledTimes(2);
    });

    it.each([AgentConversationMessage, WorkspaceAgentConversationMessage])(
        "keeps delivery inside the reply before its actions and timestamp",
        (Message) => {
            render(<Message role="assistant" content="Done" createdAt="2026-11-16T04:20:00Z"><section data-testid="delivery">PPT delivery</section></Message>);
            const body = screen.getByText("Done");
            const card = screen.getByTestId("delivery");
            const copy = screen.getByRole("button", { name: "Copy" });
            expect(body.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
            expect(card.compareDocumentPosition(copy) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
            expect(card.parentElement.parentElement).toContainElement(copy);
            expect(card.parentElement.parentElement.lastElementChild).toHaveClass("text-micro");
        },
    );

    it.each([AgentConversationMessage, WorkspaceAgentConversationMessage])(
        "keeps badge examples in code and preserves surrounding text",
        (Message) => {
            render(
                <Message
                    role="assistant"
                    content={
                        "作者配置徽章。\n\n```markdown\n[![Stars](徽章图片地址)](项目地址)\n```\n\n查看源码。"
                    }
                />,
            );
            expect(screen.getByText("作者配置徽章。")).toBeInTheDocument();
            expect(screen.getByText("查看源码。")).toBeInTheDocument();
            expect(
                screen.queryByRole("img", { name: "Stars" }),
            ).not.toBeInTheDocument();
            expect(document.querySelector("code")).toHaveTextContent(
                "[![Stars](徽章图片地址)](项目地址)",
            );
        },
    );
});

describe("voice reply", () => {
    it("plays the Azure-synthesized blob and toggles to stop", async () => {
        agentTtsService.synthesize.mockResolvedValue(
            new Blob(["mp3"], { type: "audio/mpeg" }),
        );
        render(<AgentMessageActions content="你好" role="assistant" />);
        fireEvent.click(screen.getByRole("button", { name: "Read reply aloud" }));
        await waitFor(() =>
            expect(
                screen.getByRole("button", { name: "Stop reading" }),
            ).toBeInTheDocument(),
        );
        expect(agentTtsService.synthesize).toHaveBeenCalledWith(
            "你好",
            expect.objectContaining({ signal: expect.any(AbortSignal) }),
        );
        expect(audioInstances).toHaveLength(1);
        expect(audioInstances[0].play).toHaveBeenCalledOnce();
        expect(speechSynthesisMock.speak).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole("button", { name: "Stop reading" }));
        expect(audioInstances[0].pause).toHaveBeenCalledOnce();
        expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:voice");
        expect(
            screen.getByRole("button", { name: "Read reply aloud" }),
        ).toBeInTheDocument();
    });

    it("falls back to browser speech when synthesis fails (quota/disabled)", async () => {
        agentTtsService.synthesize.mockRejectedValue(new Error("429"));
        render(<AgentMessageActions content="额度用完了" role="assistant" />);
        fireEvent.click(screen.getByRole("button", { name: "Read reply aloud" }));
        await waitFor(() =>
            expect(speechSynthesisMock.speak).toHaveBeenCalledOnce(),
        );
        expect(speechSynthesisMock.speak.mock.calls[0][0].text).toBe("额度用完了");
        expect(
            screen.getByRole("button", { name: "Stop reading" }),
        ).toBeInTheDocument();
    });
});
