import { MemoryRouter } from "react-router-dom";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createInstance } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { File as NativeFile } from "node:buffer";
import { webcrypto } from "node:crypto";
import JSZip from "jszip";
import en from "@/locales/en";
import zh from "@/locales/zh";
import { cursorThemeService } from "../services/cursorThemeService";
import AdminCursorThemesPage from "./AdminCursorThemesPage";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
const cover = vi.hoisted(() => ({ prepare: vi.fn(), generate: vi.fn() }));
vi.mock("@shared/hooks/useToast", () => ({ useToast: () => toast }));
vi.mock("../utils/cursorCover", async (importOriginal) => ({ ...await importOriginal(), prepareCursorCover: cover.prepare, generateCursorCover: cover.generate }));
const row = { id: "cat", title: "Milk Cat", description: "", author: "", version: "1.0.0", packageUrl: "https://example.test/cat.zip", packageSha256: "a".repeat(64), previewUrl: "", animated: true, enabled: true, sortOrder: 2, revision: 3 };

async function mount(overrides = {}) {
    vi.spyOn(cursorThemeService, "list").mockResolvedValue({ records: [{ ...row, ...overrides }] });
    const i18n = createInstance();
    await i18n.use(initReactI18next).init({ lng: "en", resources: { en: { translation: en }, zh: { translation: zh } }, interpolation: { escapeValue: false } });
    const view = render(<I18nextProvider i18n={i18n}><MemoryRouter><AdminCursorThemesPage /></MemoryRouter></I18nextProvider>);
    await screen.findByRole("button", { name: en.cursorThemes.edit });
    fireEvent.click(screen.getByRole("button", { name: en.cursorThemes.edit }));
    return { ...view, i18n };
}

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); vi.unstubAllGlobals(); });
beforeEach(() => {
    cover.prepare.mockImplementation(async (file) => file);
    cover.generate.mockImplementation(async () => new NativeFile([new Uint8Array([137, 80, 78, 71])], "cursor-cover.png", { type: "image/png" }));
});

function prepareZipEnvironment() {
    const BrowserURL = URL;
    vi.stubGlobal("URL", class extends BrowserURL {
        static createObjectURL = vi.fn(() => "blob:cursor-preview");
        static revokeObjectURL = vi.fn();
    });
    vi.stubGlobal("crypto", webcrypto);
    vi.stubGlobal("File", NativeFile);
}
function staticCursor() {
    const bytes = new Uint8Array(22 + 40 + 32 * 32 * 4 + 4 * 32);
    const view = new DataView(bytes.buffer);
    view.setUint16(2, 2, true); view.setUint16(4, 1, true);
    bytes[6] = 32; bytes[7] = 32;
    view.setUint16(10, 3, true); view.setUint16(12, 5, true);
    view.setUint32(14, bytes.length - 22, true); view.setUint32(18, 22, true);
    view.setUint32(22, 40, true); view.setInt32(26, 32, true); view.setInt32(30, 64, true);
    view.setUint16(34, 1, true); view.setUint16(36, 32, true);
    return bytes;
}

it("preserves the revision, publication flag and numeric order while preventing duplicate saves", async () => {
    let finish;
    const save = vi.spyOn(cursorThemeService, "save").mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    await mount();
    expect(screen.getByLabelText(en.cursorThemes.id)).toHaveAttribute("readonly");
    fireEvent.change(screen.getByLabelText(en.cursorThemes.titleField), { target: { value: "New cat" } });
    fireEvent.change(screen.getByLabelText(en.cursorThemes.sortOrder), { target: { value: "12" } });
    fireEvent.click(screen.getByLabelText(en.cursorThemes.enabled));
    const form = document.getElementById("cursor-theme-form"); fireEvent.submit(form); fireEvent.submit(form);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0][0]).toMatchObject({ id: "cat", title: "New cat", sortOrder: 12, revision: 3, enabled: false });
    await act(async () => finish({}));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(toast.success).toHaveBeenCalledWith(en.cursorThemes.saved);
});

