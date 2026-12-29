import React, { createRef } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import AgentComposer from "./AgentComposer";

const astra = { model: "gpt-6.3-astra", reasoningEfforts: ["low", "medium", "high", "xhigh", "max"] };
const luna = { model: "gpt-6-luna", reasoningEfforts: ["none", ...astra.reasoningEfforts] };

const renderComposer = (overrides = {}) => {
    const onSubmit = vi.fn();
    const onCancel = vi.fn();
    render(
        <AgentComposer
            input="你好"
            attachments={[]}
            locked={false}
            uploadingAttachments={false}
            canSend
            isActive={false}
            fileInputRef={createRef()}
            textareaRef={createRef()}
            onInputChange={vi.fn()}
            onFilesSelected={vi.fn()}
            onRemoveAttachment={vi.fn()}
            onSubmit={onSubmit}
            onCancel={onCancel}
            t={(key, fallback) => fallback || key}
            {...overrides}
        />,
    );
    return { onSubmit, onCancel };
};

it("requests Storybook immediately even with an empty draft", () => {
    const { onSubmit } = renderComposer({ input: "", canSend: false });
    fireEvent.click(screen.getByRole("button", { name: "storybook.launch" }));
    expect(onSubmit).toHaveBeenCalledWith("storybook");
});

describe("AgentComposer 回车发送", () => {
    it("keeps the expanded draft stable when its text fits only at the wider expanded width", () => {
        const scrollHeight = vi
            .spyOn(HTMLTextAreaElement.prototype, "scrollHeight", "get")
            .mockImplementation(function () {
                return this.closest("[data-multiline]").dataset.multiline ===
                    "true"
                    ? 40
                    : 64;
            });
        try {
            renderComposer({ input: "临界宽度下刚好需要换行的消息" });
            const textarea = screen.getByRole("textbox");
            expect(textarea.closest("[data-multiline]")).toHaveAttribute(
                "data-multiline",
                "true",
            );
            expect(textarea.style.height).toBe("40px");
            expect(scrollHeight.mock.calls.length).toBeLessThan(5);
        } finally {
            scrollHeight.mockRestore();
        }
    });

    it("shrinks the text area but keeps both rows after clearing", () => {
        const scrollHeight = vi
            .spyOn(HTMLTextAreaElement.prototype, "scrollHeight", "get")
            .mockImplementation(function () {
                return this.value ? 64 : 40;
            });
        try {
            const Harness = () => {
                const [input, setInput] = React.useState("需要换行的消息");
                const textareaRef = React.useRef(null);
                return (
                    <AgentComposer
                        input={input}
                        attachments={[]}
                        textareaRef={textareaRef}
                        fileInputRef={React.useRef(null)}
                        onInputChange={setInput}
                        t={(key) => key}
                    />
                );
            };
            render(<Harness />);
            const textarea = screen.getByRole("textbox");
            expect(textarea.closest("[data-multiline]")).toHaveAttribute(
                "data-multiline",
                "true",
            );
            expect(textarea.style.height).toBe("64px");
            fireEvent.change(textarea, { target: { value: "" } });
            expect(textarea.style.height).toBe("40px");
            expect(textarea.closest("[data-multiline]")).toHaveAttribute(
                "data-multiline",
                "true",
            );
        } finally {
            scrollHeight.mockRestore();
        }
    });

    it("sends on a plain Enter", () => {
        const { onSubmit } = renderComposer();

        fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });

        expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    it("keeps Shift+Enter as a newline", () => {
        const { onSubmit } = renderComposer();

        fireEvent.keyDown(screen.getByRole("textbox"), {
            key: "Enter",
            shiftKey: true,
        });

        expect(onSubmit).not.toHaveBeenCalled();
    });

    it("lets the IME keep Enter while a candidate is being composed", () => {
        // 回归：中文/日文输入法里回车是"确认候选词"，不是发送。
        // 不判合成态的话，拼音打到一半就被当成发送——输入框被清空，
        // 一条带着半截拼音的消息飞出去。
        const { onSubmit } = renderComposer();

        fireEvent.keyDown(screen.getByRole("textbox"), {
            key: "Enter",
            isComposing: true,
        });

        expect(onSubmit).not.toHaveBeenCalled();
    });

    it("does not send while the composer is locked", () => {
        const { onSubmit } = renderComposer({ locked: true });

        fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });

        expect(onSubmit).not.toHaveBeenCalled();
    });

    it("shows a disabled stopping state after the stop action starts", () => {
        const { onCancel } = renderComposer({
            isActive: true,
            isCancelling: true,
        });
        const stopButton = screen.getByRole("button", {
            name: "blog.agentChat.stopping",
        });

        expect(stopButton).toBeDisabled();
        fireEvent.click(stopButton);
        expect(onCancel).not.toHaveBeenCalled();
    });

    it("shows the current model effort and persists a deep thinking selection", () => {
        renderComposer({ availableModels: [luna] });
        fireEvent.click(screen.getByText("GPT-6 Luna"));
        const slider = screen.getByRole("slider");
        expect(slider).toHaveAttribute("max", "5");
        expect(slider.value).toBe("2");
        fireEvent.change(slider, { target: { value: "5" } });
        expect(slider).toHaveAttribute("aria-valuetext", "blog.agentChat.effort.max");
        expect(localStorage.getItem("agent.reasoningEffort.gpt-6-luna")).toBe("max");
        localStorage.removeItem("agent.reasoningEffort.gpt-6-luna");
    });

    it("opens the approval mode menu and emits the chosen mode", () => {
        const onChangeApprovalMode = vi.fn();
        renderComposer({
            approvalMode: "ask",
            onChangeApprovalMode,
        });
        fireEvent.click(
            screen.getByRole("button", {
                name: "blog.agentChat.approvalModes.ask.short",
            }),
        );
        const fullAccess = screen.getByRole("menuitemradio", {
            name: /blog\.agentChat\.approvalModes\.full_access\.title/,
        });
        fireEvent.click(fullAccess);
        expect(onChangeApprovalMode).toHaveBeenCalledWith("full_access");
    });

    it("does not open plugin mentions inside email addresses", () => {
        renderComposer({ input: "Send to alice", plugins: [{ id: 1, name: "Example plugin" }] });
        const input = screen.getByRole("textbox");
        input.setSelectionRange(input.value.length, input.value.length);
        fireEvent.keyDown(input, { key: "@" });
        expect(screen.queryByText("Example plugin")).not.toBeInTheDocument();
    });

    it("opens plugin mentions at a word boundary", () => {
        renderComposer({ input: "", plugins: [{ id: 1, name: "Example plugin", key: "example" }] });
        fireEvent.keyDown(screen.getByRole("textbox"), { key: "@" });
        expect(screen.getByText("Example plugin")).toBeInTheDocument();
    });
    it("does not open an empty plugin menu", () => {
        renderComposer({ input: "", plugins: [] });
        fireEvent.keyDown(screen.getByRole("textbox"), { key: "@" });
        expect(screen.queryByText("选择后会插入到当前消息")).not.toBeInTheDocument();
    });

    it("renders per-file uploading progress, ready, and error cards with cancel and retry actions", () => {
        const onRemoveAttachment = vi.fn();
        const onRetryAttachment = vi.fn();
        renderComposer({
            uploadingAttachments: true,
            canSend: false,
            attachmentItems: [
                {
                    clientId: "att-1",
                    status: "ready",
                    url: "https://oss.example/1.docx",
                    name: "杨双简历.docx",
                    contentType:
                        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                },
                {
                    clientId: "att-2",
                    status: "uploading",
                    name: "宁中宁个人简历2.docx",
                    contentType:
                        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                    progress: 42,
                },
                {
                    clientId: "att-3",
                    status: "error",
                    name: "失败文件.pdf",
                    contentType: "application/pdf",
                    progress: 0,
                },
            ],
            onRemoveAttachment,
            onRetryAttachment,
        });

        expect(screen.getByText("杨双简历.docx")).toBeInTheDocument();
        expect(screen.getByText("宁中宁个人简历2.docx")).toBeInTheDocument();
        expect(screen.getByText("42%")).toBeInTheDocument();
        expect(
            screen.getByRole("progressbar", { name: "宁中宁个人简历2.docx" }),
        ).toHaveAttribute("aria-valuenow", "42");

        fireEvent.click(
            screen.getByRole("button", {
                name: "blog.agentChat.cancelAttachmentUpload",
            }),
        );
        expect(onRemoveAttachment).toHaveBeenCalledWith("att-2");

        fireEvent.click(
            screen.getByRole("button", {
                name: "blog.agentChat.retryAttachmentUpload",
            }),
        );
        expect(onRetryAttachment).toHaveBeenCalledWith("att-3");

        expect(
            screen.getByRole("button", { name: "blog.agentChat.send" }),
        ).toBeDisabled();
    });
});

