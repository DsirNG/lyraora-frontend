import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import AdminSystemLogsPage from "./AdminSystemLogsPage";

const mockGetSystemLogs = vi.fn();
const mockClearSystemLogs = vi.fn();
const mockToast = {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
};

vi.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key) => key,
    }),
    initReactI18next: { type: "3rdParty", init: () => {} },
}));

vi.mock("@shared/hooks/useToast", () => ({
    useToast: () => mockToast,
}));

vi.mock("../services/adminService", () => ({
    adminService: {
        getSystemLogs: (...args) => mockGetSystemLogs(...args),
        clearSystemLogs: (...args) => mockClearSystemLogs(...args),
    },
}));

describe("AdminSystemLogsPage", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGetSystemLogs.mockResolvedValue({
            source: "admin",
            sampled: true,
            records: [
                {
                    id: 101,
                    occurredAt: "2026-12-04T05:00:00.000Z",
                    level: "ERROR",
                    service: "core",
                    method: "POST",
                    path: "/api/auth/sms/send",
                    routePattern: "/api/auth/sms/send",
                    status: 500,
                    latencyMs: 412,
                    traceId: "trace-abc-123",
                    requestId: "req-xyz-456",
                    userId: 7,
                    clientIp: "1.2.3.4",
                    userAgent: "Mozilla/5.0",
                    message: "SMS upstream timeout",
                },
            ],
            total: 1,
            page: 1,
            size: 20,
            summary: {
                total: 1,
                errorCount: 1,
                warnCount: 0,
                slowCount: 0,
            },
        });
    });

    it("loads and renders system logs and opens detail drawer", async () => {
        render(<AdminSystemLogsPage />);

        expect(await screen.findByText("/api/auth/sms/send")).toBeInTheDocument();
        expect(screen.getByText("SMS upstream timeout")).toBeInTheDocument();

        fireEvent.click(screen.getByLabelText("admin.systemLogs.viewDetail"));

        await waitFor(() => {
            expect(screen.getByText("trace-abc-123")).toBeInTheDocument();
            expect(screen.getByText("req-xyz-456")).toBeInTheDocument();
        });
    });

    it("filters by status group when clicking summary card", async () => {
        render(<AdminSystemLogsPage />);
        await screen.findByText("/api/auth/sms/send");

        fireEvent.click(screen.getByText("admin.systemLogs.summary5xx"));

        await waitFor(() => {
            expect(mockGetSystemLogs).toHaveBeenLastCalledWith(
                expect.objectContaining({ statusGroup: "5xx" }),
                expect.anything(),
            );
        });
    });

    it("separates read-only historical records and never clears them", async () => {
        const { unmount } = render(<AdminSystemLogsPage />);
        await screen.findByText("/api/auth/sms/send");
        expect(screen.getByText("admin.systemLogs.clearBtn")).toBeInTheDocument();
        fireEvent.click(screen.getByText("admin.systemLogs.showArchive"));
        await waitFor(() => expect(mockGetSystemLogs).toHaveBeenLastCalledWith(
            expect.objectContaining({ source: "legacy", page: 1 }), expect.anything(),
        ));
        expect(screen.queryByText("admin.systemLogs.clearBtn")).not.toBeInTheDocument();
        fireEvent.click(screen.getByText("admin.systemLogs.backToLive"));
        await screen.findByText("admin.systemLogs.clearBtn");
        expect(mockClearSystemLogs).not.toHaveBeenCalled();
        unmount();
    });
});
