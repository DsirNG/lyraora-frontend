import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { flushSync } from "react-dom";
import { useReducedMotion } from "framer-motion";

const THEME_STORAGE_KEY = "dinqor.workspace.theme";
const ACCENT_STORAGE_KEY = "dinqor.workspace.accent";
const LAYOUT_STORAGE_KEY = "dinqor.workspace.navLayout";
const VALID_ACCENTS = ["mono", "blue", "emerald", "violet", "amber", "rose"];
const VALID_LAYOUTS = ["top", "sidebar"];

const readThemePreference = () => {
    try {
        const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
        return ["light", "dark", "system"].includes(stored) ? stored : "system";
    } catch {
        return "system";
    }
};

const readAccentPreference = () => {
    try {
        const stored = window.localStorage.getItem(ACCENT_STORAGE_KEY);
        return VALID_ACCENTS.includes(stored) ? stored : "mono";
    } catch {
        return "mono";
    }
};

const readLayoutPreference = () => {
    try {
        const stored = window.localStorage.getItem(LAYOUT_STORAGE_KEY);
        return VALID_LAYOUTS.includes(stored) ? stored : "sidebar";
    } catch {
        return "sidebar";
    }
};

/**
 * Shared light/dark + accent color state for both the main chat workspace and Creator Center,
 * keeping `data-theme`, `data-accent`, localStorage, and circular reveal transitions in sync.
 */
export const useWorkspaceTheme = () => {
    const reduceMotion = useReducedMotion();
    const skipMotion =
        Boolean(reduceMotion) || import.meta.env.MODE === "test";
    const [themeMode, setThemeMode] = useState(readThemePreference);
    const [accentColor, setAccentColor] = useState(readAccentPreference);
    const [navLayout, setNavLayout] = useState(readLayoutPreference);
    const [systemPrefersDark, setSystemPrefersDark] = useState(
        () =>
            window.matchMedia?.("(prefers-color-scheme: dark)").matches ??
            false,
    );

    const resolvedTheme =
        themeMode === "system"
            ? systemPrefersDark
                ? "dark"
                : "light"
            : themeMode;

    useEffect(() => {
        try {
            window.localStorage.setItem(THEME_STORAGE_KEY, themeMode);
        } catch {
            // Keep the current selection for this session if storage is unavailable.
        }
    }, [themeMode]);

    useEffect(() => {
        try {
            window.localStorage.setItem(ACCENT_STORAGE_KEY, accentColor);
        } catch {
            // Keep the current selection for this session if storage is unavailable.
        }
    }, [accentColor]);

    useEffect(() => {
        try {
            window.localStorage.setItem(LAYOUT_STORAGE_KEY, navLayout);
        } catch {
            // Keep the current selection for this session if storage is unavailable.
        }
    }, [navLayout]);

    useEffect(() => {
        const media = window.matchMedia?.("(prefers-color-scheme: dark)");
        if (!media) return undefined;
        const updateSystemTheme = () => setSystemPrefersDark(media.matches);
        updateSystemTheme();
        media.addEventListener?.("change", updateSystemTheme);
        return () => media.removeEventListener?.("change", updateSystemTheme);
    }, []);

    useLayoutEffect(() => {
        document.documentElement.dataset.theme = resolvedTheme;
        document.documentElement.dataset.accent = accentColor;
        document.documentElement.style.colorScheme = resolvedTheme;
    }, [accentColor, resolvedTheme]);

    const runCircularReveal = useCallback(
        (event, applyChange) => {
            if (
                skipMotion ||
                typeof document === "undefined" ||
                typeof document.startViewTransition !== "function"
            ) {
                applyChange();
                return;
            }

            let x = window.innerWidth / 2;
            let y = window.innerHeight / 2;
            if (
                event &&
                typeof event.clientX === "number" &&
                typeof event.clientY === "number" &&
                (event.clientX !== 0 || event.clientY !== 0)
            ) {
                x = event.clientX;
                y = event.clientY;
            } else if (event?.currentTarget?.getBoundingClientRect) {
                const rect = event.currentTarget.getBoundingClientRect();
                x = rect.left + rect.width / 2;
                y = rect.top + rect.height / 2;
            }

            const endRadius = Math.hypot(
                Math.max(x, window.innerWidth - x),
                Math.max(y, window.innerHeight - y),
            );

            const transition = document.startViewTransition(() => {
                flushSync(applyChange);
            });

            transition.ready
                .then(() => {
                    document.documentElement.animate(
                        {
                            clipPath: [
                                `circle(0px at ${x}px ${y}px)`,
                                `circle(${endRadius}px at ${x}px ${y}px)`,
                            ],
                        },
                        {
                            duration: 950,
                            easing: "cubic-bezier(0.4, 0, 0.2, 1)",
                            pseudoElement: "::view-transition-new(root)",
                        },
                    );
                })
                .catch(() => {});
        },
        [skipMotion],
    );

    const handleThemeModeChange = useCallback(
        (nextMode, event) => {
            const nextResolved =
                nextMode === "system"
                    ? systemPrefersDark
                        ? "dark"
                        : "light"
                    : nextMode;
            if (nextResolved === resolvedTheme) {
                setThemeMode(nextMode);
                return;
            }
            runCircularReveal(event, () => {
                setThemeMode(nextMode);
                document.documentElement.dataset.theme = nextResolved;
                document.documentElement.style.colorScheme = nextResolved;
            });
        },
        [resolvedTheme, runCircularReveal, systemPrefersDark],
    );

    const handleAccentColorChange = useCallback(
        (nextAccent, event) => {
            if (nextAccent === accentColor) return;
            runCircularReveal(event, () => {
                setAccentColor(nextAccent);
                document.documentElement.dataset.accent = nextAccent;
            });
        },
        [accentColor, runCircularReveal],
    );

    const handleNavLayoutChange = useCallback((nextLayout) => {
        if (!VALID_LAYOUTS.includes(nextLayout)) return;
        setNavLayout(nextLayout);
    }, []);

    return {
        themeMode,
        resolvedTheme,
        accentColor,
        navLayout,
        handleThemeModeChange,
        handleAccentColorChange,
        handleNavLayoutChange,
    };
};
