import { clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * Custom tailwind-merge instance aware of DinQorAI Tailwind v4 @theme tokens.
 * Default twMerge treats custom font-size utilities (`text-caption`, `text-body`, etc.)
 * as text-color utilities, causing classes like `text-ink-muted` to silently strip `text-caption`.
 */
export const twMerge = extendTailwindMerge({
    extend: {
        classGroups: {
            "font-size": [
                {
                    text: [
                        "display",
                        "heading",
                        "title",
                        "body",
                        "caption",
                        "micro",
                    ],
                },
            ],
            rounded: [
                {
                    rounded: [
                        "control",
                        "card",
                        "panel",
                        "dialog",
                        "menu",
                        "menu-item",
                    ],
                },
            ],
        },
    },
});

export function cn(...inputs) {
    return twMerge(clsx(inputs));
}