it("sends image edits without a billing prompt",()=>{
    const {onSubmit}=renderComposer({input:"编辑图片"});
    expect(screen.queryByRole("checkbox",{name:"blog.agentChat.allowPaidEdit"})).toBeNull();
    fireEvent.click(screen.getByRole("button",{name:"blog.agentChat.send"}));
    expect(onSubmit).toHaveBeenCalledWith();
});

it("selects detailed modeling without submitting or losing the request", () => {
    const onInputChange = vi.fn();
    const { onSubmit } = renderComposer({
        attachments: [{ url: "blob:test", contentType: "image/png", name: "ref.png" }],
        onInputChange, t: key => key,
    });
    fireEvent.click(screen.getByText("blog.agentChat.model3d.fine"));
    expect(onInputChange).toHaveBeenCalledWith("blog.agentChat.model3d.finePrompt你好");
    expect(onSubmit).not.toHaveBeenCalled();
});

it("finds runtime tools in the existing mention picker and inserts the stable identifier", async () => {
    const { agentPluginService } = await import("../services/agentPluginService");
    const catalog = vi.spyOn(agentPluginService, "listRuntimeTools").mockResolvedValue([
        { name: "generate_3d_model", category: "modeling", brief: "3D" },
    ]);
    const onInputChange = vi.fn();
    try {
        renderComposer({ input: "@generate", onInputChange, t: key => key });
        const option = await screen.findByRole("option", { name: /generate_3d_model/ });
        fireEvent.click(option);
        expect(onInputChange).toHaveBeenCalledWith("@generate_3d_model ");
    } finally {
        catalog.mockRestore();
    }
});

