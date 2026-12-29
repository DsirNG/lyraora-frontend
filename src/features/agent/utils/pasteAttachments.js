export const PASTE_TEXT_THRESHOLD = 10_000;
export const MAX_MESSAGE_LENGTH = 50_000;
export const MAX_ATTACHMENTS = 10;
export const MAX_MESSAGE_BYTES = 512 * 1024;

/** Leave ordinary text to the browser, including undo, selection and IME handling. */
export function pasteAttachments(event, { input, onInputChange, onFilesSelected, onLongPaste }) {
    const clipboard = event.clipboardData;
    if (!clipboard) return;
    let files = Array.from(clipboard.files || []);
    if (!files.length) {
        files = Array.from(clipboard.items || [])
            .filter((item) => item.kind === "file")
            .map((item) => item.getAsFile())
            .filter(Boolean);
    }
    const text = clipboard.getData?.("text/plain") || "";
    const start = event.currentTarget.selectionStart ?? input.length;
    const end = event.currentTarget.selectionEnd ?? start;
    const length = input.length - (end - start) + text.length;
    if (onLongPaste && text && (text.length > PASTE_TEXT_THRESHOLD || length > MAX_MESSAGE_LENGTH)) {
        // Keep the existing prompt (including selected text) and attach only the paste.
        event.preventDefault();
        onLongPaste(text, files, start);
        return;
    }
    if (!files.length) return;
    event.preventDefault();
    if (text) onInputChange(input.slice(0, start) + text + input.slice(end));
    void onFilesSelected(files);
}
