import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import ImageToolResult from "./ImageToolResult";

describe("ImageToolResult", () => {
    it("renders an inline provider image before OSS storage completes", () => {
        const { rerender } = render(<ImageToolResult url="data:image/png;base64,YQ==" title="Dog" storageStatus="saving" />);
        expect(screen.getByRole("img", { name: "Dog" })).toHaveAttribute("src", "data:image/png;base64,YQ==");
        expect(screen.getByRole("status")).toBeInTheDocument();
        rerender(<ImageToolResult url="https://cdn.example/dog.png" title="Dog" />);
        expect(screen.getByRole("img", { name: "Dog" })).toHaveAttribute("src", "https://cdn.example/dog.png");
        expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });
});

it("sizes the stack to the uncropped foreground and supports keyboard and touch paging", () => {
    render(<ImageToolResult images={["one", "two", "three"].map(title => ({url:`https://example.org/${title}.png`, title}))} />);
    const first = screen.getByRole("img", { name: "one" });
    expect(first).toHaveClass("h-auto", "w-auto");
    expect(first).not.toHaveClass("object-cover");
    expect(first.parentElement).toHaveClass("w-fit");
    fireEvent.keyDown(first, {key:"ArrowRight"});
    const second = screen.getByRole("img", {name:"two"});
    fireEvent.touchStart(second, {touches:[{clientX:150,clientY:100}]});
    fireEvent.touchEnd(second, {changedTouches:[{clientX:20,clientY:100}]});
    expect(screen.getByRole("img", {name:"three"})).toBeInTheDocument();
});
