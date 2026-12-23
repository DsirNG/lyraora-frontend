import { describe, expect, it } from "vitest";
import {
    CARD_TOOLS,
    resultCardModel,
    restoreResultMessages,
    safeExternalUrl,
    isReplayedCard,
} from "./resultCardModel";

describe("cross-client result contract", () => {
    it("hides replayed cards without hiding a newly completed result behind an old tool call", () => {
        const messages = [
            {
                id: 1,
                kind: "tool_call",
                invocationId: "pending",
                content: "{}",
            },
            {
                id: -8,
                kind: "tool_result",
                invocationId: "done",
                content: "{}",
            },
            { id: 9, kind: "quiz", content: JSON.stringify({ id: "quiz-9" }) },
        ];
        expect(
            isReplayedCard(messages, {
                type: "trace",
                invocationId: "pending",
            }),
        ).toBe(false);
        expect(
            isReplayedCard(messages, { type: "trace", invocationId: "done" }),
        ).toBe(true);
        expect(isReplayedCard(messages, { type: "tool", eventId: 8 })).toBe(
            true,
        );
        expect(
            isReplayedCard(messages, {
                type: "quiz",
                payload: { id: "quiz-9" },
            }),
        ).toBe(true);
        expect(
            isReplayedCard(messages, {
                type: "quiz",
                payload: { id: "quiz-10" },
            }),
        ).toBe(false);
    });
    it("covers the complete tool card contract in standalone frontend CI", () => {
        const names =
            `remember recall_memory query_knowledge create_knowledge start_knowledge_quiz record_knowledge_quiz emit_quiz emit_artifact create_storybook edit_storybook generate_3d_model generate_document convert_document export_presentation_pdf read_skill read_audio transcribe_music blog_generate plan_tasks image_generate image_edit image_resend query_hot_topics query_posts get_blog_post query_plans query_plan_series query_email_reminders query_unsynced_posts delegate_subtask create_blog_draft update_blog_draft create_plan_series update_plan_series activate_plan_series retry_plan_series schedule_plan update_plan send_email email_reminder update_email_reminder publish_post sync_wechat_pictures write_project_document review_project_document`.split(
                " ",
            );
        expect(Object.keys(CARD_TOOLS).sort()).toEqual(names.sort());
        expect(CARD_TOOLS.query_hot_topics).toBe("hotTopics");
        expect(CARD_TOOLS.sync_wechat_pictures).toBe("pictureDraft");
        expect(CARD_TOOLS.publish_post).toBe("publication");
        expect(CARD_TOOLS.transcribe_music).toBe("music");
        expect(CARD_TOOLS.read_audio).toBe("audio");
    });

    it("shows the exact project path, version and review status on receipts", () => {
        const receipt = resultCardModel("review_project_document", { result: { path: "story/clue", version: 2, state: "locked" } });
        expect(receipt.family).toBe("projectDocument");
        expect(receipt.rows[0]).toMatchObject({ title: "story/clue · v2", status: "locked" });
    });

    it("unwraps runtime mutation outcomes and exposes the created draft", () => {
        const card = resultCardModel("create_blog_draft", {
            tool: "create_blog_draft",
            result: {
                data: {
                    ok: true,
                    draft: { id: 12, title: "Draft", status: "draft" },
                },
                answer: "Saved",
            },
        });
        expect(card.rows[0]).toMatchObject({
            title: "Draft",
            actions: [{ key: "openPost", id: "12", kind: "navigate" }],
        });
        const loadedPost = resultCardModel("get_blog_post", {
            ok: true,
            post: { id: 140, title: "Full Draft", status: "draft" },
        });
        expect(loadedPost.rows[0]).toMatchObject({
            title: "Full Draft",
            actions: [{ key: "openPost", id: "140", kind: "navigate" }],
        });
    });
    it("maps query_hot_topics to the hotTopics family with topic rows", () => {
        const card = resultCardModel("query_hot_topics", {
            ok: true,
            topics: [{ id: "weibo:x", title: "Hot topic" }],
            generatedAt: "2026-12-14T02:30:00.000Z",
            note: "评分仅为排序参考，不是爆款概率",
        });
        expect(card.family).toBe("hotTopics");
        expect(card.failed).toBe(false);
        expect(card.rows).toHaveLength(1);
        expect(card.rows[0].title).toBe("Hot topic");
        expect(
            resultCardModel("query_hot_topics", { ok: true, topics: [] })
                .empty,
        ).toBe(true);
        expect(
            resultCardModel("query_hot_topics", {
                ok: false,
                error: "disabled",
            }).failed,
        ).toBe(true);
    });
    it("shows all daily themes, uses actual state, and never invents an ID", () => {
        const card = resultCardModel("create_plan_series", {
            series: { id: 8, status: "DRAFT", topics: ["Day 1", "Day 2"] },
        });
        expect(card.rows[0].topics).toEqual(["Day 1", "Day 2"]);
        expect(card.rows[0].actions.map((action) => action.key)).toEqual([
            "inspectSeries",
            "activateSeries",
        ]);
        expect(
            resultCardModel("query_plans", {
                plans: [{ id: "bad", status: "ACTIVE" }],
            }).rows[0].actions,
        ).toEqual([]);
        expect(
            resultCardModel("query_plans", {
                plans: [{ id: 4, status: "PAUSED" }],
            }).rows[0].actions.map((action) => action.key),
        ).toContain("resumePlan");
    });
    it("handles empty queries, failed results, untrusted links and unknown MCP tools", () => {
        expect(resultCardModel("query_posts", { posts: [] }).empty).toBe(true);
        expect(
            resultCardModel("publish_post", {
                ok: false,
                error: "Denied",
                postId: 3,
            }).rows[0].actions,
        ).toEqual([]);
        expect(safeExternalUrl("javascript:alert(1)")).toBe("");
        expect(
            resultCardModel("mcp_custom", { content: "Vendor result" }).rows[0]
                .description,
        ).toBe("Vendor result");
        expect(
            resultCardModel("mcp_custom", { ok: true, hint: "Internal LLM hint" }).rows[0]
                .description,
        ).toBe("");
        const music = resultCardModel("transcribe_music", {
            ok: true,
            name: "瑶族舞曲.m4a",
            instrument: "violin",
            tempoBpm: 112,
            estimatedKey: "G minor",
            guidance: "Internal LLM guidance",
        });
        expect(music.family).toBe("music");
        expect(music.rows[0].title).toBe("瑶族舞曲.m4a");
        expect(music.rows[0].description).toBe("");
    });
    it("restores outcomes before the matching answer, deduplicates replay and preserves separate calls", () => {
        const messages = [
            { id: 1, runVersion: 1, role: "user", kind: "message" },
            { id: 2, runVersion: 1, role: "assistant", kind: "answer" },
            { id: 3, runVersion: 2, role: "user", kind: "message" },
        ];
        const events = ["one", "two", "one"].map((invocationId, index) => ({
            id: index + 10,
            runVersion: 1,
            dataContent: JSON.stringify({
                tool: "query_posts",
                invocationId,
                result: { posts: [] },
            }),
        }));
        const restored = restoreResultMessages(messages, events, 7);
        expect(restored.map((message) => message.id)).toEqual([
            1, -10, -11, 2, 3,
        ]);
        expect(restoreResultMessages(restored, events, 7)).toEqual(restored);
    });
});

