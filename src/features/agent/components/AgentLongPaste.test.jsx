import { useRef, useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import AgentComposer from "./AgentComposer";
import useAgentAttachments from "../hooks/useAgentAttachments";
import { agentConversationService } from "../services/agentConversationService";

vi.mock("../services/agentConversationService", () => ({
    agentConversationService: { uploadAttachment: vi.fn() },
}));
const toast = { warning: vi.fn(), error: vi.fn() };
const t = key => key.split(".").at(-1);
function Harness({ initial = "总结", active = false }) {
    const [input, setInput] = useState(initial);
    const files = useAgentAttachments({ t, toast });
    return <AgentComposer {...files} input={input} t={t} onInputChange={setInput}
        isActive={active} canSteer={active} fileInputRef={useRef(null)} textareaRef={useRef(null)}
        onFilesSelected={files.handleFilesSelected} onRemoveAttachment={files.handleRemoveAttachment}
        onRetryAttachment={files.handleRetryAttachment} />;
}
const upload = agentConversationService.uploadAttachment;
const paste = (element, text, files = []) => fireEvent.paste(element, { clipboardData: { files, getData: () => text } });
const ready = file => Promise.resolve({ name: file.name, id: 7, url: "/file", contentType: file.type, size: file.size });

it("leaves 10000 characters native, preserves the prompt, edits then restores a longer paste", async () => {
    upload.mockReset().mockImplementation(ready);
    render(<Harness />);
    const input = screen.getByRole("textbox");
    input.setSelectionRange(2, 2);
    expect(paste(input, "字".repeat(10000))).toBe(true);
    expect(upload).not.toHaveBeenCalled();
    const text = "年".repeat(100000);
    expect(paste(input, text)).toBe(false);
    expect(input.value).toBe("总结");
    expect(upload.mock.calls[0][0].size).toBe(300000);
    fireEvent.click(await screen.findByTitle("editPaste"));
    const editor = screen.getByRole("textbox", {name: "pastedText.txt"});
    expect(editor.value).toBe(text);
    fireEvent.change(editor, {target: { value: "修改后" }});
    fireEvent.click(screen.getByText("savePaste"));
    await waitFor(() => expect(screen.getByTitle("editPaste")).toBeInTheDocument());
    expect(upload).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByTitle("editPaste"));
    fireEvent.click(screen.getByText("restorePaste"));
    expect(input.value).toBe("总结修改后");
    expect(screen.queryByTitle("editPaste")).toBeNull();
});

it("keeps failed text recoverable and numbers repeated pastes without dropping mixed files", async () => {
    upload.mockReset().mockRejectedValueOnce(new Error("offline")).mockImplementation(ready);
    render(<Harness />);
    const input = screen.getByRole("textbox");
    const text = "中".repeat(10001);
    paste(input, text, [new File(["x"], "notes.docx")]);
    paste(input, text);
    await screen.findByText("attachmentUploadFailed");
    await screen.findByText("pastedText (2).txt");
    expect(upload.mock.calls.map(([file]) => file.name)).toEqual(["pastedText.txt", "notes.docx", "pastedText (2).txt"]);
    fireEvent.click(screen.getByText("pastedText.txt"));
    expect(screen.getByRole("textbox", { name: "pastedText.txt" }).value).toBe(text);
    fireEvent.click(screen.getByText("restorePaste"));
    expect(input.value).toContain(text);
    expect(screen.getByText("notes.docx")).toBeInTheDocument();
});

it("converts a short paste when the resulting body would exceed 50000", async () => {
    upload.mockReset().mockImplementation(ready);
    render(<Harness initial={"a".repeat(49999)} />);
    const input = screen.getByRole("textbox");
    expect(paste(input, "xx")).toBe(false);
    await screen.findByTitle("editPaste");
    expect(input.value.length).toBe(49999);
});

it("does not upload documents into a text-only steering request", () => {
    upload.mockReset();
    render(<Harness active />);
    expect(paste(screen.getByRole("textbox"), "x".repeat(10001))).toBe(true);
    expect(upload).not.toHaveBeenCalled();
});


it("keeps the draft intact when all ten slots are used", async () => {
    upload.mockReset().mockImplementation(ready);
    toast.warning.mockClear();
    render(<Harness />);
    const input = screen.getByRole("textbox");
    const files = Array.from({ length: 10 }, (_, i) => new File(["a"], i + ".txt"));
    paste(input, "", files);
    await screen.findByText("9.txt");
    paste(input, "x".repeat(10001));
    expect(toast.warning).toHaveBeenCalledWith("attachmentLimit");
    expect(upload).toHaveBeenCalledTimes(10);
    expect(input.value).toBe("总结");
});
