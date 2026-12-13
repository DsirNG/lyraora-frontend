import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ImageToolProgressPanel } from "./AgentMessageParts";

describe("ImageToolProgressPanel", () => {
    it("does not invent progress before a measurement or present batch estimates as receipts", () => {
        const { rerender } = render(<ImageToolProgressPanel />);
        expect(screen.queryByText(/%/)).toBeNull();
        rerender(<ImageToolProgressPanel progress={60} requestedCount={4} currentIndex={3} completedCount={1} />);
        expect(screen.queryByText(/%/)).toBeNull();
        expect(screen.getByRole("status")).toHaveTextContent(/1/);
        rerender(<ImageToolProgressPanel progress={60} />);
        expect(screen.getByRole("status")).toHaveTextContent(/预估进度|Estimated progress/i);
    });
    it("shows only a corner percentage and updates it without a progress bar", () => {
        const { rerender } = render(<ImageToolProgressPanel progress={12} />);
        expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
        expect(screen.getByText("12%")).toBeInTheDocument();
        rerender(<ImageToolProgressPanel progress={68} />);
        expect(screen.getByText("68%")).toBeInTheDocument();
        rerender(<ImageToolProgressPanel progress={100} />);
        expect(screen.getByText("100%")).toBeInTheDocument();
    });
});
