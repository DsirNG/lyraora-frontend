import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const TEXTS = {
    "workspace.pluginsPage.catalog.items.dinqor.name": "Lyraora",
    "workspace.pluginsPage.catalog.items.dinqor.description": "Create things",
    "workspace.pluginsPage.catalog.items.github.name": "GitHub",
    "workspace.pluginsPage.catalog.items.github.description": "Code things",
    "workspace.pluginsPage.catalog.categories.creation": "Creation",
    "workspace.pluginsPage.catalog.categories.development": "Development",
};

vi.mock("react-i18next", () => {
    const t = (key, opts) =>
        TEXTS[key] ??
        (opts && "defaultValue" in opts ? opts.defaultValue : key);
    return {
        useTranslation: () => ({ t }),
        initReactI18next: { type: "3rdParty", init: () => {} },
    };
});

import PluginGallery from "./PluginGallery";

const plugins = [
    {
        key: "dinqor",
        category: "creation",
        status: "AVAILABLE",
        installed: true,
        capabilities: [],
    },
    {
        key: "github",
        category: "development",
        status: "COMING_SOON",
        installed: false,
        capabilities: [],
    },
];

describe("PluginGallery", () => {
    it("renders category sections with plugin cards and status", () => {
        render(<PluginGallery plugins={plugins} onOpen={() => {}} />);

        expect(screen.getByText("Creation")).toBeInTheDocument();
        expect(screen.getByText("Development")).toBeInTheDocument();
        expect(screen.getByText("Create things")).toBeInTheDocument();
        expect(
            screen.getByLabelText("workspace.pluginsPage.installed"),
        ).toBeInTheDocument();
        expect(
            screen.getByText("workspace.pluginsPage.catalog.comingSoon"),
        ).toBeInTheDocument();
    });

    it("opens a plugin by key on click", () => {
        const onOpen = vi.fn();
        render(<PluginGallery plugins={plugins} onOpen={onOpen} />);

        fireEvent.click(screen.getByRole("button", { name: "GitHub" }));

        expect(onOpen).toHaveBeenCalledWith("github");
    });

    it("filters by query and shows the empty state", () => {
        const { rerender } = render(
            <PluginGallery plugins={plugins} query="code" onOpen={() => {}} />,
        );
        expect(screen.queryByText("Create things")).not.toBeInTheDocument();
        expect(screen.getByText("Code things")).toBeInTheDocument();

        rerender(
            <PluginGallery plugins={plugins} query="zzz" onOpen={() => {}} />,
        );
        expect(
            screen.getByText("workspace.pluginsPage.catalog.empty"),
        ).toBeInTheDocument();
    });
});
