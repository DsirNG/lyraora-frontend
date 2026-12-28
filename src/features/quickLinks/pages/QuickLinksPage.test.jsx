import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import QuickLinksPage from "./QuickLinksPage";

const mockListPublic = vi.fn();
const mockToast = { error: vi.fn(), success: vi.fn() };

vi.mock("react-i18next", () => ({
    useTranslation: () => ({ t: (key) => key }),
}));

vi.mock("@api", () => ({
    isRequestCancelled: () => false,
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
}));

vi.mock("@shared/hooks/useToast", () => ({
    useToast: () => mockToast,
}));

vi.mock("../services/quickLinksService", () => ({
    quickLinksService: {
        listPublic: (...args) => mockListPublic(...args),
    },
}));

describe("QuickLinksPage", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockListPublic.mockResolvedValue({
            records: [
                {
                    id: "seed-keenable",
                    title: "Keenable",
                    url: "https://keenable.ai/",
                    description: "AI search",
                    category: "AI 工具",
                    iconUrl: null,
                    sortOrder: 10,
                },
                {
                    id: "seed-tavily",
                    title: "Tavily",
                    url: "https://www.tavily.com/",
                    description: "Search API for agents",
                    category: "AI 工具",
                    iconUrl: null,
                    sortOrder: 20,
                },
                {
                    id: "cf",
                    title: "Cloudflare",
                    url: "https://www.cloudflare.com/",
                    description: "Web security",
                    category: "云服务",
                    iconUrl: null,
                    sortOrder: 30,
                },
                {
                    id: "bad",
                    title: "Unsafe",
                    url: "javascript:alert(1)",
                    description: "Should not render",
                    category: "其他",
                    iconUrl: null,
                    sortOrder: 40,
                },
            ],
        });
    });

    it("renders safe public links grouped by category and filters by search and category", async () => {
        render(<QuickLinksPage />);

        await waitFor(() => {
            expect(screen.getByText("Keenable")).toBeInTheDocument();
        });
        expect(screen.getByText("Tavily")).toBeInTheDocument();
        expect(screen.getByText("Cloudflare")).toBeInTheDocument();
        expect(screen.queryByText("Unsafe")).not.toBeInTheDocument();

        const keenableLink = screen.getByText("Keenable").closest("a");
        expect(keenableLink).toHaveAttribute("href", "https://keenable.ai/");
        expect(keenableLink).toHaveAttribute("target", "_blank");
        expect(keenableLink).toHaveAttribute("rel", "noopener noreferrer");

        fireEvent.click(screen.getByRole("button", { name: /云服务/ }));
        expect(screen.getByText("Cloudflare")).toBeInTheDocument();
        expect(screen.queryByText("Keenable")).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: /quickLinks\.allCategories/ }));
        fireEvent.change(screen.getByRole("searchbox"), { target: { value: "tavily" } });
        expect(screen.getByText("Tavily")).toBeInTheDocument();
        expect(screen.queryByText("Keenable")).not.toBeInTheDocument();
    });
});