it("retains a failed draft and allows retry", async () => {
    const save = vi.spyOn(cursorThemeService, "save").mockRejectedValue(new Error("Revision conflict"));
    await mount(); fireEvent.change(screen.getByLabelText(en.cursorThemes.titleField), { target: { value: "Unsaved cat" } });
    fireEvent.submit(document.getElementById("cursor-theme-form"));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Revision conflict"));
    expect(screen.getByLabelText(en.cursorThemes.titleField)).toHaveValue("Unsaved cat");
    expect(screen.getByRole("button", { name: en.common.save })).not.toBeDisabled();
    fireEvent.submit(document.getElementById("cursor-theme-form"));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
});

it("preserves drafts on language changes and ignores late saves after unmount", async () => {
    let finish;
    const save = vi.spyOn(cursorThemeService, "save").mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const view = await mount();
    fireEvent.change(screen.getByLabelText(en.cursorThemes.titleField), { target: { value: "My draft" } });
    await act(async () => view.i18n.changeLanguage("zh"));
    expect(screen.getByLabelText(zh.cursorThemes.titleField)).toHaveValue("My draft");
    fireEvent.submit(document.getElementById("cursor-theme-form"));
    const signal = save.mock.calls[0][1].signal; view.unmount();
    expect(signal.aborted).toBe(true);
    await act(async () => finish({}));
    expect(toast.success).not.toHaveBeenCalled();
});

it("uploads a normalized ordinary ZIP and hashes those exact bytes while preserving the existing theme ID", async () => {
    prepareZipEnvironment();
    const upload = vi.spyOn(cursorThemeService, "uploadMultipart").mockImplementation(async (file) => ({ url: file.type === "application/zip" ? "https://example.test/normalized.zip" : "https://example.test/generated.png" }));
    await mount();
    const original = staticCursor();
    const bytes = await new JSZip().file("草莓奶团猫/arrow.cur", original).file("草莓奶团猫/一键安装.bat", "ignored").generateAsync({ type: "uint8array" });
    fireEvent.change(document.querySelector('#cursor-theme-form input[type="file"]'), { target: { files: [new File([bytes], "strawberry-cat.zip")] } });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(en.cursorThemes.uploaded));
    expect(upload).toHaveBeenCalledTimes(2);
    const [file, config] = upload.mock.calls[0];
    const publishedBytes = await file.arrayBuffer();
    const published = await JSZip.loadAsync(publishedBytes);
    expect(Object.keys(published.files)).toEqual(["cursors/Arrow.cur", "manifest.json"]);
    const manifest = JSON.parse(await published.file("manifest.json").async("string"));
    expect(manifest.id).toBe("cat");
    expect(await published.file(manifest.cursors.Arrow).async("uint8array")).toEqual(original);
    const hash = Array.from(new Uint8Array(await webcrypto.subtle.digest("SHA-256", publishedBytes)), (byte) => byte.toString(16).padStart(2, "0")).join("");
    expect(config.sha256).toBe(hash);
    expect(screen.getByLabelText(en.cursorThemes.packageSha256)).toHaveValue(hash);
    expect(screen.getByLabelText(en.cursorThemes.packageUrl)).toHaveValue("https://example.test/normalized.zip");
    expect(screen.getByRole("button", { name: en.cursorThemes.role_Arrow })).toBeInTheDocument();
    expect(cover.generate).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("img", { name: en.cursorThemes.coverPreview })).toHaveAttribute("src", "https://example.test/generated.png");
});

it("shows the specific ZIP failure and keeps the draft without starting an upload", async () => {
    prepareZipEnvironment();
    const upload = vi.spyOn(cursorThemeService, "uploadMultipart");
    await mount();
    fireEvent.change(document.querySelector('#cursor-theme-form input[type="file"]'), { target: { files: [new File(["broken zip"], "broken.zip")] } });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(en.cursorThemes.packageZipUnreadable));
    expect(upload).not.toHaveBeenCalled();
    expect(screen.getByLabelText(en.cursorThemes.titleField)).toHaveValue(row.title);
    expect(screen.getByRole("button", { name: en.common.save })).not.toBeDisabled();
});

