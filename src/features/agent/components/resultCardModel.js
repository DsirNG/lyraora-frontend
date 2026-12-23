// Keep this transport-only projection identical to the Mini Program copy.
export const CARD_TOOLS = {
    emit_quiz: "quiz",
    create_storybook: "files",
    edit_storybook: "files",
    generate_3d_model: "files",
    emit_artifact: "files",
    generate_document: "files",
    export_presentation_pdf: "files",
    convert_document: "files",
    image_generate: "image",
    image_edit: "image",
    image_resend: "image",
    plan_tasks: "steps",
    read_skill: "skill",
    read_audio: "audio",
    transcribe_music: "music",
    blog_generate: "article",
    query_hot_topics: "hotTopics",
    query_posts: "posts",
    get_blog_post: "posts",
    query_unsynced_posts: "posts",
    create_blog_draft: "posts",
    update_blog_draft: "posts",
    sync_wechat_pictures: "pictureDraft",
    publish_post: "publication",
    query_plan_series: "series",
    create_plan_series: "series",
    update_plan_series: "series",
    activate_plan_series: "series",
    retry_plan_series: "series",
    query_plans: "plans",
    schedule_plan: "plans",
    update_plan: "plans",
    query_email_reminders: "reminders",
    send_email: "mail",
    email_reminder: "reminders",
    update_email_reminder: "reminders",
    write_project_document: "projectDocument",
    review_project_document: "projectDocument",
    query_knowledge: "knowledge",
    create_knowledge: "knowledge",
    start_knowledge_quiz: "knowledge",
    record_knowledge_quiz: "score",
    remember: "memory",
    recall_memory: "memory",
    delegate_subtask: "subtask",
};

export function objectPayload(raw) {
    try {
        const value = typeof raw === "string" ? JSON.parse(raw) : raw;
        return value && typeof value === "object" && !Array.isArray(value)
            ? value
            : {};
    } catch {
        return {};
    }
}

/** A reconnect can expose the same card in both the snapshot and the replay stream. */
const replayIndexes = new WeakMap();
export function isReplayedCard(messages, step) {
    let keys = replayIndexes.get(messages);
    if (!keys) {
        keys = new Set();
        for (const message of messages) {
            keys.add(`id:${message.id}`);
            const stored = objectPayload(message.content);
            const invocationId = message.invocationId || stored.invocationId;
            if (message.kind === "tool_result" && invocationId)
                keys.add(`call:${invocationId}`);
            if (["artifact", "quiz"].includes(message.kind) && stored.id)
                keys.add(`${message.kind}:${stored.id}`);
        }
        replayIndexes.set(messages, keys);
    }
    const kind = step.kind || step.type;
    const payload = objectPayload(step.content || step.payload);
    const invocationId = step.invocationId || payload.invocationId;
    return Boolean(
        (step.eventId && keys.has(`id:${-Number(step.eventId)}`)) ||
        (typeof step.id === "number" &&
            step.id < 0 &&
            keys.has(`id:${step.id}`)) ||
        (invocationId && keys.has(`call:${invocationId}`)) ||
        (["artifact", "quiz"].includes(kind) &&
            payload.id &&
            keys.has(`${kind}:${payload.id}`)),
    );
}

const text = (value) =>
    typeof value === "string" || typeof value === "number" ? String(value) : "";
const positiveId = (value) =>
    /^\d+$/.test(text(value)) && Number(value) > 0 ? text(value) : "";
export const safeExternalUrl = (value) =>
    typeof value === "string" && /^https?:\/\//i.test(value) ? value : "";
const action = (key, id, kind = "prompt") => ({ key, id, kind });

