export const SUBAGENT_TONES = [
    {
        id: "sky",
        iconClass: "text-sky-400",
        dotClass: "bg-sky-400",
        ringClass: "ring-sky-400/30",
    },
    {
        id: "violet",
        iconClass: "text-violet-400",
        dotClass: "bg-violet-400",
        ringClass: "ring-violet-400/30",
    },
    {
        id: "rose",
        iconClass: "text-rose-400",
        dotClass: "bg-rose-400",
        ringClass: "ring-rose-400/30",
    },
    {
        id: "emerald",
        iconClass: "text-emerald-400",
        dotClass: "bg-emerald-400",
        ringClass: "ring-emerald-400/30",
    },
    {
        id: "amber",
        iconClass: "text-amber-400",
        dotClass: "bg-amber-400",
        ringClass: "ring-amber-400/30",
    },
];

const KNOWN_EFFORTS = new Set([
    "none",
    "minimal",
    "low",
    "medium",
    "high",
    "xhigh",
    "max",
    "ultra",
]);

const isRecord = (value) =>
    Boolean(value) && typeof value === "object" && !Array.isArray(value);

const unwrapSubtaskPayload = (trace) => {
    const rawResult = trace?.result;
    if (isRecord(rawResult) && isRecord(rawResult.result)) {
        return rawResult.result;
    }
    if (isRecord(rawResult)) {
        return rawResult;
    }
    return null;
};

export const isSubagentTrace = (entry) =>
    Boolean(entry) &&
    (entry.kind === "trace" || entry.type === "trace") &&
    entry.tool === "delegate_subtask";

export function formatSubagentModelLabel(modelId = "", availableModels = []) {
    const id = String(modelId || "").trim();
    if (!id) return "";
    const match = Array.isArray(availableModels)
        ? availableModels.find((item) => item?.model === id)
        : null;
    const raw = String(match?.label || match?.model || id).trim();
    return raw.replace(
        /^gpt-(\d+(?:\.\d+)?)-([a-z]+)$/i,
        (_, version, name) =>
            `GPT-${version} ${name[0].toUpperCase()}${name.slice(1)}`,
    );
}

export function formatSubagentEffortLabel(reasoning, t) {
    const normalized = String(reasoning || "")
        .trim()
        .toLowerCase();
    if (!normalized || !KNOWN_EFFORTS.has(normalized)) return "";
    if (typeof t !== "function") return normalized;
    const translated = t(`blog.agentChat.effort.${normalized}`);
    return translated && !translated.endsWith(`.${normalized}`)
        ? translated
        : normalized;
}

export function formatSubagentDuration(durationMs) {
    if (!Number.isFinite(durationMs) || durationMs < 0) return "";
    if (durationMs < 1000) return `${Math.round(durationMs)}ms`;
    const seconds = Math.round(durationMs / 1000);
    if (seconds < 60) return `${seconds}s`;
    const mins = Math.floor(seconds / 60);
    const rem = seconds % 60;
    return `${mins}m ${String(rem).padStart(2, "0")}s`;
}

export function subagentToneFor(seed, index = 0) {
    if (Number.isInteger(index) && index >= 0) {
        return SUBAGENT_TONES[index % SUBAGENT_TONES.length];
    }
    const text = String(seed || "");
    let hash = 0;
    for (let i = 0; i < text.length; i++) {
        hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
    }
    return SUBAGENT_TONES[hash % SUBAGENT_TONES.length];
}

export function formatSubagentNames(items = [], t) {
    const names = items
        .map((item) => item?.name)
        .filter((name) => typeof name === "string" && name.trim());
    if (names.length === 0) return "";
    if (names.length === 1) return names[0];
    const comma = typeof t === "function" ? t("blog.agentChat.subagent.listComma") : "、";
    const andJoin = typeof t === "function" ? t("blog.agentChat.subagent.listAnd") : " 和 ";
    if (names.length === 2) return `${names[0]}${andJoin}${names[1]}`;
    return `${names.slice(0, -1).join(comma)}${andJoin}${names[names.length - 1]}`;
}

