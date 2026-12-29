import { act, fireEvent, render, screen } from "@testing-library/react";
import { createInstance } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import zh from "@/locales/zh";
import en from "@/locales/en";
import WebResearchResultCard from "./WebResearchResultCard";
import AgentResultCard from "./AgentResultCard";
import AgentConversationTimeline from "./AgentConversationTimeline";
import { AgentTraceCard } from "./AgentTraceCard";
import { restoreResultMessages } from "./resultCardModel";

async function locale(language = "en") {
    const instance = createInstance();
    await instance.use(initReactI18next).init({ lng: language, resources: { zh: { translation: zh }, en: { translation: en } }, interpolation: { escapeValue: false } });
    return instance;
}
const evidence = { query: "original report", results: [{ sourceId: "src_1", title: "Original report", url: "https://example.com/report", snippet: "Measured 42%", publishedAt: null, retrievedAt: "2026-11-14T01:00:00Z", content: "<script>do not execute</script> original body", truncated: true }] };

describe("web evidence cards", () => {
    it("expands to show only source links, never snippets, timestamps or excerpts", async () => {
        const i18n = await locale();
        render(<I18nextProvider i18n={i18n}><MemoryRouter><AgentResultCard tool="read_webpage" result={{ tool: "read_webpage", result: evidence }} /></MemoryRouter></I18nextProvider>);
        const toggle = screen.getByRole("button", { name: /Read webpage: Original report/ });
        expect(toggle).toHaveAttribute("aria-expanded", "false");
        expect(screen.queryByRole("link")).not.toBeInTheDocument();
        fireEvent.click(toggle);
        expect(toggle).toHaveAttribute("aria-expanded", "true");
        const link = screen.getByRole("link", { name: /Original report/ });
        expect(link).toHaveAttribute("href", "https://example.com/report");
        expect(link).toHaveAttribute("rel", "noopener noreferrer");
        expect(link).toHaveAttribute("title", "Original report · example.com");
        expect(toggle.closest("section").textContent).not.toMatch(/Publication date|Retrieved|Measured|excerpt|original body|script/i);
    });
    it("drops unsafe and duplicate source links and renders empty/error states when expanded", async () => {
        const i18n = await locale();
        const { rerender } = render(<I18nextProvider i18n={i18n}><WebResearchResultCard tool="search_web" result={{ results: [null, { url: "javascript:alert(1)" }, { url: "https://secret:key@example.com" }, ...evidence.results, ...evidence.results] }} /></I18nextProvider>);
        fireEvent.click(screen.getByRole("button"));
        expect(screen.getAllByRole("link")).toHaveLength(1);
        rerender(<I18nextProvider i18n={i18n}><WebResearchResultCard tool="search_web" result={{ ok: false, errorCode: "WEB_TIMEOUT", error: "private provider detail" }} /></I18nextProvider>);
        expect(screen.getByRole("alert")).toHaveTextContent("timed out");
        expect(screen.queryByText("private provider detail")).not.toBeInTheDocument();
        rerender(<I18nextProvider i18n={i18n}><WebResearchResultCard tool="search_web" result={{ results: [] }} /></I18nextProvider>);
        expect(screen.getByText(/No usable public sources/)).toBeInTheDocument();
    });
    it("restores one source row per invocation without duplicating reconnect results", async () => {
        const i18n = await locale();
        const event = { id: 9, runVersion: 1, eventType: "tool_result", dataContent: JSON.stringify({ tool: "search_web", invocationId: "web-1", result: evidence }) };
        const once = restoreResultMessages([], [event], 7);
        const twice = restoreResultMessages(once, [event], 7);
        expect(twice).toHaveLength(1);
        render(<I18nextProvider i18n={i18n}><WebResearchResultCard tool="search_web" result={JSON.parse(twice[0].content)} /></I18nextProvider>);
        fireEvent.click(screen.getByRole("button"));
        expect(screen.getAllByRole("link")).toHaveLength(1);
    });
    it.each(["timeline", "steps"])("groups consecutive %s searches with independent source toggles", async field => {
        const i18n = await locale("zh");
        const traces = [1, 2, 3].map(id => ({
            id, type: "trace", kind: "trace", tool: "search_web", status: "done",
            args: { query: "query " + id }, result: { results: evidence.results },
        }));
        const props = { timeline: [], steps: [], messages: [], approvals: [], [field]: traces, t: i18n.t };
        const { container } = render(<I18nextProvider i18n={i18n}><AgentConversationTimeline {...props} /></I18nextProvider>);
        const toggle = screen.getByRole("button", { name: "已搜索网页 3 次" });
        expect(screen.getAllByRole("link")).toHaveLength(1);
        fireEvent.click(screen.getByRole("button", { name: "已搜索网页：query 2" }));
        expect(screen.getAllByRole("link")).toHaveLength(2);
        fireEvent.click(toggle);
        expect(screen.queryByRole("link")).toBeNull();
        fireEvent.click(toggle);
        expect(screen.getAllByRole("link")).toHaveLength(2);
        expect(container.textContent).not.toMatch(/Measured|original body/);
    });
    it("keeps reads and searches distinct, and does not group across messages", async () => {
        const i18n = await locale("zh");
        const search = { id: 1, kind: "trace", tool: "search_web", status: "done", result: evidence };
        const read = { id: 2, kind: "trace", tool: "read_webpage", status: "done", result: { result: { data: evidence } } };
        const timeline = [search, read, { id: 3, role: "user", content: "next" }, { ...search, id: 4 }];
        render(<I18nextProvider i18n={i18n}><AgentConversationTimeline
            timeline={timeline} messages={[]} steps={[]} approvals={[]} t={i18n.t}
            messageComponent={({ content }) => <span>{content}</span>}
        /></I18nextProvider>);
        const group = screen.getByRole("button", { name: "已搜索网页 1 次 · 已读取网页 1 次" });
        fireEvent.click(group);
        expect(screen.getByRole("button", { name: "已搜索网页：original report" })).toBeVisible();
        expect(screen.getByRole("link")).toHaveTextContent("Original report");
    });
    it("shows search/read progress and switches language without collapsing the links", async () => {
        const i18n = await locale("zh");
        const { rerender } = render(<I18nextProvider i18n={i18n}><AgentTraceCard trace={{ tool: "search_web", status: "running", args: { query: "最新报告" } }} /><WebResearchResultCard tool="search_web" result={evidence} /></I18nextProvider>);
        expect(screen.getByText("正在搜索：最新报告")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: /已搜索网页：original report/ }));
        expect(screen.getByRole("link")).toHaveTextContent("Original report");
        await act(() => i18n.changeLanguage("en"));
        expect(screen.getByText("Searching: 最新报告")).toBeInTheDocument();
        expect(screen.getByRole("link")).toHaveTextContent("Original report");
        rerender(<I18nextProvider i18n={i18n}><AgentTraceCard trace={{ tool: "read_webpage", status: "running", args: { url: "https://example.com/report" } }} /></I18nextProvider>);
        expect(screen.getByText("Reading: https://example.com/report")).toBeInTheDocument();
    });
});

it.each(["zh", "en"])("shows persisted and live file counts without exposing scripts (%s)", async lang => {
    const i18n = await locale(lang);
    const receipt = {ok:false,partial:true,resolvedCount:2,expectedCount:3,missingCount:1,stdout:"private-output"};
    const trace = {tool:"run_python",status:"error",args:{purpose:"inspect",code:"private-script"}};
    for(const result of [receipt,{result:receipt}]) {
        const view=render(<I18nextProvider i18n={i18n}><AgentTraceCard trace={{...trace,result}} /></I18nextProvider>);
        fireEvent.click(screen.getByRole("button", {name:/2\/3/}));
        expect(screen.getByText(/missingCount/)).toBeInTheDocument();
        expect(view.container.textContent).not.toMatch(/private-/);
        view.unmount();
    }
});
