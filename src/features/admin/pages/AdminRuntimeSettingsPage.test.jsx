import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createInstance } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { afterEach, expect, it, vi } from "vitest";
import en from "@/locales/en";
import zh from "@/locales/zh";
import { adminService } from "../services/adminService";
import ServiceSettingsForm from "../components/ServiceSettingsForm";
import { MemoryRouter } from "react-router-dom";
const settings = { enabled: true, encryptionReady: true, revision: 3, fields: [
    { key: "STORAGE_SERVICE_TOKEN", type: "secret", configured: true, maskedValue: "envi••••cret", value: "", source: "environment" },
    { key: "RECITATION_MAX_AUDIO_BYTES", type: "integer", configured: true, value: "2000000", source: "environment", min: 0, max: 1000000000 },
] };
async function mount() {
    const i18n = createInstance();
    await i18n.use(initReactI18next).init({ lng: "en", resources: { en: { translation: en }, zh: { translation: zh } }, interpolation: { escapeValue: false } });
    render(<I18nextProvider i18n={i18n}><MemoryRouter><ServiceSettingsForm owner="core" section="runtime" /></MemoryRouter></I18nextProvider>);
    await screen.findByLabelText(en.admin.runtimeFields.RECITATION_MAX_AUDIO_BYTES);
    return i18n;
}
afterEach(() => vi.restoreAllMocks());
it("loads once, preserves secrets, submits only edited fields and blocks duplicate saves", async () => {
    const get = vi.spyOn(adminService, "getServiceSettings").mockResolvedValue(settings);
    let resolve;
    const save = vi.spyOn(adminService, "saveServiceSettings").mockImplementation(() => new Promise(done => { resolve = done; }));
    const i18n = await mount();
    expect(get).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText(en.admin.runtimeFields.STORAGE_SERVICE_TOKEN)).toHaveValue("");
    expect(screen.getByText("envi••••cret")).toBeInTheDocument();
    await act(() => i18n.changeLanguage("zh"));
    expect(get).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByLabelText(zh.admin.runtimeFields.RECITATION_MAX_AUDIO_BYTES), { target: { value: "9000" } });
    const button = screen.getByRole("button", { name: zh.admin.runtime.save });
    fireEvent.submit(button.closest("form"));
    fireEvent.submit(button.closest("form"));
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0][2]).toEqual({ revision: 3, values: { RECITATION_MAX_AUDIO_BYTES: "9000" }, reset: [] });
    await act(() => resolve(settings));
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("button", { name: zh.admin.runtime.save })).toBeDisabled();
});
it("clears a secret explicitly and retains input after a revision conflict", async () => {
    vi.spyOn(adminService, "getServiceSettings").mockResolvedValue(settings);
    const save = vi.spyOn(adminService, "saveServiceSettings").mockRejectedValue({ response: { status: 409 } });
    await mount();
    fireEvent.click(screen.getByRole("button", { name: en.admin.runtime.clearSecret }));
    fireEvent.click(screen.getByRole("button", { name: en.admin.runtime.save }));
    await screen.findByText(en.admin.runtime.conflict);
    expect(save.mock.calls[0][2]).toEqual({ revision: 3, values: { STORAGE_SERVICE_TOKEN: "" }, reset: [] });
    expect(screen.getByRole("button", { name: en.admin.runtime.save })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: en.admin.runtime.restore }));
    fireEvent.click(screen.getByRole("button", { name: en.admin.runtime.save }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    expect(save.mock.calls[1][2]).toEqual({ revision: 3, values: {}, reset: ["STORAGE_SERVICE_TOKEN"] });
});

it("switches a service storage connection back to global as one saved change", async () => {
    const local = { ...settings, storageConnection: { mode: "local", sharedConfigured: true }, fields: [
        { key: "STORAGE_SERVICE_URL", type: "url", value: "https://custom.example", source: "admin" },
        { ...settings.fields[0], source: "admin" }, settings.fields[1],
    ] };
    vi.spyOn(adminService, "getServiceSettings").mockResolvedValue(local);
    const save = vi.spyOn(adminService, "saveServiceSettings").mockResolvedValue(local);
    await mount();
    fireEvent.click(screen.getByRole("combobox", { name: en.admin.runtime.storageConnectionSource }));
    fireEvent.click(screen.getByRole("option", { name: en.admin.runtime.storageUseShared }));
    expect(screen.queryByLabelText(en.admin.runtimeFields.STORAGE_SERVICE_TOKEN)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: en.admin.runtime.save }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    expect(save.mock.calls[0][2]).toEqual({ revision: 3, values: {}, reset: ["STORAGE_SERVICE_URL", "STORAGE_SERVICE_TOKEN"] });
});