it("automatically uploads every theme in one collection, creates independent covers and saves unpublished entries", async () => {
    prepareZipEnvironment();
    let asset = 0;
    const upload = vi.spyOn(cursorThemeService, "uploadMultipart").mockImplementation(async () => ({ url: `https://example.test/asset-${++asset}` }));
    const save = vi.spyOn(cursorThemeService, "save").mockResolvedValue({});
    const view = await mount({ previewUrl: "https://example.test/cover.png" });
    const names = ["cat", "dog", "bear", "capybara", "rabbit"];
    const zip = new JSZip();
    const cursors = names.map((name, i) => { const cursor = staticCursor(); cursor[62] = i + 1; zip.file(`${name}/arrow.cur`, cursor); return cursor; });
    const bytes = await zip.generateAsync({ type: "uint8array" });
    fireEvent.change(screen.getByLabelText(en.cursorThemes.packagePickFile), { target: { files: [new File([bytes], "collection.zip")] } });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(view.i18n.t("cursorThemes.collectionCompleted", { created: 5, skipped: 0 })));
    expect(save).toHaveBeenCalledTimes(5); expect(upload).toHaveBeenCalledTimes(10);
    expect(cover.generate).toHaveBeenCalledTimes(5);
    const payloads = save.mock.calls.map(([payload]) => payload);
    expect(new Set(payloads.map((payload) => payload.id)).size).toBe(5);
    expect(new Set(payloads.map((payload) => payload.previewUrl)).size).toBe(5);
    for (let i = 0; i < names.length; i += 1) {
        expect(payloads[i]).toMatchObject({ title: names[i], enabled: false });
        expect(payloads[i]).not.toHaveProperty("revision"); expect(payloads[i].id).not.toBe(row.id);
        expect(payloads[i].previewUrl).not.toBe("https://example.test/cover.png");
        const published = await JSZip.loadAsync(await upload.mock.calls[i * 2][0].arrayBuffer());
        expect(await published.file("cursors/Arrow.cur").async("uint8array")).toEqual(cursors[i]);
        expect(JSON.parse(await published.file("manifest.json").async("string")).id).toBe(payloads[i].id);
    }
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(toast.error).not.toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(5);
});

it("cancels collection selection without changing the existing draft or uploading", async () => {
    prepareZipEnvironment();
    const upload = vi.spyOn(cursorThemeService, "uploadMultipart");
    await mount();
    fireEvent.change(screen.getByLabelText(en.cursorThemes.titleField), { target: { value: "Keep my title" } });
    const bytes = await new JSZip().file("cat/arrow-red.cur", staticCursor()).file("cat/arrow-blue.cur", staticCursor()).file("dog/arrow.cur", staticCursor()).generateAsync({ type: "uint8array" });
    fireEvent.change(screen.getByLabelText(en.cursorThemes.packagePickFile), { target: { files: [new File([bytes], "collection.zip")] } });
    await screen.findByRole("button", { name: en.cursorThemes.collectionImportAll.replace("{{count}}", "2") });
    fireEvent.click(screen.getByRole("button", { name: en.common.cancel }));
    expect(screen.getByLabelText(en.cursorThemes.titleField)).toHaveValue("Keep my title");
    expect(screen.getByLabelText(en.cursorThemes.packageUrl)).toHaveValue(row.packageUrl);
    expect(upload).not.toHaveBeenCalled();
});

it("retries only failed collection saves, reuses uploaded files and blocks duplicate retries", async () => {
    prepareZipEnvironment();
    const upload = vi.spyOn(cursorThemeService, "uploadMultipart").mockResolvedValue({ url: "https://example.test/asset" });
    const save = vi.spyOn(cursorThemeService, "save").mockResolvedValueOnce({}).mockRejectedValueOnce(new Error("Save interrupted")).mockResolvedValue({});
    const view = await mount();
    const bytes = await new JSZip().file("cat/arrow.cur", staticCursor()).file("dog/arrow.cur", staticCursor()).generateAsync({ type: "uint8array" });
    fireEvent.change(screen.getByLabelText(en.cursorThemes.packagePickFile), { target: { files: [new File([bytes], "collection.zip")] } });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(view.i18n.t("cursorThemes.collectionPartial", { done: 1, total: 2 })));
    expect(save).toHaveBeenCalledTimes(2); expect(upload).toHaveBeenCalledTimes(4);
    expect(screen.getByText("Save interrupted")).toBeInTheDocument();
    const form = document.getElementById("cursor-collection-import"); fireEvent.submit(form); fireEvent.submit(form);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(view.i18n.t("cursorThemes.collectionCompleted", { created: 2, skipped: 0 })));
    expect(save).toHaveBeenCalledTimes(3); expect(upload).toHaveBeenCalledTimes(4);
    expect(save.mock.calls[2][0]).toEqual(save.mock.calls[1][0]);
    expect(cover.generate).toHaveBeenCalledTimes(2);
});

