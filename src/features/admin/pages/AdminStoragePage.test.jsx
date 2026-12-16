import { MemoryRouter } from "react-router-dom";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createInstance } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { afterEach, describe, expect, it, vi } from "vitest";
import en from "@/locales/en";
import zh from "@/locales/zh";
import { storageService } from "../services/storageService";
import AdminStoragePage from "./AdminStoragePage";

const toastError = vi.hoisted(() => vi.fn());
vi.mock("@shared/hooks/useToast", () => ({ useToast: () => ({ error: toastError }) }));
const space = { id: "test", name: "Test space", region: "cn-beijing", bucket: "test-bucket", endpoint: "https://oss-cn-beijing.aliyuncs.com", download_endpoint: "https://oss-cn-beijing.aliyuncs.com", hasCredentials: true };
async function mount() {
    vi.spyOn(storageService, "list").mockImplementation(async (resource, params) =>
        resource === "spaces" ? [space] : resource === "files" ? { items: [], total: 0 }
            : resource === "spaces/test/objects" ? {
                directories: params.prefix === "" ? ["legacy/"] : params.prefix === "legacy/" ? ["legacy/2024/"] : [],
                objects: [{ objectKey: params.prefix + "old.pdf", size: 42 }],
            }
                : resource === "credentials" ? [{ id: "ram", name: "Primary RAM", is_default: true }] : []);
    const i18n = createInstance();
    await i18n.use(initReactI18next).init({ lng: "en", resources: { en: { translation: en }, zh: { translation: zh } }, interpolation: { escapeValue: false } });
    const view = render(<I18nextProvider i18n={i18n}><MemoryRouter><AdminStoragePage /></MemoryRouter></I18nextProvider>);
    await screen.findByText("Test space");
    return { ...view, i18n };
}
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("storage center", () => {
    it("navigates to parent directories and the bucket root from OSS breadcrumbs", async () => {
        await mount();
        fireEvent.click(screen.getByRole("tab", { name: "OSS directories" }));
        fireEvent.click(await screen.findByRole("button", { name: "legacy/" }));
        fireEvent.click(await screen.findByRole("button", { name: "legacy/2024/" }));
        await screen.findByText("legacy/2024/old.pdf");
        expect(screen.getByText("2024").getAttribute("aria-current")).toBe("location");
        fireEvent.click(screen.getByRole("button", { name: "legacy" }));
        await screen.findByText("legacy/old.pdf");
        fireEvent.click(screen.getByRole("button", { name: "Test space" }));
        await screen.findByText("old.pdf");
    });
    it("lists historical objects directly from OSS and keeps file records separate", async () => {
        await mount();
        const browser = screen.getByRole("tab", { name: "OSS directories" });
        fireEvent.click(browser);
        await screen.findByText("old.pdf");
        expect(storageService.list).toHaveBeenCalledWith("spaces/test/objects",
            expect.objectContaining({ prefix: "", marker: "" }), expect.anything());
        expect(storageService.list.mock.calls.some(([resource]) => resource === "files")).toBe(false);
        fireEvent.click(screen.getByRole("tab", { name: "File records" }));
        await screen.findByText("No records");
        expect(browser.getAttribute("aria-selected")).toBe("false");
        expect(screen.queryByText("old.pdf")).toBeNull();
    });
    it("links to the cloud credential center and keeps only space credential selection", async () => {
        await mount();
        expect(screen.queryByRole("tab", { name: "RAM credentials" })).toBeNull();
        expect(screen.getByRole("link", { name: "Manage cloud credentials" })).toHaveAttribute("href", "/admin/cloud-credentials");
        fireEvent.click(screen.getByRole("button", { name: "Edit" }));
        expect(screen.queryByLabelText("AccessKey Secret")).toBeNull();
        fireEvent.click(screen.getByRole("combobox"));
        expect(await screen.findByRole("option", { name: "Primary RAM" })).toBeInTheDocument();
    });

    it("releases failed saves and keeps the entered configuration", async () => {
        vi.spyOn(storageService, "save").mockRejectedValue(new Error("offline"));
        await mount();
        fireEvent.click(screen.getByRole("button", { name: "Edit" }));
        fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Keep my draft" } });
        fireEvent.submit(document.getElementById("storage-editor-form"));
        await waitFor(() => expect(screen.getAllByRole("alert").length).toBeGreaterThan(0));
        expect(screen.getByLabelText("Name").value).toBe("Keep my draft");
        expect(screen.getByRole("button", { name: "Save" }).disabled).toBe(false);
    });

    it("changes language without discarding an open configuration draft", async () => {
        const { i18n } = await mount();
        fireEvent.click(screen.getByRole("button", { name: "Edit" }));
        fireEvent.change(screen.getByLabelText("Name"), { target: { value: "My draft" } });
        await act(async () => i18n.changeLanguage("zh"));
        expect(screen.getByLabelText("名称").value).toBe("My draft");
        expect(screen.getByRole("button", { name: "保存" })).toBeTruthy();
    });

    it("cancels an initial request on unmount", async () => {
        const view = await mount();
        const signal = storageService.list.mock.calls[0][2].signal;
        view.unmount();
        expect(signal.aborted).toBe(true);
    });

    it("does not render stale space rows as rules during tab switching", async () => {
        await mount();
        fireEvent.click(screen.getByRole("tab", { name: "Feature rules" }));
        await screen.findByText("No records");
        expect(screen.queryByText("Test space")).toBeNull();
    });

    it("allows creating a local_disk space without OSS credentials", async () => {
        const saveSpy = vi.spyOn(storageService, "save").mockResolvedValue({});
        await mount();
        fireEvent.click(screen.getByRole("button", { name: "Add" }));
        fireEvent.click(screen.getAllByRole("combobox")[0]);
        fireEvent.click(await screen.findByRole("option", { name: "Local server disk" }));
        fireEvent.change(screen.getByLabelText("Space ID"), { target: { value: "local-dxd" } });
        fireEvent.change(screen.getByLabelText("Name"), { target: { value: "DXD Local" } });
        fireEvent.change(screen.getByLabelText("Bucket"), { target: { value: "dxd-media" } });
        fireEvent.change(screen.getByLabelText(en.storage.download_endpoint), { target: { value: "https://api-ppt.dsircity.top" } });
        fireEvent.submit(document.getElementById("storage-editor-form"));
        await waitFor(() => expect(saveSpy).toHaveBeenCalledWith(
            "spaces",
            "local-dxd",
            expect.objectContaining({
                provider: "local_disk",
                name: "DXD Local",
                region: "local",
                bucket: "dxd-media",
                download_endpoint: "https://api-ppt.dsircity.top",
            }),
            expect.anything(),
        ));
    });
});

it("shows a configuration link and toast when storage is unconfigured", async () => {
    storageService.list.mockRestore?.();
    vi.spyOn(storageService, "list").mockRejectedValue({ status: 503, message: "Storage service is not configured" });
    const i18n = createInstance();
    await i18n.use(initReactI18next).init({ lng: "en", resources: { en: { translation: en } } });
    render(<I18nextProvider i18n={i18n}><MemoryRouter><AdminStoragePage /></MemoryRouter></I18nextProvider>);
    await screen.findByText(en.storage.connectionMissing);
    expect(screen.getByRole("link", { name: en.storage.configureGlobal })).toHaveAttribute("href", "/admin/services?view=config&owner=shared");
    expect(screen.getByRole("link", { name: en.storage.configureAdmin })).toHaveAttribute("href", "/admin/services?view=config&owner=agent");
    expect(toastError).toHaveBeenCalledWith(en.storage.connectionMissing);
});