export function resultCardModel(tool, raw) {
    const wrapper = objectPayload(raw);
    let result = objectPayload(wrapper.result ?? wrapper);
    // Mutations are wrapped by the runtime and content service; queries are flat.
    for (
        let depth = 0;
        depth < 3 &&
        result.data &&
        typeof result.data === "object" &&
        !Array.isArray(result.data);
        depth += 1
    )
        result = objectPayload(result.data);
    const family = CARD_TOOLS[tool] || "tool";
    const failed =
        wrapper.ok === false ||
        result.ok === false ||
        Boolean(wrapper.error || result.error);
    let values =
        family === "hotTopics"
            ? result.topics
            : family === "posts"
              ? result.posts
              : family === "plans"
              ? result.plans
              : family === "reminders"
                ? result.reminders
                : ["query_knowledge", "recall_memory"].includes(tool)
                  ? result.items
                  : undefined;
    if (family === "series")
        values = Array.isArray(result.series)
            ? result.series
            : result.series
              ? [result.series]
              : [];
    if (!Array.isArray(values))
        values = [result.email || result.draft || result.post || result.plan || result.reminder || result];
    const rows = values
        .filter((value) => value && typeof value === "object")
        .map((value) => {
            const row = objectPayload(value);
            const id = positiveId(
                row.id ||
                    row.postId ||
                    row.planId ||
                    row.taskId ||
                    row.materialId,
            );
            const actions = [];
            const status =
                (family === "projectDocument" ? row.state : "") ||
                row.status ||
                (["plans", "reminders"].includes(family)
                    ? {
                          DELETE: "DELETED",
                          CANCEL: "CANCELLED",
                          PAUSE: "PAUSED",
                          RESUME: family === "plans" ? "ACTIVE" : "PENDING",
                      }[result.action]
                    : "") ||
                row.masteryLevel;
            if (!failed && id) {
                if (family === "posts" && result.action !== "DELETE")
                    actions.push(action("openPost", id, "navigate"));
                if (family === "plans") {
                    if (status !== "DELETED")
                        actions.push(action("openPlan", id, "navigate"));
                    if (status === "ACTIVE")
                        actions.push(action("pausePlan", id));
                    if (status === "PAUSED")
                        actions.push(action("resumePlan", id));
                    if (["ACTIVE", "PAUSED", "FAILED"].includes(status))
                        actions.push(action("cancelPlan", id));
                }
                if (family === "series") {
                    actions.push(action("inspectSeries", id));
                    if (row.status === "DRAFT")
                        actions.push(action("activateSeries", id));
                    if (row.status === "FAILED")
                        actions.push(action("retrySeries", id));
                }
                if (family === "reminders") {
                    if (status !== "DELETED")
                        actions.push(action("inspectReminder", id));
                    if (status === "PENDING")
                        actions.push(action("pauseReminder", id));
                    if (status === "PAUSED")
                        actions.push(action("resumeReminder", id));
                    if (status !== "DELETED")
                        actions.push(action("deleteReminder", id));
                }
                if (family === "knowledge") {
                    actions.push(action("openKnowledge", id, "navigate"));
                    actions.push(action("quizKnowledge", id));
                }
            }
            if (family === "article" && positiveId(row.taskId))
                actions.push(
                    action("openArticle", positiveId(row.taskId), "navigate"),
                );
            const url = safeExternalUrl(row.externalUrl || row.url);
            if (!failed && family === "publication") {
                const postId = positiveId(row.postId || result.postId);
                if (postId)
                    actions.push(action("openPost", postId, "navigate"));
                if (url) actions.push(action("openExternal", url, "external"));
            }
            const topics = Array.isArray(row.topics)
                ? row.topics
                : Array.isArray(row.items)
                  ? row.items
                  : [];
            return {
                id: id || text(row.memoryKey),
                platform: text(row.platform || result.platform),
                title: text(
                    (family === "projectDocument" && row.path ? `${row.path} · v${row.version}` : "") ||
                    row.title ||
                        row.topic ||
                        row.subject ||
                        row.memoryKey ||
                        row.objective ||
                        row.name,
                ),
                description: text(
                    (family === "mail" ? row.message : "") ||
                    row.summary ||
                        row.contentExcerpt ||
                        row.content ||
                        row.verdict ||
                        row.findings ||
                        row.conclusion ||
                        (family === "audio"
                            ? row.transcript || row.acousticAnalysis
                            : ""),
                ),
                status: text(family === "mail" ? result.deliveryStatus || "UNKNOWN" : status),
                fields: [
                    "recipientEmail",
                    "sentAt",
                    "scheduledAt",
                    "sendTime",
                    "triggerTime",
                    "timezone",
                    "timeZone",
                    "frequency",
                    "nextRunAt",
                    "nextReviewAt",
                    "score",
                    "masteryScore",
                    "correctCount",
                    "questionCount",
                    "previousMasteryLevel",
                    "masteryLevel",
                    "platform",
                    "externalId",
                    "action",
                    "removed",
                    "dueForReview",
                    "total",
                    "mastered",
                    "steps",
                    "toolCalls",
                    "instrument",
                    "estimatedKey",
                    "tempoBpm",
                    "timeSignature",
                    "measureCount",
                    "noteCount",
                    "detectedLanguage",
                    "durationSec",
                ]
                    .filter((key) => row[key] != null && row[key] !== "")
                    .map((key) => ({
                        key,
                        value:
                            typeof row[key] === "boolean"
                                ? String(row[key])
                                : Array.isArray(row[key])
                                  ? row[key].map(text).join(", ")
                                  : text(row[key]),
                    })),
                topics: topics.map((item) =>
                    typeof item === "string"
                        ? item.replace(/^(?:第\s*\d+\s*天|Day\s*\d+)\s*[:：、.-]\s*/i, "")
                        : text(item?.topic || item?.title),
                ),
                actions,
            };
        });
    const summary = [
        "total",
        "matchedTotal",
        "moreMatches",
        "mastered",
        "dueForReview",
    ]
        .filter((key) => result[key] != null)
        .map((key) => ({ key, value: text(result[key]) }));
    return {
        family,
        statusLabel: tool === "send_email"
            ? ({ ACCEPTED: "mailAccepted", QUEUED: "mailQueued", SENDING: "mailSending", UNKNOWN: "mailUnknown" }[result.deliveryStatus] || "mailUnknown")
            : tool === "query_email_reminders" && !failed ? "queried" : "",
        notice: tool === "query_email_reminders" ? "reminderQueryNotice"
            : tool === "send_email" ? "mailDeliveryNotice" : "",
        failed,
        partial: family === "subtask" && result.completed === false,
        error: text(wrapper.error || result.error),
        rows,
        summary,
        empty: rows.length === 0,
        tool,
    };
}

