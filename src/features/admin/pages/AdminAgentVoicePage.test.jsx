import { MemoryRouter } from "react-router-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createInstance } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { afterEach, describe, expect, it, vi } from "vitest";
import en from "@/locales/en";
import zh from "@/locales/zh";
import { ToastProvider } from "@app/providers/ToastProvider";
import { ToastContainer } from "@shared/ui/feedback/Toast";
import { adminService } from "../services/adminService";
import AdminAgentVoicePage from "./AdminAgentVoicePage";

const unconfigured = {
    provider: "azure",
    enabled: false,
    apiKeyConfigured: false,
    apiKeyHint: null,
    region: "eastasia",
    regions: ["eastasia", "southeastasia"],
    defaultVoice: "zh-CN-XiaoxiaoNeural",
    voices: ["zh-CN-XiaoxiaoNeural", "zh-CN-YunxiNeural"],
    monthlyCharBudget: 450000,
    ownerReserveChars: 150000,
    userDailyCharCap: 20000,
    ownerUserIds: [],
    monthUsedChars: 0,
    encryptionReady: true,
    source: "unconfigured",
    updatedAt: null,
};

async function mount() {
    const i18n = createInstance();
    await i18n.use(initReactI18next).init({
        lng: "en",
        resources: { en: { translation: en }, zh: { translation: zh } },
        interpolation: { escapeValue: false },
    });
    return render(
        <I18nextProvider i18n={i18n}>
            <ToastProvider>
                <ToastContainer />
                <MemoryRouter>
                    <AdminAgentVoicePage />
                </MemoryRouter>
            </ToastProvider>
        </I18nextProvider>,
    );
}

afterEach(() => vi.restoreAllMocks());

describe("admin voice reply configuration", () => {
    it("saves a pasted Azure key with enable toggle and clears the input after success", async () => {
        vi.spyOn(adminService, "getAgentVoice").mockResolvedValue(unconfigured);
        const save = vi.spyOn(adminService, "saveAgentVoice").mockResolvedValue({
            ...unconfigured,
            enabled: true,
            apiKeyConfigured: true,
            apiKeyHint: "azur••••1234",
            ownerUserIds: [7],
            source: "admin",
        });
        await mount();
        const keyInput = await screen.findByLabelText("Azure Speech Key");
        fireEvent.change(keyInput, { target: { value: "azure-test-key-1234" } });
        fireEvent.click(screen.getByLabelText("Enable Azure voice replies"));
        fireEvent.change(screen.getByLabelText("Owner User IDs"), {
            target: { value: "7" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Save Settings" }));

        await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
        expect(save.mock.calls[0][0]).toMatchObject({
            enabled: true,
            apiKey: "azure-test-key-1234",
            clearApiKey: false,
            region: "eastasia",
            defaultVoice: "zh-CN-XiaoxiaoNeural",
            monthlyCharBudget: 450000,
            ownerReserveChars: 150000,
            userDailyCharCap: 20000,
            ownerUserIds: [7],
        });
        await waitFor(() =>
            expect(screen.getByLabelText("Azure Speech Key")).toHaveValue(""),
        );
        expect(screen.getByText("azur••••1234")).toBeInTheDocument();
    });

    it("shows masked hint and month usage for a configured key without exposing it", async () => {
        vi.spyOn(adminService, "getAgentVoice").mockResolvedValue({
            ...unconfigured,
            enabled: true,
            apiKeyConfigured: true,
            apiKeyHint: "azur••••1234",
            monthUsedChars: 12345,
            source: "admin",
        });
        await mount();
        expect(await screen.findByText("azur••••1234")).toBeInTheDocument();
        expect(screen.getByLabelText("Azure Speech Key")).toHaveValue("");
        expect(screen.getByText("12,345 / 450,000 characters")).toBeInTheDocument();
        expect(
            screen.getByLabelText("Clear the saved key and disable voice replies"),
        ).toBeInTheDocument();
    });
});
