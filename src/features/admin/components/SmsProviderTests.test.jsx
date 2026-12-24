import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SmsProviderTests from "./SmsProviderTests";

vi.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key, opts) => (opts ? `${key}:${JSON.stringify(opts)}` : key),
    }),
}));

const testSmsProviderMock = vi.fn();
vi.mock("../services/adminService", () => ({
    adminService: {
        testSmsProvider: (...args) => testSmsProviderMock(...args),
    },
}));

describe("SmsProviderTests", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    const fields = [
        { key: "HERO_SMS_ENABLED", value: "true" },
        { key: "BEE_SMS_ENABLED", value: "false" },
    ];

    it("probes the selected provider and renders the upstream USD balance", async () => {
        testSmsProviderMock.mockResolvedValue({ provider: "bee", ok: true, balanceUsd: 56.32 });
        render(<SmsProviderTests fields={fields} />);

        const buttons = screen.getAllByRole("button", { name: "smsProviderTests.testButton" });
        fireEvent.click(buttons[1]);

        await waitFor(() => {
            expect(testSmsProviderMock).toHaveBeenCalledWith("bee", expect.objectContaining({ _silent: true }));
        });
        expect(await screen.findByRole("status")).toHaveTextContent('"balance":"56.32"');
    });

    it("renders failure message when provider test fails and respects disabled state", async () => {
        testSmsProviderMock.mockResolvedValue({ provider: "herosms", ok: false, message: "not configured" });
        const { rerender } = render(<SmsProviderTests fields={fields} />);

        const firstButton = screen.getAllByRole("button", { name: "smsProviderTests.testButton" })[0];
        fireEvent.click(firstButton);
        expect(await screen.findByRole("alert")).toHaveTextContent("not configured");

        rerender(<SmsProviderTests fields={fields} disabled />);
        expect(screen.getAllByRole("button", { name: "smsProviderTests.testButton" })[0]).toBeDisabled();
    });
});