it("skips every existing theme when the same collection is imported again", async () => {
    prepareZipEnvironment();
    const upload = vi.spyOn(cursorThemeService, "uploadMultipart").mockResolvedValue({ url: "https://example.test/asset" });
    const saved = [];
    const save = vi.spyOn(cursorThemeService, "save").mockImplementation(async (payload) => { saved.push({ ...payload, revision: 1 }); return payload; });
    const view = await mount();
    cursorThemeService.list.mockImplementation(async () => ({ records: [row, ...saved] }));
    const bytes = await new JSZip().file("cat/arrow.cur", staticCursor()).file("dog/arrow.cur", staticCursor()).generateAsync({ type: "uint8array" });
    const file = new File([bytes], "collection.zip");
    fireEvent.change(screen.getByLabelText(en.cursorThemes.packagePickFile), { target: { files: [file] } });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(view.i18n.t("cursorThemes.collectionCompleted", { created: 2, skipped: 0 })));
    fireEvent.click(screen.getAllByRole("button", { name: en.cursorThemes.edit })[0]);
    fireEvent.change(screen.getByLabelText(en.cursorThemes.packagePickFile), { target: { files: [file] } });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(view.i18n.t("cursorThemes.collectionCompleted", { created: 0, skipped: 2 })));
    expect(save).toHaveBeenCalledTimes(2); expect(upload).toHaveBeenCalledTimes(4);
});

it("imports all themes after resolving a conflicting role, and preserves that choice when switching languages", async () => {
    prepareZipEnvironment();
    const upload = vi.spyOn(cursorThemeService, "uploadMultipart").mockResolvedValue({ url: "https://example.test/asset" });
    const save = vi.spyOn(cursorThemeService, "save").mockResolvedValue({});
    const view = await mount();
    const bytes = await new JSZip().file("cat/arrow-red.cur", staticCursor()).file("cat/arrow-blue.cur", staticCursor()).file("dog/arrow.cur", staticCursor()).generateAsync({ type: "uint8array" });
    fireEvent.change(screen.getByLabelText(en.cursorThemes.packagePickFile), { target: { files: [new File([bytes], "collection.zip")] } });
    const role = await screen.findByLabelText(en.cursorThemes.role_Arrow);
    expect(upload).not.toHaveBeenCalled(); expect(save).not.toHaveBeenCalled();
    fireEvent.change(role, { target: { value: "cat/arrow-red.cur" } });
    await act(async () => view.i18n.changeLanguage("zh"));
    expect(screen.getByLabelText(zh.cursorThemes.role_Arrow)).toHaveValue("cat/arrow-red.cur");
    const form = document.getElementById("cursor-collection-import"); fireEvent.submit(form); fireEvent.submit(form);
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(upload).toHaveBeenCalledTimes(4);
});