it("requires a separate token when switching from the global storage connection", async () => {
    const shared = { ...settings, storageConnection: { mode: "shared", sharedConfigured: true }, fields: [
        { key: "STORAGE_SERVICE_URL", type: "url", value: "https://shared.example", source: "shared" },
        { ...settings.fields[0], source: "shared" }, settings.fields[1],
    ] };
    vi.spyOn(adminService, "getServiceSettings").mockResolvedValue(shared);
    const save = vi.spyOn(adminService, "saveServiceSettings").mockResolvedValue(shared);
    await mount();
    fireEvent.click(screen.getByRole("combobox", { name: en.admin.runtime.storageConnectionSource }));
    fireEvent.click(screen.getByRole("option", { name: en.admin.runtime.storageUseLocal }));
    expect(screen.getByLabelText(en.admin.runtimeFields.STORAGE_SERVICE_TOKEN)).toHaveValue("");
    fireEvent.change(screen.getByLabelText(en.admin.runtimeFields.STORAGE_SERVICE_URL), { target: { value: "https://other.example" } });
    fireEvent.change(screen.getByLabelText(en.admin.runtimeFields.STORAGE_SERVICE_TOKEN), { target: { value: "new-local-credential" } });
    fireEvent.click(screen.getByRole("button", { name: en.admin.runtime.save }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    expect(save.mock.calls[0][2].values).toEqual({ STORAGE_SERVICE_URL: "https://other.example", STORAGE_SERVICE_TOKEN: "new-local-credential" });
});

it("renders the six Agent execution limits in both languages and saves only changed controls", async () => {
    const values = { AUTO_CONTINUE: true, MAX_SEGMENTS: 8, FAILURE_LIMIT: 2, REVIEW_LIMIT: 3, AUTO_DISCOVERY: true, VISUAL_REVIEW: true };
    const fields = Object.entries(values).map(([suffix, value]) => ({ key: `AGENT_EXEC_${suffix}`, type: typeof value === "boolean" ? "boolean" : "integer", value: String(value), configured: true, source: "environment" }));
    const config = { ...settings, fields };
    vi.spyOn(adminService, "getServiceSettings").mockResolvedValue(config);
    const save = vi.spyOn(adminService, "saveServiceSettings").mockResolvedValue(config);
    const i18n = createInstance();
    await i18n.use(initReactI18next).init({ lng: "en", resources: { en: { translation: en }, zh: { translation: zh } } });
    render(<I18nextProvider i18n={i18n}><MemoryRouter><ServiceSettingsForm owner="agent" section="runtime" /></MemoryRouter></I18nextProvider>);
    for (const { key } of fields) expect(await screen.findByLabelText(en.admin.runtimeFields[key])).toBeInTheDocument();
    await act(() => i18n.changeLanguage("zh"));
    for (const { key } of fields) expect(screen.getByLabelText(zh.admin.runtimeFields[key])).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(zh.admin.runtimeFields.AGENT_EXEC_MAX_SEGMENTS), { target: { value: "3" } });
    fireEvent.click(screen.getByLabelText(zh.admin.runtimeFields.AGENT_EXEC_AUTO_CONTINUE));
    fireEvent.click(screen.getByRole("option", { name: zh.admin.runtime.off }));
    fireEvent.click(screen.getByRole("button", { name: zh.admin.runtime.save }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    expect(save.mock.calls[0].slice(0, 3)).toEqual(["agent", "runtime", { revision: 3, values: { AGENT_EXEC_MAX_SEGMENTS: "3", AGENT_EXEC_AUTO_CONTINUE: "false" }, reset: [] }]);
});