describe("email result identity and delivery states", () => {
    it("keeps a historical reminder query distinct from the current send result", () => {
        const old = resultCardModel("query_email_reminders", {
            reminders: [{ id: 1, subject: "记得下班", status: "SENT", scheduledAt: "2026-07-24T10:30:00Z" }],
        });
        const current = resultCardModel("send_email", {
            ok: true, deliveryStatus: "ACCEPTED",
            email: { id: 2, subject: "问候", message: "你在干嘛", status: "SENT", recipientEmail: "owner@example.test" },
        });
        expect(old.statusLabel).toBe("queried");
        expect(old.notice).toBe("reminderQueryNotice");
        expect(current.family).toBe("mail");
        expect(current.statusLabel).toBe("mailAccepted");
        expect(current.rows).toHaveLength(1);
        expect(current.rows[0]).toMatchObject({ id: "2", title: "问候", description: "你在干嘛", status: "ACCEPTED", actions: [] });
        expect(current.notice).toBe("mailDeliveryNotice");
    });
    it.each([["QUEUED", "mailQueued"], ["SENDING", "mailSending"], ["UNKNOWN", "mailUnknown"]])(
        "never projects %s as completed or delivered", (deliveryStatus, statusLabel) => {
            const card = resultCardModel("send_email", {
                data: { ok: deliveryStatus !== "UNKNOWN", deliveryStatus,
                    email: { id: 2, message: "你在干嘛", status: "FAILED" } },
            });
            expect(card.statusLabel).toBe(statusLabel);
            expect(card.failed).toBe(deliveryStatus === "UNKNOWN");
        },
    );
});