it("continues other themes after a cover failure and reuses that theme's uploaded package on retry", async () => {
    prepareZipEnvironment();
    cover.generate.mockRejectedValueOnce(new Error("Cover failed"));
    const upload = vi.spyOn(cursorThemeService, "uploadMultipart").mockResolvedValue({ url: "https://example.test/asset" });
    const save = vi.spyOn(cursorThemeService, "save").mockResolvedValue({});
    const view = await mount();
    const bytes = await new JSZip().file("cat/arrow.cur", staticCursor()).file("dog/arrow.cur", staticCursor()).generateAsync({ type: "uint8array" });
    fireEvent.change(screen.getByLabelText(en.cursorThemes.packagePickFile), { target: { files: [new File([bytes], "collection.zip")] } });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(view.i18n.t("cursorThemes.collectionPartial", { done: 1, total: 2 })));
    expect(save).toHaveBeenCalledTimes(1); expect(upload).toHaveBeenCalledTimes(3);
    fireEvent.submit(document.getElementById("cursor-collection-import"));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(upload).toHaveBeenCalledTimes(4);
    expect(upload.mock.calls.filter(([file]) => file.type === "application/zip")).toHaveLength(2);
});

it("silently retains a cancelled collection item for retry and continues other themes", async () => {
    prepareZipEnvironment();
    const upload = vi.spyOn(cursorThemeService, "uploadMultipart").mockRejectedValueOnce(Object.assign(new Error("Request cancelled"), { code: "ERR_CANCELED" })).mockResolvedValue({ url: "https://example.test/asset" });
    const save = vi.spyOn(cursorThemeService, "save").mockResolvedValue({});
    await mount();
    const bytes = await new JSZip().file("cat/arrow.cur", staticCursor()).file("dog/arrow.cur", staticCursor()).generateAsync({ type: "uint8array" });
    fireEvent.change(screen.getByLabelText(en.cursorThemes.packagePickFile), { target: { files: [new File([bytes], "collection.zip")] } });
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole("button", { name: en.cursorThemes.collectionImportAll.replace("{{count}}", "2") })).not.toBeDisabled());
    expect(screen.getByText(en.cursorThemes.collectionStatus_ready)).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled(); expect(toast.success).not.toHaveBeenCalled();
    expect(screen.queryByText("Request cancelled")).toBeNull();
    fireEvent.submit(document.getElementById("cursor-collection-import"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(save).toHaveBeenCalledTimes(2); expect(upload).toHaveBeenCalledTimes(5);
});

it("stops the remaining collection work when the page unmounts", async () => {
    prepareZipEnvironment();
    let finish;
    const upload = vi.spyOn(cursorThemeService, "uploadMultipart").mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const save = vi.spyOn(cursorThemeService, "save");
    const view = await mount();
    const bytes = await new JSZip().file("cat/arrow.cur", staticCursor()).file("dog/arrow.cur", staticCursor()).generateAsync({ type: "uint8array" });
    fireEvent.change(screen.getByLabelText(en.cursorThemes.packagePickFile), { target: { files: [new File([bytes], "collection.zip")] } });
    await waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: en.common.cancel })).toBeDisabled();
    const signal = upload.mock.calls[0][1].signal; view.unmount();
    expect(signal.aborted).toBe(true);
    await act(async () => finish({ url: "https://example.test/late.zip" }));
    expect(upload).toHaveBeenCalledTimes(1); expect(save).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled(); expect(toast.error).not.toHaveBeenCalled();
});

it("requires a role variant and retains the choice for a failed upload retry", async () => {
    prepareZipEnvironment();
    const upload = vi.spyOn(cursorThemeService, "uploadMultipart").mockRejectedValueOnce(new Error("Upload interrupted")).mockResolvedValue({ url: "https://example.test/selected.zip" });
    await mount({ previewUrl: "https://example.test/cover.png" });
    const bytes = await new JSZip().file("cat/arrow-red.cur", staticCursor()).file("cat/arrow-blue.cur", staticCursor()).generateAsync({ type: "uint8array" });
    fireEvent.change(screen.getByLabelText(en.cursorThemes.packagePickFile), { target: { files: [new File([bytes], "variants.zip")] } });
    const select = await screen.findByLabelText(en.cursorThemes.role_Arrow);
    expect(select).toHaveValue("");
    fireEvent.submit(document.getElementById("cursor-package-selection"));
    expect(upload).not.toHaveBeenCalled();
    fireEvent.change(select, { target: { value: "cat/arrow-red.cur" } });
    fireEvent.submit(document.getElementById("cursor-package-selection"));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Upload interrupted"));
    expect(select).toHaveValue("cat/arrow-red.cur");
    fireEvent.submit(document.getElementById("cursor-package-selection"));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(en.cursorThemes.uploaded));
    expect(upload).toHaveBeenCalledTimes(2);
});

