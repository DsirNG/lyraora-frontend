import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AgentPresentationDialog from "./AgentPresentationDialog";
import PresentationResultCard from "./PresentationResultCard";
import { agentPresentationService } from "../services/agentPresentationService";
import { agentConversationService } from "../services/agentConversationService";
import { safePresentationUrl } from "./presentation";
import { createInstance } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import zh from "@/locales/zh";

const locale = createInstance();
await locale.use(initReactI18next).init({ lng: "zh", resources: { zh: { translation: zh } }, interpolation: { escapeValue: false } });
const localRender = element => render(<I18nextProvider i18n={locale}>{element}</I18nextProvider>);

const { warning } = vi.hoisted(() => ({ warning: vi.fn() }));
vi.mock("@shared/hooks/useToast", () => ({ useToast: () => ({ warning }) }));
vi.mock("../services/agentPresentationService", () => ({ agentPresentationService: { get: vi.fn(), action: vi.fn() } }));
const id = "a".repeat(32);
const base = { id, conversationId: 9, version: 1, currentVersion: 1, status: "completed", history: [{version:1,status:"completed"}],
    deck: { title: "A saved presentation", slides: [
        { title: "First page", bullets: ["Keep unchanged"], notes: "", layout: "bullets", sources: [] },
        { title: "Second page", bullets: ["Revise me"], notes: "Speaker notes", layout: "bullets", sources: [{title:"Evidence",url:"https://source.test/"}] },
    ] }, files: { pptx: {url:"https://files.test/deck.pptx"}, previews: [{url:"https://files.test/1.png"},{url:"https://files.test/2.png"}] } };
beforeEach(() => { vi.clearAllMocks(); agentPresentationService.get.mockResolvedValue(structuredClone(base)); });
afterEach(() => { vi.useRealTimers(); });
const open = () => localRender(<MemoryRouter initialEntries={[`/app/9?presentation=${id}`]}><AgentPresentationDialog /></MemoryRouter>);

describe("PPT source references", () => {
    const renderQuotes = props => localRender(<MemoryRouter><AgentPresentationDialog selectedId={id} {...props} /></MemoryRouter>);

    it("quotes current unsaved title and body without including speaker notes", async () => {
        const onReference = vi.fn();
        renderQuotes({ onReference });
        fireEvent.click(await screen.findByRole("button", { name: "修改此页" }));
        fireEvent.change(screen.getByRole("textbox", { name: "页面标题" }), { target: { value: "Draft title" } });
        fireEvent.change(screen.getByRole("textbox", { name: "内容块（每行一条）" }), { target: { value: "Draft body" } });
        fireEvent.click(screen.getByRole("button", { name: "引用本页" }));
        expect(onReference).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
            id, page: 1, version: 1, draft: true, kind: "page", text: "Draft title · Draft body",
        }));
        expect(agentPresentationService.action).not.toHaveBeenCalled();
    });

    it("quotes only the selected note text when the user explicitly selects notes", async () => {
        const onReference = vi.fn();
        renderQuotes({ onReference });
        fireEvent.click(await screen.findByRole("button", { name: "第 2 页" }));
        fireEvent.click(screen.getByRole("button", { name: "修改此页" }));
        const notes = screen.getByRole("textbox", { name: "演讲备注" });
        notes.focus();
        notes.setSelectionRange(0, 7);
        fireEvent.select(notes);
        fireEvent.click(screen.getByRole("button", { name: "引用选中文字" }));
        expect(onReference).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ page: 2, draft: true, kind: "text", text: "Speaker" }));
    });

    it("opens the matching current page and warns when the quoted version changed", async () => {
        const finishVisit = vi.fn();
        const visit = { id, page: 2, version: 0, kind: "title", text: "Old title" };
        renderQuotes({ visit, finishVisit });
        await waitFor(() => expect(finishVisit).toHaveBeenCalledWith(visit));
        expect(screen.getByRole("button", { name: "第 2 页" })).toHaveAttribute("aria-current", "page");
        expect(warning).toHaveBeenCalledWith(expect.stringContaining("0"));
    });

    it("keeps an unfinished editor when a reference points to another page", async () => {
        const finishVisit = vi.fn();
        const props = { onReference: vi.fn(), finishVisit };
        const { rerender } = renderQuotes(props);
        fireEvent.click(await screen.findByRole("button", { name: "修改此页" }));
        fireEvent.change(screen.getByRole("textbox", { name: "页面标题" }), { target: { value: "Keep this draft" } });
        rerender(<I18nextProvider i18n={locale}><MemoryRouter><AgentPresentationDialog selectedId={id} {...props}
            visit={{ id, page: 2, version: 1, kind: "page", text: "Second page" }} /></MemoryRouter></I18nextProvider>);
        await waitFor(() => expect(warning).toHaveBeenCalledWith("请先保存或取消正在编辑的页面，再跳到引用页"));
        expect(screen.getByRole("textbox", { name: "页面标题" })).toHaveValue("Keep this draft");
        expect(screen.getByRole("button", { name: "第 1 页" })).toHaveAttribute("aria-current", "page");
        expect(agentPresentationService.action).not.toHaveBeenCalled();
    });
});