export function normalizeSubagentRecord(
    trace,
    index = 0,
    { fallbackModel = "", fallbackReasoning = "", t } = {},
) {
    if (!trace) return null;
    const payload = unwrapSubtaskPayload(trace);
    const snapshot = isRecord(trace.subagent) ? trace.subagent : null;
    const args = isRecord(trace.args) ? trace.args : null;

    const invocationId =
        trace.invocationId ||
        trace.result?.invocationId ||
        payload?.invocationId ||
        null;
    const id = invocationId || String(trace.id || `subagent-${index}`);
    const defaultName =
        typeof t === "function" ? t("blog.agentChat.subagent.defaultName") : "Subagent";

    const objective = String(
        payload?.objective || snapshot?.objective || args?.objective || "",
    ).trim();
    const rawName = String(
        payload?.name || snapshot?.name || args?.name || "",
    ).trim();
    const name = rawName || objective || defaultName;
    const brief = String(
        payload?.briefPreview || snapshot?.brief || args?.brief || "",
    ).trim();
    const model = String(
        payload?.model || snapshot?.model || trace.model || fallbackModel || "",
    ).trim();
    const reasoning = String(
        payload?.reasoning ||
            snapshot?.reasoning ||
            trace.reasoning ||
            fallbackReasoning ||
            "",
    ).trim();

    let status = trace.status || snapshot?.status || "running";
    if (status === "done" && (payload?.partial === true || payload?.completed === false)) {
        status = "partial";
    }

    const baseEntries = Array.isArray(payload?.entries)
        ? payload.entries
        : Array.isArray(snapshot?.entries)
          ? snapshot.entries
          : [];
    const entries = baseEntries.map((entry, idx) => ({
        ...entry,
        id: entry?.id || `${id}-e-${idx}`,
    }));

    const committedTextSteps = new Set(
        entries
            .filter((entry) => entry?.kind === "text" && entry.step != null)
            .map((entry) => String(entry.step)),
    );

    if (isRecord(trace.stepDeltas)) {
        const deltaSteps = Object.entries(trace.stepDeltas)
            .filter(([stepKey, text]) => !committedTextSteps.has(String(stepKey)) && String(text || "").trim())
            .sort((a, b) => Number(a[0]) - Number(b[0]));
        for (const [stepKey, text] of deltaSteps) {
            entries.push({
                id: `${id}-delta-${stepKey}`,
                kind: "text",
                step: Number(stepKey) || entries.length + 1,
                text: String(text),
                streaming: status === "running",
            });
        }
    }

    const findings = String(payload?.findings || trace.result?.findings || "").trim();
    if (findings) {
        const lastText = [...entries].reverse().find((entry) => entry?.kind === "text");
        if (!lastText || String(lastText.text || "").trim() !== findings) {
            entries.push({
                id: `${id}-findings`,
                kind: "text",
                step: Number(payload?.steps || snapshot?.step || 1),
                text: findings,
            });
        }
    }

    const durationMs =
        payload?.durationMs ??
        snapshot?.durationMs ??
        trace.durationMs ??
        null;

    return {
        id,
        invocationId,
        name,
        objective,
        brief,
        model,
        reasoning,
        status,
        step: Number(snapshot?.step || payload?.steps || 0),
        maxSteps: Number(snapshot?.maxSteps || 5),
        startedAt: payload?.startedAt || snapshot?.startedAt || trace.startedAt || null,
        durationMs: Number.isFinite(durationMs) ? durationMs : null,
        stage: String(trace.stage || trace.message || "").trim(),
        findings,
        entries,
        tone: subagentToneFor(invocationId || name, index),
    };
}

export function groupPanelEntries(entries = []) {
    const blocks = [];
    let toolRun = [];

    const flushTools = () => {
        if (toolRun.length === 0) return;
        blocks.push({
            id: `tool-group-${toolRun[0].id}`,
            kind: "tool_group",
            tools: toolRun,
        });
        toolRun = [];
    };

    for (const entry of entries) {
        if (entry?.kind === "tool") {
            toolRun.push(entry);
            continue;
        }
        flushTools();
        if (entry?.kind === "text" && String(entry.text || "").trim()) {
            blocks.push(entry);
        }
    }
    flushTools();
    return blocks;
}

export function arrangeTimelineWithSubagents(entries = []) {
    const arranged = [];
    let group = null;

    const flushGroup = () => {
        if (!group) return;
        arranged.push(group);
        group = null;
    };

    for (const entry of entries) {
        if (isSubagentTrace(entry)) {
            if (!group) {
                group = {
                    id: `subagent-group-${entry.id || entry.invocationId || arranged.length}`,
                    kind: "subagent_group",
                    type: "subagent_group",
                    items: [],
                };
            }
            group.items.push(entry);
            continue;
        }
        flushGroup();
        arranged.push(entry);
    }
    flushGroup();
    return arranged;
}

export function collectConversationSubagents(
    timeline = [],
    steps = [],
    options = {},
) {
    const byId = new Map();
    const order = [];
    const upsert = (trace) => {
        if (!isSubagentTrace(trace)) return;
        const idx = order.length;
        const existingIndex = byId.has(trace.invocationId || String(trace.id || ""))
            ? order.findIndex(
                  (key) => key === (trace.invocationId || String(trace.id || "")),
              )
            : idx;
        const normalized = normalizeSubagentRecord(trace, existingIndex, options);
        if (!normalized) return;
        if (!byId.has(normalized.id)) {
            order.push(normalized.id);
        }
        byId.set(normalized.id, normalized);
    };

    for (const entry of Array.isArray(timeline) ? timeline : []) {
        upsert(entry);
    }
    for (const step of Array.isArray(steps) ? steps : []) {
        upsert(step);
    }
    return order.map((id) => byId.get(id)).filter(Boolean);
}