it("uses collection selection for local previews without uploading or replacing the package", async () => {
    prepareZipEnvironment();
    const upload = vi.spyOn(cursorThemeService, "uploadMultipart");
    await mount();
    const bytes = await new JSZip().file("cat/arrow.cur", staticCursor()).file("dog/arrow.cur", staticCursor()).generateAsync({ type: "uint8array" });
    fireEvent.change(document.querySelectorAll('#cursor-theme-form input[accept=".zip"]')[1], { target: { files: [new File([bytes], "collection.zip")] } });
    await screen.findByRole("button", { name: en.cursorThemes.selectionConfirm });
    fireEvent.submit(document.getElementById("cursor-package-selection"));
    await screen.findByRole("button", { name: en.cursorThemes.role_Arrow });
    expect(upload).not.toHaveBeenCalled();
    expect(screen.getByLabelText(en.cursorThemes.packageUrl)).toHaveValue(row.packageUrl);
});

it("loads local ZIP previews without a manifest and discards late remote previews after the dialog closes", async () => {
    prepareZipEnvironment();
    let finish;
    const download = vi.spyOn(cursorThemeService, "downloadPackage").mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    await mount();
    const bytes = await new JSZip().file("中文目录/arrow.cur", staticCursor()).generateAsync({ type: "uint8array" });
    fireEvent.change(document.querySelectorAll('#cursor-theme-form input[accept=".zip"]')[1], { target: { files: [new File([bytes], "cat.zip")] } });
    await screen.findByRole("button", { name: en.cursorThemes.role_Arrow });
    fireEvent.click(screen.getByRole("button", { name: en.cursorThemes.hotspotLoadRemote }));
    expect(download).toHaveBeenCalledWith(row.packageUrl, expect.objectContaining({ signal: expect.any(AbortSignal), themeId: row.id }));
    fireEvent.click(screen.getByRole("button", { name: en.common.cancel }));
    expect(download.mock.calls[0][1].signal.aborted).toBe(true);
    await act(async () => finish(bytes));
    expect(toast.error).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:cursor-preview");
});

it("shows image controls and keeps URLs and hashes in collapsed read-only technical details", async () => {
    await mount({ previewUrl: "https://example.test/my-cover.png" });
    const details = document.querySelector("details");
    expect(details.open).toBe(false);
    expect(details).toHaveTextContent(en.cursorThemes.technicalDetails);
    expect(screen.getByLabelText(en.cursorThemes.packageUrl)).toHaveAttribute("readonly");
    expect(screen.getByLabelText(en.cursorThemes.packageSha256)).toHaveAttribute("readonly");
    expect(screen.getByRole("img", { name: en.cursorThemes.coverPreview })).toHaveAttribute("src", "https://example.test/my-cover.png");
    expect(screen.getByRole("button", { name: en.cursorThemes.coverReplace })).toBeInTheDocument();
});

it("uploads a custom cover, blocks duplicate actions, and saves its reference without changing the cursor package", async () => {
    prepareZipEnvironment();
    let finish;
    const upload = vi.spyOn(cursorThemeService, "uploadMultipart").mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const save = vi.spyOn(cursorThemeService, "save").mockResolvedValue({});
    await mount({ previewUrl: "https://example.test/old.png" });
    const image = new File(["image"], "my-cover.png", { type: "image/png" });
    const picker = screen.getByLabelText(en.cursorThemes.coverPickFile);
    fireEvent.change(picker, { target: { files: [image] } });
    fireEvent.change(picker, { target: { files: [image] } });
    await waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: en.common.save })).toBeDisabled();
    fireEvent.submit(document.getElementById("cursor-theme-form"));
    expect(save).not.toHaveBeenCalled();
    await act(async () => finish({ url: "https://example.test/new.png" }));
    expect(screen.getByRole("img", { name: en.cursorThemes.coverPreview })).toHaveAttribute("src", "https://example.test/new.png");
    fireEvent.submit(document.getElementById("cursor-theme-form"));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save.mock.calls[0][0]).toMatchObject({ previewUrl: "https://example.test/new.png", packageUrl: row.packageUrl, packageSha256: row.packageSha256 });
});

