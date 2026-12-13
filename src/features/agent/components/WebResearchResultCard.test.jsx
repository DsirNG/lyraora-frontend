import { act, fireEvent, render, screen } from "@testing-library/react";
import { createInstance } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import zh from "@/locales/zh";
import en from "@/locales/en";
import WebResearchResultCard from "./WebResearchResultCard";
import AgentResultCard from "./AgentResultCard";
import { AgentTraceCard } from "./AgentTraceCard";
import { restoreResultMessages } from "./resultCardModel";

async function locale(language = "en") {
    const instance = createInstance();
    await instance.use(initReactI18next).init({ lng: language, resources: { zh: { translation: zh }, en: { translation: en } }, interpolation: { escapeValue: false } });
    return instance;
}
const evidence = { query: "original report", results: [{ sourceId: "src_1", title: "Original report", url: "https://example.com/report", snippet: "Measured 42%", publishedAt: null, retrievedAt: "2026-11-14T01:00:00Z", content: "<script>do not execute</script> original body", truncated: true }] };

describe("web evidence cards", () => {
    it("renders a collapsed inline row by default and expands to show safe links, timestamps and plain-text excerpt", async () => {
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
        expect(screen.getByText("Publication date unknown")).toBeInTheDocument();
        expect(screen.getByText(/Retrieved:/)).toBeInTheDocument();
        const summary = screen.getByText("View page excerpt");
        fireEvent.click(summary);
        expect(summary.closest("section").querySelector("script")).toBeNull();
        expect(screen.getByText(/<script>do not execute<\/script>/)).toBeInTheDocument();
        expect(screen.getByText(/This excerpt is shortened/)).toBeInTheDocument();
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
    it("shows search/read progress and switches language without discarding the excerpt", async () => {
        const i18n = await locale("zh");
        const { rerender } = render(<I18nextProvider i18n={i18n}><AgentTraceCard trace={{ tool: "search_web", status: "running", args: { query: "最新报告" } }} /><WebResearchResultCard tool="search_web" result={evidence} /></I18nextProvider>);
        expect(screen.getByText("正在搜索：最新报告")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: /已搜索网页：original report/ }));
        fireEvent.click(screen.getByText("查看正文摘录"));
        await act(() => i18n.changeLanguage("en"));
        expect(screen.getByText("Searching: 最新报告")).toBeInTheDocument();
        expect(screen.getByText("View page excerpt").closest("details")).toHaveAttribute("open");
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
