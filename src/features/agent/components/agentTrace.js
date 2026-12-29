/**
 * 工具轨迹归并：把"一次工具调用"还原成一个可渲染对象。
 *
 * <p>后端把同一次调用拆开存：入参落 tool_call、结果落 tool_result（两条消息）；
 * 流式阶段再拆成 tool_start / tool_progress / tool_delta / tool_end 四种事件。
 * 页面需要的是"这次调用做了什么、拿回了什么"，所以在渲染前先合回一条。</p>
 *
 * <p>图片工具例外：它有专门的图片渲染，入参没有阅读价值，这里原样放过由页面处理。</p>
 */
import { parseArtifactPayload } from "./artifactPayload";
import { parseToolPayload } from "../services/agentConversationService";

// Capability discovery is internal plumbing, not a user-facing task result.
const INTERNAL_TOOLS = new Set(["search_tools", "load_tools"]);

export const IMAGE_TOOL = "image_generate";
export const IMAGE_RESEND_TOOL = "image_resend";
export const IMAGE_EDIT_TOOL = "image_edit";
const IMAGE_TOOLS = new Set([IMAGE_TOOL, IMAGE_EDIT_TOOL, IMAGE_RESEND_TOOL]);
/**
 * 代码交付工具：它的入参就是整份源码，结果就是交付卡本身。
 *
 * <p>成功时不再另开一张轨迹卡（同一份代码在页面上出现两次，还得展开才看得见），
 * 只有失败/被拒时才留下轨迹 —— 否则“交付失败”会变成一次静默，用户又回到
 * “它说做完了，我什么也没看见”。</p>
 */
export const ARTIFACT_TOOL = "emit_artifact";
export const ARTIFACT_TOOLS = new Set([
    "emit_artifact",
    "create_storybook",
    "edit_storybook",
    "generate_3d_model",
    "generate_document",
    "convert_document",
    "export_presentation_pdf",
]);

/** 轨迹状态：running 执行中、done 成功、error 失败、cancelled 用户停止、interrupted 运行已收口但没有结果。 */
const resultStatus = (payload) => {
    if (payload?.cancelled) return "cancelled";
    if (payload?.ok === false || payload?.error) return "error";
    return "done";
};

const traceEntry = (id, tool, invocationId = null) => ({
    id,
    kind: "trace",
    type: "trace",
    role: "tool",
    tool,
    // 后端这次调用的持久化身份；历史数据与无身份路径为 null，此时按工具名配对。
    invocationId,
    args: null,
    result: null,
    output: "",
    stage: "",
    message: "",
    error: "",
    startedAt: null,
    durationMs: null,
    status: "running",
});

/**
 * 一次工具调用的配对键。
 *
 * <p>优先用后端给的 invocationId：并行批次里同一步可以出现两个**同名**工具
 * （一次查两个主题的知识点），按工具名配对会把第二个的结果挂到第一张卡上，
 * 第一张卡则永远停在"执行中"。</p>
 *
 * <p>必须保留按工具名回退：历史消息没有这一列，后端在审批恢复等没有持久化身份的
 * 路径上也不给。回退时行为与改动前逐字节一致——这正是老数据不需要迁移的原因。</p>
 */
const traceKey = (invocationId, tool) => invocationId || tool;

/**
 * 持久化消息：把 tool_call 与其后的 tool_result 合成一条 trace。
 *
 * 只归并同一次调用最近一次未收口的记录；历史数据里孤立的 tool_result 单独成卡，
 * 不因为找不到入参就把结果丢掉。
 */
