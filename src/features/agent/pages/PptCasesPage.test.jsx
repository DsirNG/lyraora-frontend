import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import i18n from "i18next";
import "@locales";
import PptCasesPage from "./PptCasesPage";
import { PPT_CASES, PPT_CASE_CATEGORIES } from "./pptCasesData";

const toast = vi.hoisted(() => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
}));
vi.mock("@shared/hooks/useToast", () => ({ useToast: () => toast }));

function Probe() {
    const location = useLocation();
    return <div data-testid="loc">{location.pathname + location.search}</div>;
}

const renderPage = () =>
    render(
        <MemoryRouter initialEntries={["/app?view=ppt-cases"]}>
            <Routes>
                <Route
                    path="/app"
                    element={
                        <>
                            <PptCasesPage />
                            <Probe />
                        </>
                    }
                />
            </Routes>
        </MemoryRouter>,
    );

describe("PptCasesPage", () => {
    it("every case has a category, copy and prompt in both languages", () => {
        for (const lng of ["zh", "en"]) {
            const t = i18n.getFixedT(lng);
            for (const item of PPT_CASES) {
                expect(PPT_CASE_CATEGORIES).toContain(item.category);
                for (const field of ["title", "style", "desc", "prompt"]) {
                    const key = `agent.pptCases.items.${item.id}.${field}`;
                    expect(t(key), `${lng}:${key}`).not.toBe(key);
                }
            }
        }
    });

    it("filters by category and copies the prompt", async () => {
        await i18n.changeLanguage("zh");
        Object.assign(navigator, {
            clipboard: { writeText: vi.fn().mockResolvedValue() },
        });
        renderPage();
        expect(screen.getAllByRole("article")).toHaveLength(PPT_CASES.length);
        fireEvent.click(
            screen.getByRole("tab", {
                name: i18n.t("agent.pptCases.categories.report"),
            }),
        );
        const reports = PPT_CASES.filter((c) => c.category === "report");
        expect(screen.getAllByRole("article")).toHaveLength(reports.length);
        fireEvent.click(screen.getAllByText(i18n.t("agent.pptCases.copy"))[0]);
        await waitFor(() => expect(toast.success).toHaveBeenCalled());
        expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
            i18n.t(`agent.pptCases.items.${reports[0].id}.prompt`),
        );
    });

    it("sends the prompt to the chat composer as a draft", async () => {
        await i18n.changeLanguage("zh");
        renderPage();
        fireEvent.click(screen.getAllByText(i18n.t("agent.pptCases.use"))[0]);
        const loc = screen.getByTestId("loc").textContent;
        expect(loc.startsWith("/app?draft=")).toBe(true);
    });
});
