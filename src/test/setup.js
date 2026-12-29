import "@testing-library/jest-dom/vitest";
import { afterEach, vi } from "vitest";
import { createElement } from "react";
import { cleanup } from "@testing-library/react";

afterEach(cleanup);

// jsdom has no canvas; exercise the app's integration without starting the renderer.
vi.mock("@lyraora/ui/react", () => ({
    ThinkingOrb: ({ pointCount, ...props }) => createElement("lyraora-thinking-orb", { ...props, "point-count": pointCount }),
}));