export const mergeToolTraces = (messages = [], { settled = false } = {}) => {
    const merged = [];
    const openByKey = new Map();

    for (const message of messages) {
        if (message?.role === "user") openByKey.clear();
        const kind = message?.kind;
        if (kind !== "tool_call" && kind !== "tool_result") {
            merged.push(message);
            continue;
        }

        const payload = parseToolPayload(message.content) || {};
        const tool = payload.tool || message.toolName || "";
        if (INTERNAL_TOOLS.has(tool)) continue;
        const key = `${message.runVersion ?? ""}:${traceKey(message.invocationId, tool)}`;

        if (IMAGE_TOOLS.has(tool)) {
            // 图片调用交给页面的图片分支，入参不展示。
            if (kind === "tool_result") merged.push(message);
            continue;
        }

        if (ARTIFACT_TOOLS.has(tool)) {
            // 交付卡自己就是这次调用的展示物；只有失败才需要一张轨迹卡说明原因。
            if (kind === "tool_result" && resultStatus(payload) !== "done") {
                merged.push({
                    ...traceEntry(message.id, tool),
                    result: payload,
                    status: resultStatus(payload),
                });
            }
            continue;
        }

        if (kind === "tool_call") {
            openByKey.set(key, merged.length);
            merged.push({
                ...traceEntry(message.id, tool),
                invocationId: message.invocationId ?? null,
                args: payload.args ?? null,
                ...(payload.model ? { model: payload.model } : {}),
                ...(payload.reasoning ? { reasoning: payload.reasoning } : {}),
                ...(payload.startedAt ? { startedAt: payload.startedAt } : {}),
            });
            continue;
        }

        const index = openByKey.get(key);
        const receipt =
            tool === "run_python" || tool === "delegate_subtask"
                ? payload.result ?? payload
                : payload;
        const outcome = { result: payload, status: resultStatus(receipt) };
        if (tool === "run_python") {
            outcome.error = receipt.error || payload.error || "";
            if (payload.trace?.purpose) outcome.args = { purpose: payload.trace.purpose };
            outcome.durationMs = payload.trace?.elapsedMs ?? receipt.durationMs ?? null;
            outcome.stage = payload.trace?.stage || "";
        } else if (tool === "delegate_subtask") {
            if (receipt?.durationMs != null) outcome.durationMs = receipt.durationMs;
            if (receipt?.model) outcome.model = receipt.model;
            if (receipt?.reasoning) outcome.reasoning = receipt.reasoning;
        }
        if (index == null || merged[index]?.kind !== "trace") {
            merged.push({
                ...traceEntry(message.id, tool),
                invocationId: message.invocationId ?? null,
                ...outcome,
            });
            continue;
        }
        merged[index] = { ...merged[index], ...outcome };
        openByKey.delete(key);
    }

    // 会话已不在运行（审批超时、中断、失败收口）时，仍没有结果的调用不会再有结果了：
    // 继续显示"执行中"会让用户以为页面卡死，所以收口成"未完成"。
    if (settled) {
        for (const index of openByKey.values()) {
            if (merged[index]?.kind === "trace" && merged[index].status === "running") {
                merged[index] = { ...merged[index], status: "interrupted" };
            }
        }
    }

    // Older runs could emit multiple cards with different titles for the same geometry.
    const seenModels = new Set();
    return merged.filter((message) => {
        if (message.kind !== "artifact" || !message.runVersion) return true;
        const file = parseArtifactPayload(message)?.files?.[0];
        if (file?.language !== "lyraform" || !file.content) return true;
        const key = JSON.stringify([message.runVersion, file.content]);
        if (seenModels.has(key)) return false;
        seenModels.add(key);
        return true;
    });
};