describe("presentation lifecycle", () => {
    it("keeps chat usable, restores the last viewed page and returns focus to the result card", async () => {
        localRender(<MemoryRouter><input aria-label="Chat input" /><PresentationResultCard result={{result:base}}/><AgentPresentationDialog/></MemoryRouter>);
        const opener = screen.getByRole("button", {name:"打开预览与编辑"});
        opener.focus();
        fireEvent.click(opener);
        const panel = await screen.findByRole("complementary", {name:"演示文稿"});
        await within(panel).findByRole("button", {name:"第 2 页"});
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        fireEvent.change(screen.getByRole("textbox", {name:"Chat input"}), {target:{value:"Revise the second slide"}});
        fireEvent.keyDown(panel, {key:"ArrowRight"});
        expect(within(panel).getByRole("img", {name:"第 2 页预览"})).toHaveAttribute("src", "https://files.test/2.png");
        expect(within(panel).getByRole("button", {name:"第 2 页"})).toHaveAttribute("aria-current", "page");
        fireEvent.click(within(panel).getByRole("button", {name:"关闭预览"}));
        expect(opener).toHaveFocus();
        expect(screen.getByRole("textbox", {name:"Chat input"})).toHaveValue("Revise the second slide");
        fireEvent.click(opener);
        expect(await screen.findByRole("img", {name:"第 2 页预览"})).toBeInTheDocument();
    });
    it("does not discard edits on Escape or close and leaves text-field arrow keys alone", async () => {
        open();
        await screen.findByRole("button", {name:"修改此页"});
        fireEvent.click(screen.getByRole("button", {name:"修改此页"}));
        const title = screen.getByRole("textbox", {name:"页面标题"});
        fireEvent.change(title, {target:{value:"Unsaved"}});
        fireEvent.keyDown(title, {key:"ArrowRight"});
        fireEvent.keyDown(title, {key:"Escape"});
        expect(title).toHaveValue("Unsaved");
        expect(screen.getByRole("button", {name:"关闭预览"})).toBeDisabled();
        expect(screen.getByRole("button", {name:"第 1 页"})).toHaveAttribute("aria-current", "page");
    });
    it("restores the exact task from its URL and loads refreshed download links", async () => {
        open();
        await screen.findByText("A saved presentation");
        expect(agentPresentationService.get).toHaveBeenCalledWith(id,expect.objectContaining({signal:expect.any(AbortSignal)}));
        expect(screen.getByRole("link",{name:"下载可编辑 PPTX"})).toHaveAttribute("href","https://files.test/deck.pptx");
        expect(screen.getByRole("img")).toHaveAttribute("src","https://files.test/1.png");
    });
    it("revises only the selected page, retains sources and prevents duplicate submission", async () => {
        let complete;
        agentPresentationService.action.mockImplementation(() => new Promise(resolve => {complete=resolve;}));
        open(); await screen.findByText("A saved presentation");
        fireEvent.click(screen.getByRole("button",{name:"第 2 页"}));
        fireEvent.click(screen.getByRole("button",{name:"修改此页"}));
        fireEvent.change(screen.getByRole("textbox",{name:"页面标题"}),{target:{value:"A revised title"}});
        const save = screen.getByRole("button",{name:"保存并生成新版本"});
        fireEvent.click(save); fireEvent.click(save);
        expect(agentPresentationService.action).toHaveBeenCalledTimes(1);
        const payload=agentPresentationService.action.mock.calls[0][2];
        expect(payload.slideIndex).toBe(1);
        expect(payload.expectedVersion).toBe(1);
        expect(payload.slide.sources).toEqual(base.deck.slides[1].sources);
        expect(payload.slide.title).toBe("A revised title");
        expect(payload.slide.notes).toBe("Speaker notes");
        expect(payload).not.toHaveProperty("slides");
        await act(async()=>complete({...base,version:2,currentVersion:2,status:"queued"}));
    });
    it("retains editor input when saving fails and supports retry", async () => {
        agentPresentationService.action.mockRejectedValue(new Error("offline"));
        open(); await screen.findByText("A saved presentation");
        fireEvent.click(screen.getByRole("button",{name:"修改此页"}));
        fireEvent.change(screen.getByRole("textbox",{name:"页面标题"}),{target:{value:"Keep this draft"}});
        fireEvent.click(screen.getByRole("button",{name:"保存并生成新版本"}));
        await waitFor(()=>expect(screen.getByRole("button",{name:"保存并生成新版本"})).not.toBeDisabled());
        expect(screen.getByRole("textbox",{name:"页面标题"})).toHaveValue("Keep this draft");
    });
    it("uses the server confirmation for cancellation and aborts polling when closed", async () => {
        agentPresentationService.get.mockResolvedValue({...base,status:"rendering",files:undefined});
        agentPresentationService.action.mockResolvedValue({...base,status:"cancelled",files:undefined});
        const view=open(); await screen.findByText("A saved presentation");
        fireEvent.click(screen.getByRole("button",{name:"取消生成"}));
        await waitFor(()=>expect(agentPresentationService.action).toHaveBeenCalledWith(id,"cancel",expect.objectContaining({expectedVersion:1,requestId:expect.any(String)})));
        const signal=agentPresentationService.get.mock.calls[0][1].signal;
        view.unmount(); expect(signal.aborted).toBe(true);
    });
    it("opens the saved historical card without creating a new task and filters unsafe URLs", async () => {
        localRender(<MemoryRouter><PresentationResultCard result={{result:base}}/><AgentPresentationDialog/></MemoryRouter>);
        fireEvent.click(screen.getByRole("button",{name:"打开预览与编辑"}));
        await waitFor(()=>expect(agentPresentationService.get).toHaveBeenCalled());
        expect(agentPresentationService.action).not.toHaveBeenCalled();
        expect(safePresentationUrl("javascript:alert(1)")).toBeNull();
    });
});