it("keeps tools but hides capability packs and fits the add menu above the composer", async () => {
    const { agentPluginService } = await import("../services/agentPluginService");
    const catalog = vi.spyOn(agentPluginService, "listRuntimeTools").mockResolvedValue([
        { name: "generate_3d_model", category: "modeling", brief: "3D" },
    ]);
    const rect = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ top: 0, bottom: 260 });
    try {
        renderComposer({ input: "@", t: key => key });
        await screen.findByRole("option", { name: /generate_3d_model/ });
        expect(screen.queryByText("pack_modeling")).toBeNull();
        fireEvent.click(screen.getByTitle("blog.agentChat.addAttachment"));
        const tool = await screen.findByText("generate_3d_model");
        expect(screen.queryByText("pack_modeling")).toBeNull();
        expect(tool.closest(".overflow-y-auto").style.maxHeight).toContain("248px");
    } finally {
        rect.mockRestore();
        catalog.mockRestore();
    }
});

it("keeps controls below the empty draft and submits the original model ID", () => {
    const onChangeModel = vi.fn();
    renderComposer({
        input: "",
        availableModels: [astra, luna],
        onChangeModel,
        onChangeApprovalMode: vi.fn(),
    });
    const layout = screen.getByRole("textbox").closest(".agent-composer-layout");
    expect(layout).toHaveClass("flex-col");
    const toolbar = layout.querySelector(".agent-composer-toolbar");
    expect(toolbar).toContainElement(screen.getByText("GPT-6.3 Astra"));
    expect(toolbar).toContainElement(screen.getByLabelText("blog.agentChat.send"));
    fireEvent.click(screen.getByText("GPT-6.3 Astra"));
    fireEvent.click(screen.getByRole("button", { name: "blog.agentChat.selectModelTitle" }));
    fireEvent.click(screen.getByText("GPT-6 Luna"));
    expect(onChangeModel).toHaveBeenCalledWith("gpt-6-luna");
});

it("inserts only finalized speech at the selection and aborts on unmount", () => {
    const onInputChange = vi.fn();
    let speech;
    vi.stubGlobal("SpeechRecognition", class {
        constructor() { speech = this; }
        start = vi.fn();
        abort = vi.fn();
        stop = vi.fn();
    });
    try {
        renderComposer({ input: "a-b", onInputChange });
        screen.getByRole("textbox").setSelectionRange(1, 2);
        fireEvent.click(screen.getByLabelText("blog.agentChat.voice.start"));
        expect(speech.start).toHaveBeenCalledOnce();
        const result = [{ transcript: "voice" }];
        speech.onresult({ resultIndex: 0, results: [result] });
        expect(onInputChange).not.toHaveBeenCalled();
        result.isFinal = true;
        speech.onresult({ resultIndex: 0, results: [result] });
        expect(onInputChange).toHaveBeenCalledWith("avoiceb");
        fireEvent.click(screen.getByLabelText("blog.agentChat.voice.stop"));
        expect(speech.stop).toHaveBeenCalledOnce();
        cleanup();
        expect(speech.abort).toHaveBeenCalledOnce();
    } finally {
        vi.unstubAllGlobals();
    }
});

it("remembers the selected reasoning level in the model menu", () => {
    renderComposer({ availableModels: [astra] });
    fireEvent.click(screen.getByText("GPT-6.3 Astra"));
    expect(screen.queryByText("blog.agentChat.selectModelTitle")).toBeNull();
    const slider = screen.getByRole("slider");
    expect(slider.value).toBe("1");
    fireEvent.change(slider, { target: { value: "3" } });
    expect(localStorage.getItem("agent.reasoningEffort.gpt-6.3-astra")).toBe("xhigh");
    localStorage.removeItem("agent.reasoningEffort.gpt-6.3-astra");
});

