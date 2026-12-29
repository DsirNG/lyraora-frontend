import React from "react";
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import AgentResultCard from "./AgentResultCard";
import QuizCardStack from "./QuizCardStack";
import { createInstance } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import zh from "@/locales/zh";
import en from "@/locales/en";
import * as knowledge from "@features/knowledge";
import * as blogCapabilities from "@features/blog";

describe("business result card actions", () => {
    it.each(["zh", "en"])("reports actual media search totals, including no matches and failure (%s)", async (lng) => {
        const locale = createInstance();
        await locale.use(initReactI18next).init({ lng, resources: { zh: {translation: zh}, en: {translation: en} } });
        const card = (result) => (
            <I18nextProvider i18n={locale}><MemoryRouter>
                <AgentResultCard tool="query_media_assets" result={{tool:"query_media_assets", result}} />
            </MemoryRouter></I18nextProvider>
        );
        const { rerender, container } = render(card({ok:true, total:0, assets:[]}));
        const empty = locale.t("blog.agentChat.noMediaMatches");
        expect(screen.getByText(empty)).toBeInTheDocument();
        rerender(card({ok:true, total:3}));
        expect(screen.getByText(locale.t("blog.agentChat.mediaMatches", {count:3}))).toBeInTheDocument();
        expect(container.textContent).not.toContain("query_media_assets");
        rerender(card({ok:false, total:0, error:"Unavailable"}));
        expect(screen.queryByText(empty)).not.toBeInTheDocument();
        expect(screen.getByText(locale.t("blog.agentChat.mediaLibrary"))).toBeInTheDocument();
        expect(container.textContent).not.toContain("query_media_assets");
    });
    it.each(["write_project_document", "review_project_document"])("shows %s as a collapsed trace with the revision and state", (tool) => {
        const { container } = render(<MemoryRouter><AgentResultCard tool={tool} result={{path:"故事/伏笔",version:1,state:"proposal"}} /></MemoryRouter>);
        const toggle = screen.getByRole("button", {expanded:false});
        expect(toggle).toHaveTextContent("故事/伏笔 · v1");
        expect(toggle).toHaveTextContent(/提案|Proposal/);
        expect(container.querySelector(".rounded-card")).toBeNull();
        fireEvent.click(toggle);
        expect(toggle).toHaveAttribute("aria-expanded", "true");
    });
    it.each(["query_knowledge", "create_knowledge"])("keeps knowledge actions inside the %s trace", async (tool) => {
        const load = vi.spyOn(knowledge, "getKnowledgeMaterial").mockResolvedValue({ title: "Material", content: "Full text 42" });
        const row = {id:42,title:"Example",content:"Excerpt"};
        const onPrompt = vi.fn().mockResolvedValue(true);
        const {container} = render(<MemoryRouter><AgentResultCard tool={tool} result={tool === "query_knowledge" ? {items:[row]} : row} onPrompt={onPrompt} /></MemoryRouter>);
        expect(container.querySelector(".rounded-card")).toBeNull();
        expect(screen.queryByText("Excerpt")).toBeNull();
        fireEvent.click(screen.getByRole("button", {expanded:false}));
        fireEvent.click(screen.getByRole("button", {name:/Start quiz|开始测验/}));
        await waitFor(() => expect(onPrompt).toHaveBeenCalledWith(expect.stringContaining("42")));
        fireEvent.click(screen.getByRole("button", {name:/View knowledge|查看知识/}));
        expect(await screen.findByText("Full text 42")).toBeInTheDocument();
        expect(load).toHaveBeenCalledWith("42");
        load.mockRestore();
    });
    it("shows image failures in a compact row with expandable details", () => {
        render(<MemoryRouter><AgentResultCard tool="image_edit" result={{ ok: false, error: "Image read failed" }} /></MemoryRouter>);
        expect(screen.queryByText(/Image read failed/)).toBeNull();
        fireEvent.click(screen.getByRole("button", { expanded: false }));
        expect(screen.getByRole("alert")).toHaveTextContent("Image read failed");
    });

    it("opens the exact historical article task rather than substituting the newest result", async () => {
        const load = vi
            .spyOn(blogCapabilities, "getBlogAgentTask")
            .mockResolvedValue({
                task: {
                    title: "Historical task 13",
                    content: "Content from task 13",
                },
            });
        render(
            <MemoryRouter>
                <AgentResultCard
                    tool="blog_generate"
                    result={{ ok: true, taskId: 13, title: "Earlier article" }}
                />
            </MemoryRouter>,
        );
        fireEvent.click(
            screen.getByRole("button", {
                name: /View generated article|查看生成文章/,
            }),
        );
        await waitFor(() =>
            expect(
                screen.getByText("Content from task 13"),
            ).toBeInTheDocument(),
        );
        expect(load).toHaveBeenCalledWith("13");
        load.mockRestore();
    });
    it("switches both card labels and action prompts without losing an in-progress answer", async () => {
        const locale = createInstance();
        await locale.use(initReactI18next).init({
            lng: "zh",
            resources: { zh: { translation: zh }, en: { translation: en } },
            interpolation: { escapeValue: false },
        });
        const onPrompt = vi.fn().mockResolvedValue(true);
        const onSubmit = vi.fn().mockResolvedValue(true);
        render(
            <I18nextProvider i18n={locale}>
                <MemoryRouter>
                    <AgentResultCard
                        tool="query_plans"
                        result={{ plans: [{ id: 9, status: "ACTIVE" }] }}
                        onPrompt={onPrompt}
                    />
                    <QuizCardStack
                        payload={{
                            id: "quiz-9",
                            questions: [
                                { id: "a", prompt: "Question", type: "text" },
                            ],
                        }}
                        onSubmit={onSubmit}
                    />
                </MemoryRouter>
            </I18nextProvider>,
        );
        fireEvent.change(screen.getByRole("textbox"), {
            target: { value: "Keep this answer" },
        });
        expect(
            screen.getByRole("button", { name: "暂停", exact: true }),
        ).toBeInTheDocument();
        await act(async () => {
            await locale.changeLanguage("en");
        });
        expect(screen.getByRole("textbox")).toHaveValue("Keep this answer");
        fireEvent.click(
            screen.getByRole("button", { name: "Pause", exact: true }),
        );
        await waitFor(() =>
            expect(onPrompt).toHaveBeenCalledWith(
                "Pause my scheduled article plan with ID 9.",
            ),
        );
        expect(screen.queryByText(/agentCards\./)).not.toBeInTheDocument();
    });
    it("requests approval for series activation and blocks duplicate clicks", async () => {
        let resolve;
        const onPrompt = vi.fn(
            () =>
                new Promise((done) => {
                    resolve = done;
                }),
        );
        render(
            <MemoryRouter>
                <AgentResultCard
                    tool="create_plan_series"
                    result={{
                        series: {
                            id: 7,
                            title: "Series",
                            status: "DRAFT",
                            topics: ["First", "Second"],
                        },
                    }}
                    onPrompt={onPrompt}
                />
            </MemoryRouter>,
        );
        const button = screen.getByRole("button", {
            name: /Activate series|确认启用系列/,
        });
        fireEvent.click(button);
        fireEvent.click(button);
        expect(onPrompt).toHaveBeenCalledTimes(1);
        expect(onPrompt.mock.calls[0][0]).toMatch(/7/);
        expect(screen.getByText("Second")).toBeInTheDocument();
        await act(async () => resolve(false));
        expect(screen.getByRole("alert")).toBeInTheDocument();
        await waitFor(() => expect(button).not.toBeDisabled());
    });
    it("does not submit a quiz during approval or resubmit an answered historical quiz", () => {
        const onSubmit = vi.fn();
        const quiz = {
            id: "q1",
            questions: [{ id: "a", prompt: "Question", type: "text" }],
        };
        const { rerender } = render(
            <QuizCardStack payload={quiz} disabled onSubmit={onSubmit} />,
        );
        fireEvent.click(
            screen.getByRole("button", {
                name: /Submit all answers|提交全部答案/,
            }),
        );
        expect(onSubmit).not.toHaveBeenCalled();
        rerender(<QuizCardStack payload={quiz} answered onSubmit={onSubmit} />);
        expect(screen.getByRole("textbox")).toBeDisabled();
        expect(onSubmit).not.toHaveBeenCalled();
    });

    it("never renders a standalone business result card for intermediate run_python retries", () => {
        const { container } = render(
            <MemoryRouter>
                <AgentResultCard
                    tool="run_python"
                    result={{ ok: false, exitCode: -9, stderr: "" }}
                />
            </MemoryRouter>,
        );
        expect(container).toBeEmptyDOMElement();
    });

    it("restores submitted answers and completion after refreshing a quiz", async () => {
        const locale = createInstance();
        await locale.use(initReactI18next).init({ lng: "en", resources: { en: { translation: en } } });
        render(<I18nextProvider i18n={locale}><QuizCardStack answered payload={{ id: "restore", questions: [
            { id: "a", prompt: "Explain closures", type: "text" },
            { id: "b", prompt: "Next", type: "text" },
        ] }} submission={{ answers: [{ question_id: "a", answer: "Retained answer" }, { question_id: "b", answer: null }] }} /></I18nextProvider>);
        expect(screen.getByRole("textbox")).toHaveValue("Retained answer");
        expect(screen.getByRole("textbox")).toBeDisabled();
        expect(screen.getByText("1 of 2 answered")).toBeInTheDocument();
    });

    it("expands process tool results directly with redacted details instead of a nested View details button", () => {
        render(
            <MemoryRouter>
                <AgentResultCard
                    tool="github_list_repos"
                    result={{
                        ok: true,
                        accessToken: "ghp_secret123456789012345",
                        snippet: "您的验证码：482910，5分钟内有效",
                        repos: [{ name: "dinqor-ai" }],
                    }}
                />
            </MemoryRouter>,
        );
        fireEvent.click(screen.getByRole("button"));
        expect(screen.getByText(/dinqor-ai/)).toBeInTheDocument();
        expect(screen.getByText(/\[REDACTED\]/)).toBeInTheDocument();
        expect(screen.queryByText(/ghp_secret/)).not.toBeInTheDocument();
        expect(screen.queryByText(/482910/)).not.toBeInTheDocument();
        expect(screen.getByText(/验证码：\*\*\*\*\*\*/)).toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: /查看详情|View details/ }),
        ).not.toBeInTheDocument();
    });

    it("does not duplicate the subtask objective title inside the expanded single-subtask body", () => {
        const objective = "直接读图 #2802 position 5、6、7、8，每页一次，逐页返回字幕原文及画面短句。";
        render(
            <MemoryRouter>
                <AgentResultCard
                    tool="delegate_subtask"
                    result={{
                        ok: true,
                        objective,
                        completed: true,
                        steps: 2,
                        findings: "第5页：弟弟六岁那年，爸把这颗乳牙挂在他脖子上。",
                    }}
                />
            </MemoryRouter>,
        );
        fireEvent.click(screen.getByRole("button", { expanded: false }));
        expect(screen.getAllByText(objective)).toHaveLength(1);
        expect(screen.getByText(/第5页：弟弟六岁那年/)).toBeInTheDocument();
    });
});
