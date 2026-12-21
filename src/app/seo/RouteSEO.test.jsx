import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
import "@locales";
import RouteSEO from "./RouteSEO";

const renderRouteSEO = (path) =>
    render(
        <HelmetProvider>
            <MemoryRouter initialEntries={[path]}>
                <RouteSEO />
            </MemoryRouter>
        </HelmetProvider>,
    );

const robotsContent = () =>
    document.head.querySelector('meta[name="robots"]')?.getAttribute("content");

const canonicalHref = () =>
    document.head.querySelector('link[rel="canonical"]')?.getAttribute("href");

afterEach(() => {
    cleanup();
    document.head.innerHTML = "";
    document.title = "";
});

describe("RouteSEO indexable legal pages", () => {
    it.each([
        ["/legal/privacy", /隐私政策|Privacy Policy/],
        ["/legal/terms", /用户协议|Terms of Service/],
    ])("allows indexing on %s with canonical and title", async (path, title) => {
        renderRouteSEO(path);

        await waitFor(() => expect(robotsContent()).toBe("index, follow"));
        expect(canonicalHref()).toBe(`https://www.lyraora.com${path}/`);
        expect(document.title).toMatch(title);
        expect(
            document.head
                .querySelector('meta[name="description"]')
                ?.getAttribute("content"),
        ).toBeTruthy();
    });
});

describe("RouteSEO noindex pages", () => {
    it.each([
        "/app",
        "/login",
        "/admin",
        "/workspace",
        "/payment",
        "/404",
        "/some-unknown-route",
    ])("keeps noindex on %s", async (path) => {
        renderRouteSEO(path);

        await waitFor(() => expect(robotsContent()).toBe("noindex"));
    });
});