const applyLiveStep = (base, step) => {
    if (step.type === "tool_delta") {
        return {
            ...base,
            output: step.content ?? "",
            ...(step.stepDeltas ? { stepDeltas: step.stepDeltas } : {}),
            ...(step.model ? { model: step.model } : {}),
            ...(step.reasoning ? { reasoning: step.reasoning } : {}),
        };
    }
    if (step.phase === "start") {
        return {
            ...base,
            args: step.args ?? base.args,
            startedAt: step.startedAt ?? base.startedAt,
            ...(step.model ? { model: step.model } : {}),
            ...(step.reasoning ? { reasoning: step.reasoning } : {}),
            status: "running",
        };
    }
    if (step.phase === "progress") {
        return {
            ...base,
            status: "running",
            startedAt: base.startedAt ?? step.receivedAt ?? null,
            stage: step.stage ?? "",
            message: step.message ?? "",
            ...(step.subagent ? { subagent: step.subagent } : {}),
            ...(step.subagent?.model || base.model
                ? { model: step.subagent?.model ?? base.model }
                : {}),
            ...(step.subagent?.reasoning || base.reasoning
                ? { reasoning: step.subagent?.reasoning ?? base.reasoning }
                : {}),
        };
    }
    if (step.phase === "end") {
        const subRes =
            base.tool === "delegate_subtask" || step.tool === "delegate_subtask"
                ? step.result?.result ?? step.result
                : null;
        return {
            ...base,
            eventId: step.eventId,
            result: step.result ?? null,
            durationMs:
                subRes?.durationMs ??
                (base.startedAt && step.receivedAt
                    ? Math.max(0, step.receivedAt - base.startedAt)
                    : base.durationMs),
            ...(subRes?.model || base.model
                ? { model: subRes?.model ?? base.model }
                : {}),
            ...(subRes?.reasoning || base.reasoning
                ? { reasoning: subRes?.reasoning ?? base.reasoning }
                : {}),
            status: resultStatus(step.result),
            error: step.result?.error ?? (step.result?.ok === false ? base.error : ""),
        };
    }
    // phase === "error"
    return {
        ...base,
        eventId: step.eventId,
        error: step.error ?? "",
        durationMs:
            base.startedAt && step.receivedAt
                ? Math.max(0, step.receivedAt - base.startedAt)
                : base.durationMs,
        status: step.cancelled ? "cancelled" : "error",
    };
};

/**
 * 流式步骤：把同一次调用的 tool / tool_delta 事件合成一条 trace，
 * 位置取这次调用第一次出现的位置，避免卡片在时间线上跳动。
 *
 * <p>配对键与 {@link mergeToolTraces} 同一套（invocationId，缺失时回退工具名）：
 * 并行批次里同一步的两个同名工具各有各的身份，按工具名配对会让它们的入参和输出互相串。</p>
 */
export const mergeLiveTraces = (steps = []) => {
    const merged = [];
    const openByKey = new Map();

    steps.forEach((step, index) => {
        if (step?.type !== "tool" && step?.type !== "tool_delta") {
            merged.push(step);
            return;
        }
        const tool = step.tool || "";
        if (INTERNAL_TOOLS.has(tool)) return;
        const key = traceKey(step.invocationId, tool);
        if (IMAGE_TOOLS.has(tool)) {
            merged.push(step);
            return;
        }
        if (ARTIFACT_TOOLS.has(tool)) {
            // 同上：成功交付不留轨迹卡，失败才留，且不必等 tool_call 先建卡。
            if (
                step.phase === "error" ||
                (step.phase === "end" && resultStatus(step.result) !== "done")
            ) {
                merged.push(
                    applyLiveStep(
                        traceEntry(
                            `live-trace-${index}`,
                            tool,
                            step.invocationId,
                        ),
                        step,
                    ),
                );
            }
            return;
        }
        const slot = openByKey.get(key);
        if (slot == null) {
            openByKey.set(key, merged.length);
            merged.push(
                applyLiveStep(
                    traceEntry(`live-trace-${index}`, tool, step.invocationId),
                    step,
                ),
            );
        } else {
            merged[slot] = applyLiveStep(merged[slot], step);
        }
        // 收口后立刻让出槽位：同一轮里同一次调用被收口后，后面对同名工具的调用是另一件事，
        // 槽位不释放就会把它的入参和输出折叠进这张卡里（见 mergeToolTraces 的同款处理）。
        if ((step.phase === "end" || step.phase === "error") && !(tool === "run_python" && step.invocationId)) {
            openByKey.delete(key);
        }
    });

    return merged;
};

/** 详情里展示的载荷文本：对象转缩进 JSON，字符串原样，过长截断。 */
export const formatTracePayload = (value, maxChars = 4000) => {
    if (value == null || value === "") return "";
    const text =
        typeof value === "string" ? value : JSON.stringify(value, null, 2);
    if (text.length <= maxChars) return text;
    return `${text.slice(0, maxChars)}\n…（已截断，共 ${text.length} 字符）`;
};