describe("presentation preview switching", () => {
    const view = visible => <I18nextProvider i18n={locale}>
        <MemoryRouter initialEntries={['/app/9?presentation=' + id]}>
            <AgentPresentationDialog visible={visible} />
        </MemoryRouter>
    </I18nextProvider>;
    const button = name => screen.getByRole("button", { name });
    const title = () => screen.getByRole("textbox", { name: zh.presentation.slideTitle });
    const canvas = {
        ...base,
        deck: { ...base.deck, slides: [{
            ...base.deck.slides[0], layout: "canvas",
            elements: [{ type: "text", text: "First line", x: 50, y: 35, width: 480, height: 92 }],
        }] },
    };

    it("isolates draft state by presentation ID and releases discarded drafts", async () => {
        const other = { ...base, id: "b".repeat(32), deck: { ...base.deck, title: "Other deck" } };
        agentPresentationService.get.mockImplementation(async key => key === id ? base : other);
        localRender(<MemoryRouter>
            <PresentationResultCard result={base} /><PresentationResultCard result={other} />
            <AgentPresentationDialog />
        </MemoryRouter>);
        const [first, second] = screen.getAllByRole("button", { name: zh.presentation.open });
        fireEvent.click(first);
        fireEvent.click(await screen.findByRole("button", { name: "第 2 页" }));
        fireEvent.click(button(zh.presentation.edit));
        fireEvent.change(title(), { target: { value: "Unfinished A" } });
        fireEvent.click(second);
        fireEvent.click(await screen.findByRole("button", { name: zh.presentation.edit }));
        expect(title()).toHaveValue("First page");
        fireEvent.change(title(), { target: { value: "Unfinished B" } });
        fireEvent.click(first);
        expect(title()).toHaveValue("Unfinished A");
        expect(button("第 2 页")).toHaveAttribute("aria-current", "page");
        fireEvent.click(button(zh.presentation.discard));
        fireEvent.click(second);
        expect(title()).toHaveValue("Unfinished B");
        fireEvent.click(first);
        expect(await screen.findByRole("button", { name: "第 2 页" })).toHaveAttribute("aria-current", "page");
        fireEvent.click(button(zh.presentation.edit));
        expect(title()).toHaveValue("Second page");
        expect(agentPresentationService.action).not.toHaveBeenCalled();
    });

    it("keeps the original slide even if a newer version removes it, without overwriting the new deck", async () => {
        const { rerender } = render(view(true));
        fireEvent.click(await screen.findByRole("button", { name: "第 2 页" }));
        fireEvent.click(button(zh.presentation.edit));
        fireEvent.change(title(), { target: { value: "My local title" } });
        rerender(view(false));
        expect(agentPresentationService.get.mock.calls[0][1].signal.aborted).toBe(true);
        fireEvent.focus(window);
        expect(agentPresentationService.get).toHaveBeenCalledTimes(1);
        const latest = {
            ...base, version: 2, currentVersion: 2,
            deck: { title: "Shorter deck", slides: base.deck.slides.slice(0, 1) },
        };
        agentPresentationService.get.mockResolvedValue(latest);
        rerender(view(true));
        await screen.findByText(locale.t("presentation.draftConflict", { version: 1, latest: 2 }));
        expect(title()).toHaveValue("My local title");
        expect(button("第 2 页")).toHaveAttribute("aria-current", "page");
        fireEvent.click(button(zh.presentation.save));
        expect(warning).toHaveBeenCalledWith(zh.presentation.draftConflictHint);
        expect(agentPresentationService.action).not.toHaveBeenCalled();
        expect(title()).toHaveValue("My local title");
        fireEvent.click(button(zh.presentation.discard));
        expect(screen.getByText("Shorter deck")).toBeInTheDocument();
        expect(button("第 1 页")).toHaveAttribute("aria-current", "page");
    });

    it("preserves canvas selection, edited text and undo history across a temporary preview", async () => {
        agentPresentationService.get.mockResolvedValue(canvas);
        const { rerender } = render(view(true));
        fireEvent.click(await screen.findByRole("button", { name: zh.presentation.edit }));
        fireEvent.focus(await screen.findByRole("button", { name: "元素 1" }));
        const text = () => screen.getByRole("textbox", { name: "页面文字 1" });
        fireEvent.change(text(), { target: { value: "Edited line" } });
        rerender(view(false));
        expect(screen.queryByRole("button", { name: zh.presentation.undo })).toBeNull();
        rerender(view(true));
        expect(text()).toHaveValue("Edited line");
        fireEvent.click(button(zh.presentation.undo));
        expect(text()).toHaveValue("First line");
        fireEvent.click(button(zh.presentation.redo));
        expect(text()).toHaveValue("Edited line");
        expect(agentPresentationService.action).not.toHaveBeenCalled();
    });

    it("keeps an in-flight image upload attached to its draft and cancels it on unmount", async () => {
        agentPresentationService.get.mockResolvedValue(canvas);
        const upload = vi.spyOn(agentConversationService, "uploadAttachment");
        const pending = Promise.withResolvers();
        upload.mockReturnValueOnce(pending.promise);
        try {
            const { rerender, unmount } = render(view(true));
            fireEvent.click(await screen.findByRole("button", { name: zh.presentation.edit }));
            const image = new File(["image"], "plot.png", { type: "image/png" });
            fireEvent.change(screen.getByLabelText(zh.presentation.addImage), { target: { files: [image] } });
            const signal = upload.mock.calls[0][2].signal;
            expect(button(zh.presentation.save)).toBeDisabled();
            rerender(view(false));
            expect(signal.aborted).toBe(false);
            await act(async () => pending.resolve({ id: 123, url: "https://files.test/plot.png", contentType: "image/png" }));
            rerender(view(true));
            expect(screen.getByAltText("plot.png")).toHaveAttribute("src", "https://files.test/plot.png");
            expect(button(zh.presentation.save)).toBeEnabled();
            expect(agentPresentationService.action).not.toHaveBeenCalled();
            upload.mockReturnValueOnce(new Promise(() => {}));
            fireEvent.change(screen.getByLabelText(zh.presentation.addImage), { target: { files: [image] } });
            expect(upload).toHaveBeenCalledTimes(2);
            unmount();
            expect(upload.mock.calls[1][2].signal.aborted).toBe(true);
        } finally {
            upload.mockRestore();
        }
    });

    it("finishes a save once even when hidden and resumes with the new version", async () => {
        const pending = Promise.withResolvers();
        agentPresentationService.action.mockReturnValueOnce(pending.promise);
        const { rerender } = render(view(true));
        fireEvent.click(await screen.findByRole("button", { name: zh.presentation.edit }));
        fireEvent.click(button(zh.presentation.save));
        rerender(view(false));
        rerender(view(true));
        expect(button(zh.presentation.save)).toBeDisabled();
        expect(agentPresentationService.get).toHaveBeenCalledTimes(1);
        rerender(view(false));
        const saved = { ...base, version: 2, currentVersion: 2, status: "queued", files: undefined };
        agentPresentationService.get.mockResolvedValue(saved);
        await act(async () => pending.resolve(saved));
        rerender(view(true));
        await screen.findByText(/第 2 版/);
        expect(screen.queryByRole("textbox", { name: zh.presentation.slideTitle })).toBeNull();
        expect(agentPresentationService.action).toHaveBeenCalledTimes(1);
    });
});