export function cardFieldValue(field, translate) {
    if (["masteryLevel", "previousMasteryLevel"].includes(field.key)) {
        const key = `agentCards.statuses.${field.value}`;
        const translated = translate(key);
        return translated === key ? field.value : translated;
    }
    if (field.key === "instrument") {
        const key = `agentCards.instruments.${field.value}`;
        const translated = translate(key);
        return translated === key ? field.value : translated;
    }
    if (field.key === "tempoBpm" && Number.isFinite(Number(field.value))) {
        return `${Math.round(Number(field.value))} BPM`;
    }
    if (field.key === "durationSec" && Number.isFinite(Number(field.value))) {
        return `${Math.round(Number(field.value))}s`;
    }
    if (["true", "false"].includes(field.value)) return translate(`agentCards.${field.value === "true" ? "yes" : "no"}`);
    return field.value;
}

/** Stable identity shared by snapshots and live delivery, scoped to the owning turn. */
export function resultMessageKey(message) {
    const data = objectPayload(message.content);
    const scope = `${message.conversationId ?? ""}:${message.runVersion ?? ""}`;
    if (message.kind === "tool_result") {
        const invocationId = message.invocationId || data.invocationId;
        return invocationId
            ? `${scope}:tool:${invocationId}`
            : `${scope}:tool:${data.tool || message.toolName}:${JSON.stringify(data.result ?? data)}`;
    }
    if (["quiz", "artifact"].includes(message.kind) && data.id != null)
        return `${scope}:${message.kind}:${data.id}`;
    return `${scope}:message:${message.id}`;
}

/** Replace a card in place; delivery updates must not append another copy. */
export function upsertResultMessages(messages = [], incoming = []) {
    const result = [];
    const positions = new Map();
    for (const message of [...messages, ...incoming]) {
        const key = resultMessageKey(message);
        const position = positions.get(key);
        if (position == null) {
            positions.set(key, result.length);
            result.push(message);
        } else {
            result[position] = { ...result[position], ...message, id: result[position].id };
        }
    }
    return result;
}

/** Restore the latest durable result per invocation at its original turn. */
export function restoreResultMessages(messages = [], events = [], conversationId = 0) {
    const projected = [];
    for (const event of [...events].sort((a, b) => Number(a.id) - Number(b.id))) {
        const data = objectPayload(event.dataContent);
        if (event.eventType === "plan" || typeof data.tool !== "string") continue;
        if (
            ["emit_artifact", "create_storybook", "edit_storybook", "generate_3d_model", "generate_document", "convert_document", "export_presentation_pdf", "emit_quiz", "read_skill"].includes(data.tool) &&
            !data.error &&
            data.result?.ok !== false
        )
            continue;
        projected.push({
            id: -event.id,
            conversationId,
            runVersion: event.runVersion,
            role: "tool",
            kind: "tool_result",
            toolName: data.tool,
            invocationId: data.invocationId,
            content: event.dataContent,
            createdAt: event.createdAt || "",
        });
    }
    const timeline = messages.map(message => ({ ...message, conversationId: message.conversationId ?? conversationId }));
    const positions = new Map(timeline.map((message, index) => [resultMessageKey(message), index]));
    const remaining = [];
    for (const message of upsertResultMessages([], projected)) {
        const index = positions.get(resultMessageKey(message));
        if (index == null) remaining.push(message);
        else timeline[index] = { ...timeline[index], ...message, id: timeline[index].id };
    }
    const restored = [];
    for (const message of timeline) {
        // A tool-only run has no assistant row to anchor restoration. Flush it
        // before the next user turn rather than displaying it under that user.
        if (message.role === "user" && Number(message.runVersion) > 0) {
            for (let index = 0; index < remaining.length;) {
                if (Number(remaining[index].runVersion) > 0 && Number(remaining[index].runVersion) < Number(message.runVersion))
                    restored.push(...remaining.splice(index, 1));
                else index += 1;
            }
        }
        if (message.role !== "user") {
            for (let index = 0; index < remaining.length;) {
                if (String(remaining[index].runVersion) === String(message.runVersion))
                    restored.push(...remaining.splice(index, 1));
                else index += 1;
            }
        }
        restored.push(message);
    }
    return upsertResultMessages([], [...restored, ...remaining]);
}