it("opens the model list on demand and resets only the reasoning preference", () => {
    const onChangeModel = vi.fn();
    renderComposer({ availableModels: [astra, { model: "other" }], onChangeModel });
    const trigger = screen.getByRole("button", { name: "blog.agentChat.selectModel" });
    fireEvent.click(trigger);
    expect(screen.queryByRole("listbox")).toBeNull();
    fireEvent.change(screen.getByRole("slider"), { target: { value: "0" } });
    fireEvent.click(screen.getByLabelText("blog.agentChat.effort.reset"));
    expect(screen.getByRole("slider").value).toBe("1");
    expect(localStorage.getItem("agent.reasoningEffort.gpt-6.3-astra")).toBe("medium");
    fireEvent.click(screen.getByRole("button", { name: "blog.agentChat.selectModelTitle" }));
    fireEvent.keyDown(screen.getByRole("option", { selected: true }), { key: "ArrowDown" });
    expect(document.activeElement.textContent).toBe("other");
    fireEvent.keyDown(document.activeElement, { key: "Escape" });
    expect(document.activeElement).toBe(screen.getByRole("slider"));
    expect(onChangeModel).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "blog.agentChat.selectModelTitle" }));
    fireEvent.click(screen.getByRole("option", { name: "other" }));
    expect(onChangeModel).toHaveBeenCalledWith("other");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
    localStorage.removeItem("agent.reasoningEffort.gpt-6.3-astra");
});

it("switches models without leaking unsupported levels or a previous selection", () => {
    const plain = { model: "plain", reasoningEfforts: [] };
    function Example() {
        const [selectedModel, onChangeModel] = React.useState(astra.model);
        return <AgentComposer input="" attachments={[]} availableModels={[astra, luna, plain]}
            selectedModel={selectedModel} onChangeModel={onChangeModel} t={key => key}
            fileInputRef={createRef()} textareaRef={createRef()} />;
    }
    render(<Example />);
    const open = () => fireEvent.click(screen.getByRole("button", { name: "blog.agentChat.selectModel" }));
    const list = () => fireEvent.click(screen.getByRole("button", { name: "blog.agentChat.selectModelTitle" }));
    open();
    expect(screen.getByRole("slider").max).toBe("4");
    fireEvent.change(screen.getByRole("slider"), { target: { value: "0" } });
    expect(screen.queryByText("1/5")).toBeNull();
    fireEvent.change(screen.getByRole("slider"), { target: { value: "4" } });
    list();
    fireEvent.click(screen.getByRole("option", { name: "GPT-6 Luna" }));
    open();
    expect(screen.getByRole("slider").value).toBe("2");
    expect(screen.queryByText("3/6")).toBeNull();
    list();
    fireEvent.click(screen.getByRole("option", { name: "plain" }));
    open();
    expect(screen.queryByRole("slider")).toBeNull();
    fireEvent.click(screen.getByRole("option", { name: "GPT-6.3 Astra" }));
    open();
    expect(screen.getByRole("slider").value).toBe("4");
    localStorage.removeItem("agent.reasoningEffort.gpt-6.3-astra");
});

it("only offers steering for a running task with text, including Enter", () => {
    const { onSubmit, onCancel } = renderComposer({ locked: true, isActive: true, canSteer: true });
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });
    fireEvent.click(screen.getByLabelText("blog.agentChat.steer"));
    expect(onSubmit).toHaveBeenCalledTimes(2);
    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("blog.agentChat.pause")).toBeNull();
});

it("guards both steering entry points during submission", () => {
    const { onSubmit } = renderComposer({ locked: true, isActive: true, canSteer: true, isSending: true });
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });
    expect(screen.getByLabelText("blog.agentChat.sending")).toBeDisabled();
    expect(screen.queryByLabelText("blog.agentChat.pause")).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
});

it("offers only pause for whitespace and never triggers it on Enter or a second click", () => {
    const { onSubmit, onCancel } = renderComposer({ input: "  ", canSend: false, locked: true, isActive: true, canSteer: true });
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });
    const pause = screen.getByLabelText("blog.agentChat.pause");
    fireEvent.click(pause, { detail: 2 });
    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("blog.agentChat.steer")).toBeNull();
    fireEvent.click(pause);
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onSubmit).not.toHaveBeenCalled();
});

it("uses send for a new attachment after pausing", () => {
    const { onSubmit } = renderComposer({ input: "", isPaused: true, attachments: [{ name: "note.txt", url: "https://example.com/note.txt" }] });
    expect(screen.queryByLabelText("blog.agentChat.resume")).toBeNull();
    fireEvent.click(screen.getByLabelText("blog.agentChat.send"));
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith();
});