it("keeps the previous cover after a failed upload, permits retry and allows cover removal", async () => {
    prepareZipEnvironment();
    const upload = vi.spyOn(cursorThemeService, "uploadMultipart").mockRejectedValueOnce(new Error("Image upload failed")).mockResolvedValueOnce({ url: "https://example.test/retry.png" });
    const save = vi.spyOn(cursorThemeService, "save").mockResolvedValue({});
    await mount({ previewUrl: "https://example.test/original.png" });
    const image = new File(["image"], "cover.png");
    fireEvent.change(screen.getByLabelText(en.cursorThemes.coverPickFile), { target: { files: [image] } });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Image upload failed"));
    expect(screen.getByRole("img", { name: en.cursorThemes.coverPreview })).toHaveAttribute("src", "https://example.test/original.png");
    fireEvent.change(screen.getByLabelText(en.cursorThemes.coverPickFile), { target: { files: [image] } });
    await waitFor(() => expect(upload).toHaveBeenCalledTimes(2));
    await screen.findByRole("img", { name: en.cursorThemes.coverPreview });
    await waitFor(() => expect(screen.getByRole("button", { name: en.common.save })).not.toBeDisabled());
    fireEvent.click(screen.getByRole("button", { name: en.cursorThemes.coverRemove }));
    expect(screen.queryByRole("img", { name: en.cursorThemes.coverPreview })).toBeNull();
    fireEvent.submit(document.getElementById("cursor-theme-form"));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save.mock.calls[0][0]).toMatchObject({ previewUrl: "", packageUrl: row.packageUrl });
});

it("preserves a custom cover when replacing the cursor ZIP", async () => {
    prepareZipEnvironment();
    const upload = vi.spyOn(cursorThemeService, "uploadMultipart").mockResolvedValue({ url: "https://example.test/replaced.zip" });
    await mount({ previewUrl: "https://example.test/custom.png" });
    const bytes = await new JSZip().file("arrow.cur", staticCursor()).generateAsync({ type: "uint8array" });
    fireEvent.change(screen.getByLabelText(en.cursorThemes.packagePickFile), { target: { files: [new File([bytes], "new.zip")] } });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(en.cursorThemes.uploaded));
    expect(upload).toHaveBeenCalledTimes(1);
    expect(cover.generate).not.toHaveBeenCalled();
    expect(screen.getByRole("img", { name: en.cursorThemes.coverPreview })).toHaveAttribute("src", "https://example.test/custom.png");
});

it("generates a cover for an existing server theme and keeps a valid uploaded package if automatic generation fails", async () => {
    prepareZipEnvironment();
    const bytes = await new JSZip().file("arrow.cur", staticCursor()).generateAsync({ type: "uint8array" });
    const download = vi.spyOn(cursorThemeService, "downloadPackage").mockResolvedValue(bytes);
    const upload = vi.spyOn(cursorThemeService, "uploadMultipart").mockImplementation(async (file) => ({ url: file.type === "image/png" ? "https://example.test/from-cursor.png" : "https://example.test/kept.zip" }));
    await mount();
    fireEvent.click(screen.getByRole("button", { name: en.cursorThemes.coverGenerate }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(en.cursorThemes.coverUpdated));
    expect(download).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("img", { name: en.cursorThemes.coverPreview })).toHaveAttribute("src", "https://example.test/from-cursor.png");
    fireEvent.click(screen.getByRole("button", { name: en.cursorThemes.coverRemove }));
    cover.generate.mockRejectedValueOnce(new Error("Canvas failed"));
    fireEvent.change(screen.getByLabelText(en.cursorThemes.packagePickFile), { target: { files: [new File([bytes], "new.zip")] } });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(en.cursorThemes.coverAutoFailed));
    expect(screen.getByLabelText(en.cursorThemes.packageUrl)).toHaveValue("https://example.test/kept.zip");
    expect(upload).toHaveBeenCalledTimes(2);
});
