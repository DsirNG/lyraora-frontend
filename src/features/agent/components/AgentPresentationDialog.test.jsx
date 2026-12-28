import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AgentPresentationDialog from "./AgentPresentationDialog";
import PresentationResultCard from "./PresentationResultCard";
import { agentPresentationService } from "../services/agentPresentationService";
import { safePresentationUrl } from "./presentation";
import { createInstance } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import zh from "@/locales/zh";

const locale = createInstance();
await locale.use(initReactI18next).init({ lng: "zh", resources: { zh: { translation: zh } }, interpolation: { escapeValue: false } });
const localRender = element => render(<I18nextProvider i18n={locale}>{element}</I18nextProvider>);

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
