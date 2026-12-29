import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { createInstance } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import en from "@/locales/en";
import zh from "@/locales/zh";
import AdminConversationMessages from "./AdminConversationMessages";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@shared/hooks/useToast", () => ({ useToast: () => toast }));
let writeText;
beforeEach(() => {
    vi.clearAllMocks();
    writeText = vi.fn().mockResolvedValue();
    vi.stubGlobal("navigator", { clipboard: { writeText } });
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
async function mount(records, lng = "en") {
    const i18n = createInstance();
    await i18n.use(initReactI18next).init({ lng, resources: { en: { translation: en }, zh: { translation: zh } }, interpolation: { escapeValue: false } });
    return render(<I18nextProvider i18n={i18n}><AdminConversationMessages records={records} conversationId="361" /></I18nextProvider>);
}

it("copies the exact JSON-looking user input, retaining tabs, spaces, blank lines and line endings", async () => {
    const input = '  {"name": "original"}\r\n\tColumn A\t\tColumn C  \r\n\r\n';
    await mount([{ id: 3788, role: "user", content: input }]);
    fireEvent.click(screen.getByRole("button", { name: "Copy input" }));
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith("Source copied"));
    expect(writeText).toHaveBeenCalledWith(input);
    fireEvent.click(screen.getByRole("button", { name: "View source" }));
    expect(screen.getByRole("textbox", { name: "Message source" })).toHaveAttribute("readonly");
    expect(screen.getByRole("textbox", { name: "Message source" }).value).toBe(input.replaceAll("\r\n", "\n"));
    expect(writeText).toHaveBeenCalledTimes(1);
});

it("collapses long inputs while keeping the full source available and shows truncation in the source dialog", async () => {
    const input = Array.from({ length: 85 }, (_, i) => `${i}\tHospital\t\tNormal`).join("\n");
    await mount([{ id: 3788, role: "user", content: input, truncated: 1 }]);
    const expand = screen.getByRole("button", { name: "Expand message" });
    expect(expand).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(expand);
    expect(screen.getByRole("button", { name: "Collapse message" })).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(screen.getByRole("button", { name: "View source" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("textbox")).toHaveValue(input);
    expect(within(dialog).getByText("This record contains truncated content.")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Copy source" }));
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledWith(input));
});

it("offers a manual source fallback when clipboard access is denied and prevents duplicate copies", async () => {
    let fail;
    writeText.mockImplementation(() => new Promise((_, reject) => { fail = reject; }));
    await mount([{ id: 1, role: "user", content: "original" }]);
    const button = screen.getByRole("button", { name: "Copy input" });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(writeText).toHaveBeenCalledTimes(1);
    await act(async () => fail(new Error("denied")));
    expect(toast.error).toHaveBeenCalledWith("Copy failed. Select the source text and copy it manually.");
    expect(within(screen.getByRole("dialog")).getByRole("textbox")).toHaveValue("original");
    expect(button).toBeEnabled();
});

it("downloads the exact source text as UTF-8 without diagnostic metadata", async () => {
    const input = "a\tb\n  c\n";
    const create = vi.fn().mockReturnValue("blob:source");
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    await mount([{ id: 3788, role: "user", content: input }]);
    fireEvent.click(screen.getByRole("button", { name: "View source" }));
    fireEvent.click(screen.getByRole("button", { name: "Download TXT" }));
    expect(create.mock.calls[0][0].type).toBe("text/plain;charset=utf-8");
    expect(await new Promise(resolve => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.readAsText(create.mock.calls[0][0]); })).toBe(input);
    expect(click.mock.instances[0].download).toBe("conversation-361-message-3788.txt");
});

it("renders replies, public progress, plans and file names in conversation order without loading attachment URLs", async () => {
    await mount([
        { id: 1, role: "user", content: "Generate Excel", attachments_json: '[{"name":"input.tsv","url":"https://private.example/input"}]' },
        { id: 2, role: "assistant", kind: "commentary", content: '{"message":"Checking the data"}' },
        { id: 3, role: "assistant", kind: "plan", content: '[{"title":"Create workbook","status":"DONE"}]' },
        { id: 4, role: "assistant", kind: "artifact", content: '{"name":"result.xlsx","files":[{"url":"https://private.example/file"}]}' },
        { id: 5, role: "assistant", kind: "answer", content: '**Ready**\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n![private](https://private.example/image)\n<script>alert(1)</script>' },
    ]);
    expect(screen.getAllByRole("article").map(el => el.getAttribute("aria-label"))).toEqual(["User message #1", "Assistant message #2", "Assistant message #3", "Assistant message #4", "Assistant message #5"]);
    expect(screen.getByText("Checking the data")).toBeInTheDocument();
    expect(screen.getByText("Done")).toBeInTheDocument();
    expect(screen.getByText("result.xlsx")).toBeInTheDocument();
    expect(screen.getByText("input.tsv")).toBeInTheDocument();
    expect(screen.getByText("Ready").tagName).toBe("STRONG");
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(document.querySelector("img, script, iframe")).toBeNull();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
});

it("falls back to literal text for malformed structured messages and translates Chinese controls", async () => {
    await mount([{ id: 1, role: "assistant", kind: "commentary", content: '{"message":' }, { id: 2, role: "user", content: "生成excel、" }], "zh");
    expect(screen.getByText('{"message":')).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "复制输入" })).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "查看原文" })[1]);
    expect(screen.getByRole("dialog", { name: "消息 #2 原文" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "消息原文" })).toHaveValue("生成excel、");
});