describe("live presentation delivery in chat", () => {
    const card = () => localRender(<MemoryRouter><PresentationResultCard result={{result:{...base,status:"queued",files:undefined}}}/></MemoryRouter>);

    it("updates progress and exposes the completed download without opening the dialog", async () => {
        vi.useFakeTimers();
        agentPresentationService.get
            .mockResolvedValueOnce({...base,status:"rendering",files:undefined})
            .mockResolvedValueOnce({...base,status:"uploading",files:undefined});
        const view=card();
        await act(async()=>{});
        expect(screen.getByRole("status")).toHaveTextContent("校验与渲染中");
        expect(screen.queryByRole("link")).not.toBeInTheDocument();
        await act(async()=>vi.advanceTimersByTimeAsync(3000));
        expect(screen.getByRole("status")).toHaveTextContent("正在保存文件");
        await act(async()=>vi.advanceTimersByTimeAsync(3000));
        expect(screen.getByRole("status")).toHaveTextContent("已完成");
        expect(screen.getByText("PPT 已制作完成，可直接下载，或打开预览继续修改。")).toBeInTheDocument();
        expect(screen.getByRole("link",{name:"下载可编辑 PPTX"})).toHaveAttribute("href","https://files.test/deck.pptx");
        await act(async()=>vi.advanceTimersByTimeAsync(15000));
        expect(agentPresentationService.get).toHaveBeenCalledTimes(3);
        expect(agentPresentationService.action).not.toHaveBeenCalled();
        view.unmount();
    });

    it("restores the current result for an old queued message and refreshes signed links on return", async () => {
        const view=card();
        await screen.findByRole("link",{name:"下载可编辑 PPTX"});
        agentPresentationService.get.mockResolvedValue({...base,version:2,files:{...base.files,pptx:{url:"https://files.test/refreshed.pptx"}}});
        fireEvent.focus(window);
        await waitFor(()=>expect(screen.getByRole("link")).toHaveAttribute("href","https://files.test/refreshed.pptx"));
        expect(screen.getByRole("status")).toHaveTextContent("第 2 版");
        view.unmount();
    });

    it("synchronizes a new editor revision back to a previously completed chat card", async () => {
        localRender(<MemoryRouter initialEntries={[`/app/9?presentation=${id}`]}><PresentationResultCard result={{result:base}}/><AgentPresentationDialog/></MemoryRouter>);
        const dialog=within(screen.getByRole("complementary", {name:"演示文稿"}));
        await dialog.findByRole("button",{name:"修改此页"});
        fireEvent.click(dialog.getByRole("button",{name:"修改此页"}));
        const queued={...base,version:2,currentVersion:2,status:"queued",files:undefined};
        agentPresentationService.action.mockResolvedValue(queued);
        agentPresentationService.get.mockResolvedValue(queued);
        fireEvent.click(dialog.getByRole("button",{name:"保存并生成新版本"}));
        await waitFor(()=>expect(screen.getAllByRole("status")).toHaveLength(2));
        await waitFor(()=>expect(screen.getAllByRole("status").every(node=>node.textContent.includes("等待生成")&&node.textContent.includes("第 2 版"))).toBe(true));
        expect(screen.queryByRole("link",{name:"下载可编辑 PPTX"})).not.toBeInTheDocument();
        expect(agentPresentationService.action).toHaveBeenCalledTimes(1);
    });

    it("shows sync errors instead of claiming delivery and recovers a transient failure", async () => {
        vi.useFakeTimers();
        agentPresentationService.get.mockRejectedValueOnce(new Error("offline"));
        const view=card();
        await act(async()=>{});
        expect(screen.getByRole("alert")).toHaveTextContent("暂时无法同步最新进度");
        expect(screen.queryByRole("link")).not.toBeInTheDocument();
        await act(async()=>vi.advanceTimersByTimeAsync(3000));
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(screen.getByRole("status")).toHaveTextContent("已完成");
        view.unmount();
    });

    it("aborts chat polling and clears its timer when the conversation unmounts", async () => {
        vi.useFakeTimers();
        agentPresentationService.get.mockResolvedValue({...base,status:"queued",files:undefined});
        const view=card();
        await act(async()=>{});
        const signal=agentPresentationService.get.mock.calls[0][1].signal;
        view.unmount();
        expect(signal.aborted).toBe(true);
        await act(async()=>vi.advanceTimersByTimeAsync(12000));
        expect(agentPresentationService.get).toHaveBeenCalledTimes(1);
    });
});

