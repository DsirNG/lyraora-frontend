import { adminService } from "./adminService";

export function parseDiagnosticId(input) {
    const value = input.trim();
    const match = value.match(/^(?:https?:\/\/[^/]+)?\/(?:app|admin\/agent-conversations)\/(\d+)\/?(?:[?#].*)?$/);
    const id = match?.[1] ?? value;
    return /^\d+$/.test(id) && Number.isSafeInteger(Number(id)) && Number(id) > 0
        ? String(Number(id)) : null;
}

export async function exportConversationDiagnostics(id, snapshot, signal) {
    const bundle = {
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        conversation: snapshot.conversation,
        upperIds: snapshot.upperIds,
        redacted: true,
        fieldLimit: snapshot.fieldLimit,
        truncated: Boolean(snapshot.conversation.planTruncated),
        messages: [], invocations: [], events: [],
    };
    let bytes = 0;
    for (const section of ["messages", "invocations", "events"]) {
        let afterId = 0;
        for (let page = 0; ; page++) {
            if (signal.aborted) throw new DOMException("Aborted", "AbortError");
            const result = await adminService.conversationDiagnostics(
                { id, section, afterId, untilId: snapshot.upperIds[section], limit: 50, pageOnly: 1 },
                { signal, _silent: true },
            );
            bytes += new TextEncoder().encode(JSON.stringify(result.records)).byteLength;
            if (bytes > 20 * 1024 * 1024 || page >= 1000) throw new Error("EXPORT_LIMIT");
            bundle[section].push(...result.records);
            bundle.truncated ||= result.records.some(row => Boolean(row.truncated));
            if (result.nextAfterId === null) break;
            if (result.nextAfterId <= afterId) throw new Error("INVALID_CURSOR");
            afterId = result.nextAfterId;
        }
    }
    return bundle;
}
