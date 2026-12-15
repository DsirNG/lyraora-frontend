import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import ProjectKnowledgePanel from "./ProjectKnowledgePanel";
import {
    buildProjectDocumentTree,
    computeKnowledgeStats,
} from "./projectKnowledgeTree";

const {
    getProjectKnowledge,
    getProjectDocument,
    saveProjectDocument,
    reviewProjectDocument,
    readAttachment,
    toastSuccess,
    toastError,
} = vi.hoisted(() => ({
    getProjectKnowledge: vi.fn(),
    getProjectDocument: vi.fn(),
    saveProjectDocument: vi.fn(),
    reviewProjectDocument: vi.fn(),
    readAttachment: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
}));

vi.mock("../services/agentConversationService", () => ({
    agentConversationService: {
        getProjectKnowledge,
        getProjectDocument,
        saveProjectDocument,
        reviewProjectDocument,
        readAttachment,
    },
}));

vi.mock("@shared/hooks/useToast", () => ({
    useToast: () => ({
        success: toastSuccess,
        error: toastError,
        info: vi.fn(),
    }),
}));

vi.mock("react-i18next", async (importOriginal) => {
    const actual = await importOriginal();
    return {
        ...actual,
        useTranslation: () => ({
            t: (key, params) =>
                params ? `${key}:${JSON.stringify(params)}` : key,
        }),
    };
});

describe("projectKnowledgeTree", () => {
    it("groups slash paths into sorted nested folders and computes state counts", () => {
        const docs = [
            { path: "吊脚饭/04-人物资产图与引用规范", version: 1, state: "locked", excerpt: "P01" },
            { path: "吊脚饭/01-剧情与伏笔核对", version: 2, state: "confirmed", excerpt: "伏笔" },
            { path: "吊脚饭/分集/E03-分镜提案", version: 1, state: "proposal", excerpt: "20张" },
        ];
        expect(computeKnowledgeStats(docs)).toEqual({
            total: 3,
            proposal: 1,
            confirmed: 1,
            locked: 1,
        });
        const tree = buildProjectDocumentTree(docs);
        expect(tree).toHaveLength(1);
        expect(tree[0].kind).toBe("folder");
        expect(tree[0].name).toBe("吊脚饭");
        expect(tree[0].docCount).toBe(3);
        expect(tree[0].children.map((n) => n.name)).toEqual([
            "分集",
            "01-剧情与伏笔核对",
            "04-人物资产图与引用规范",
        ]);
    });
});

describe("ProjectKnowledgePanel", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        getProjectKnowledge.mockResolvedValue({
            project: { id: 10, name: "吊脚楼" },
            documents: [
                {
                    path: "吊脚饭/04-人物资产图与引用规范",
                    version: 1,
                    state: "proposal",
                    excerpt: "P01-A 现年舅舅",
                    updatedAt: "2026-12-15T06:00:00Z",
                },
            ],
            files: [
                {
                    conversationId: 321,
                    conversationTitle: "重试排版",
                    messageId: 2718,
                    attachmentId: 191,
                    name: "吊脚饭_完整母稿_V1.docx",
                    contentType:
                        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                    sizeBytes: 40960,
                },
            ],
            galleries: [
                {
                    conversationId: 321,
                    conversationTitle: "重试排版",
                    messageId: 2802,
                    galleryId: "gal-1",
                    title: "第一集《攥着的牙》",
                    itemCount: 26,
                },
            ],
        });
        getProjectDocument.mockResolvedValue({
            project: { id: 10, name: "吊脚楼" },
            document: {
                path: "吊脚饭/04-人物资产图与引用规范",
                version: 1,
                state: "proposal",
                content: "人物一致性：严格引用对应人物资产图。",
                createdAt: "2026-12-15T06:00:00Z",
                sourceConversation: 321,
                sourceTurn: 2,
            },
            versions: [
                {
                    version: 1,
                    state: "proposal",
                    createdAt: "2026-12-15T06:00:00Z",
                },
            ],
            referencedAssets: [
                {
                    assetId: 491,
                    label: "P01-A · 现年舅舅",
                    title: "现年舅舅",
                    url: "https://api.example/public/491.png",
                    contentType: "image/png",
                    width: 1086,
                    height: 1448,
                },
            ],
        });
        reviewProjectDocument.mockResolvedValue({
            revision: {
                path: "吊脚饭/04-人物资产图与引用规范",
                version: 2,
                state: "confirmed",
            },
        });
        saveProjectDocument.mockResolvedValue({
            revision: {
                path: "吊脚饭/05-场景资产规范",
                version: 1,
                state: "proposal",
            },
        });
    });

    it("renders folder tree, project files, referenced assets, and supports one-click confirm and new document creation", async () => {
        const onPreviewFile = vi.fn();
        render(
            <ProjectKnowledgePanel
                projectId={10}
                projectName="吊脚楼"
                conversationId={321}
                onPreviewFile={onPreviewFile}
            />,
        );

        await waitFor(() => {
            expect(screen.getByText("04-人物资产图与引用规范")).toBeTruthy();
        });
        expect(screen.getByText("吊脚饭")).toBeTruthy();
        expect(screen.getByText("吊脚饭_完整母稿_V1.docx")).toBeTruthy();
        expect(screen.getByText("第一集《攥着的牙》")).toBeTruthy();

        await waitFor(() => {
            expect(screen.getByText("P01-A · 现年舅舅")).toBeTruthy();
        });

        fireEvent.click(screen.getByText("吊脚饭_完整母稿_V1.docx"));
        expect(onPreviewFile).toHaveBeenCalledWith({
            id: 191,
            name: "吊脚饭_完整母稿_V1.docx",
            contentType:
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        });

        fireEvent.click(
            screen.getByText("workspace.projects.kb.confirmAction"),
        );
        await waitFor(() => {
            expect(reviewProjectDocument).toHaveBeenCalledWith(
                10,
                expect.objectContaining({
                    path: "吊脚饭/04-人物资产图与引用规范",
                    expectedVersion: 1,
                    state: "confirmed",
                }),
            );
        });

        fireEvent.click(screen.getByText("workspace.projects.kb.newDoc"));
        fireEvent.change(
            screen.getByPlaceholderText(
                "workspace.projects.kb.pathPlaceholder",
            ),
            { target: { value: "吊脚饭/05-场景资产规范" } },
        );
        fireEvent.change(
            screen.getByPlaceholderText(
                "workspace.projects.kb.contentPlaceholder",
            ),
            { target: { value: "## 西屋方位" } },
        );
        fireEvent.click(
            screen.getByText("workspace.projects.kb.createProposal"),
        );

        await waitFor(() => {
            expect(saveProjectDocument).toHaveBeenCalledWith(
                10,
                expect.objectContaining({
                    path: "吊脚饭/05-场景资产规范",
                    expectedVersion: 0,
                    content: "## 西屋方位",
                }),
            );
        });
    });
});