it("edits canvas text without discarding its image, SVG, geometry or color", async () => {
    const elements = [
        {type:"image",assetId:7,x:720,y:0,width:560,height:720,fit:"cover"},
        {type:"text",text:"Original statement",x:64,y:120,width:600,height:180,fontSize:56,color:"#102034"},
        {type:"svg",svg:'<svg viewBox="0 0 10 10"><path d="M0 0L10 10"/></svg>',x:64,y:400,width:100,height:100},
    ];
    const canvas={...base,deck:{...base.deck,slides:[{...base.deck.slides[0],layout:"canvas",elements}]}};
    agentPresentationService.get.mockResolvedValue(canvas);
    agentPresentationService.action.mockResolvedValue({...canvas,version:2,currentVersion:2,status:"queued",files:undefined});
    open();
    fireEvent.click(await screen.findByRole("button",{name:"修改此页"}));
    fireEvent.focus(await screen.findByRole("button",{name:"元素 2"}));
    fireEvent.change(screen.getByRole("textbox",{name:"页面文字 2"}),{target:{value:"A more useful statement"}});
    fireEvent.click(screen.getByRole("button",{name:"保存并生成新版本"}));
    await waitFor(()=>expect(agentPresentationService.action).toHaveBeenCalled());
    const edited=agentPresentationService.action.mock.calls[0][2].slide.elements;
    expect(edited).toEqual([elements[0],{...elements[1],text:"A more useful statement"},elements[2]]);
});

