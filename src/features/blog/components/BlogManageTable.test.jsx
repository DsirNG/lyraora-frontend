import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import BlogManageTable from "./BlogManageTable";
vi.mock("react-i18next", () => ({
    useTranslation: () => ({ t: (key) => key }),
    initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("../services/blogService", () => ({ BLOG_STATUS: { DRAFT: 0, PUBLISHED: 1 } }));
const post = { id: 17, title: "Article", status: 0 };
it("executes menu callbacks without an event and does not trigger row preview", () => {
    const onSync = vi.fn(); const onEdit = vi.fn(); const onPreview = vi.fn();
    render(<BlogManageTable t={(key) => key} posts={[post]} loading={false} loadError={false} loadPosts={vi.fn()} page={1} pageSize={10} total={1} onPageChange={vi.fn()} onPageSizeChange={vi.fn()} onPreview={onPreview} onEdit={onEdit} onStatusChange={vi.fn()} onSync={onSync} onDelete={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "profile.blogManage.actionsColumn" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "articleSync.title" }));
    expect(onSync).toHaveBeenCalledWith(post);
    expect(onPreview).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "profile.blogManage.actionsColumn" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "profile.blogManage.actions.edit" }));
    expect(onEdit).toHaveBeenCalledWith(post);
    expect(onPreview).not.toHaveBeenCalled();
});

it("renders vertical article cards instead of a wide table on mobile viewports", () => {
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query) => ({
        matches: query === "(max-width: 767px)",
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
    }));
    try {
        const onPreview = vi.fn();
        render(
            <BlogManageTable
                t={(key) => key}
                posts={[post]}
                loading={false}
                loadError={false}
                loadPosts={vi.fn()}
                page={1}
                pageSize={10}
                total={1}
                viewMode="list"
                onPageChange={vi.fn()}
                onPageSizeChange={vi.fn()}
                onPreview={onPreview}
                onEdit={vi.fn()}
                onStatusChange={vi.fn()}
                onSync={vi.fn()}
                onDelete={vi.fn()}
            />,
        );
        expect(screen.queryByRole("table")).not.toBeInTheDocument();
        fireEvent.click(screen.getByText("Article"));
        expect(onPreview).toHaveBeenCalledWith(post);
    } finally {
        window.matchMedia = originalMatchMedia;
    }
});