it("renders canvas slides and thumbnails directly from JSON without requiring PNG previews", async () => {
    const data = structuredClone(base);
    data.status = "rendering";
    data.files = undefined;
    data.deck.slides = [{
        ...data.deck.slides[0],
        layout: "canvas",
        elements: [
            { type: "shape", shape: "rect", x: 0, y: 0, width: 1280, height: 120, fill: "#172E44" },
            { type: "text", text: "JSON live title", x: 60, y: 40, width: 800, height: 60, fontSize: 44, color: "#FFFFFF" },
        ],
    }];
    agentPresentationService.get.mockResolvedValue(data);
    open();
    const matches = await screen.findAllByText("JSON live title");
    expect(matches.length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
});

it("shows the concrete error reason beneath the alert when presentation creation fails validation", () => {
    localRender(
        <MemoryRouter>
            <PresentationResultCard
                result={{
                    ok: false,
                    code: "PRESENTATION_TOOL_FAILED",
                    error: "PPT 第 1 页：元素 1 超出画布，请确保 x + width ≤ 1280 且 y + height ≤ 720",
                }}
            />
        </MemoryRouter>,
    );
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("操作未能完成。请查看下面的失败原因，修改后再试。");
    expect(alert).toHaveTextContent("PPT 第 1 页：元素 1 超出画布");
});

describe("slide wheel and keyboard paging", () => {
    const threeSlides = () => ({
        ...structuredClone(base),
        deck: {
            title: "Three page deck",
            slides: [
                { title: "Page one", bullets: ["One"], notes: "", layout: "bullets", sources: [] },
                { title: "Page two", bullets: ["Two"], notes: "", layout: "bullets", sources: [] },
                { title: "Page three", bullets: ["Three"], notes: "", layout: "bullets", sources: [] },
            ],
        },
        files: {
            pptx: { url: "https://files.test/deck.pptx" },
            previews: [
                { url: "https://files.test/1.png" },
                { url: "https://files.test/2.png" },
                { url: "https://files.test/3.png" },
            ],
        },
    });

    it("switches one slide per wheel gesture, respects zoom and thumbnails, supports horizontal scroll and vertical keys", async () => {
        const scrollSpy = vi.fn();
        const originalScrollIntoView = Element.prototype.scrollIntoView;
        Element.prototype.scrollIntoView = scrollSpy;
        const nowSpy = vi.spyOn(Date, "now");
        let now = 10_000;
        nowSpy.mockImplementation(() => now);
        agentPresentationService.get.mockResolvedValue(threeSlides());
        try {
            open();
            const stageImg = await screen.findByRole("img", { name: "第 1 页预览" });
            const stage = stageImg.parentElement.parentElement;
            const nav = screen.getByRole("navigation", { name: zh.presentation.pages });

            // Pinch-zoom (ctrlKey) and scrolling inside the thumbnail rail must not turn slides.
            fireEvent.wheel(stage, { deltaY: 120, ctrlKey: true });
            fireEvent.wheel(nav, { deltaY: 120 });
            expect(screen.getByText("1 / 3")).toBeInTheDocument();

            // A fast momentum burst within the lock window advances only once.
            fireEvent.wheel(stage, { deltaY: 120 });
            expect(screen.getByText("2 / 3")).toBeInTheDocument();
            now += 100;
            fireEvent.wheel(stage, { deltaY: 120 });
            expect(screen.getByText("2 / 3")).toBeInTheDocument();

            // After the lock window, horizontal wheel advances and scrolls the active thumbnail into view.
            scrollSpy.mockClear();
            now += 400;
            fireEvent.wheel(stage, { deltaX: 80, deltaY: 10 });
            expect(screen.getByText("3 / 3")).toBeInTheDocument();
            expect(scrollSpy).toHaveBeenCalledTimes(1);

            // Scrolling back up moves to the previous slide.
            now += 400;
            fireEvent.wheel(stage, { deltaY: -80 });
            expect(screen.getByText("2 / 3")).toBeInTheDocument();

            // ArrowUp / ArrowDown / PageUp / PageDown also navigate slides.
            const panel = screen.getByRole("complementary", { name: "演示文稿" });
            fireEvent.keyDown(panel, { key: "ArrowDown" });
            expect(screen.getByText("3 / 3")).toBeInTheDocument();
            fireEvent.keyDown(panel, { key: "PageUp" });
            expect(screen.getByText("2 / 3")).toBeInTheDocument();
            fireEvent.keyDown(panel, { key: "PageDown" });
            expect(screen.getByText("3 / 3")).toBeInTheDocument();
            fireEvent.keyDown(panel, { key: "ArrowUp" });
            expect(screen.getByText("2 / 3")).toBeInTheDocument();

            // Editing mode unmounts the stage wheel handler and leaves inputs scrollable.
            fireEvent.click(screen.getByRole("button", { name: "修改此页" }));
            const title = screen.getByRole("textbox", { name: "页面标题" });
            now += 400;
            fireEvent.wheel(title, { deltaY: 120 });
            expect(screen.getByText("2 / 3")).toBeInTheDocument();
        } finally {
            nowSpy.mockRestore();
            Element.prototype.scrollIntoView = originalScrollIntoView;
        }
    });
});
