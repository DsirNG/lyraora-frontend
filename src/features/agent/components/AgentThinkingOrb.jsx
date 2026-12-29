import { useEffect, useState } from "react";
import { ThinkingOrb } from "@lyraora/ui/react";

const currentTheme = () => document.documentElement.dataset.theme === "dark" ? "dark" : "light";

export default function AgentThinkingOrb() {
    const [theme, setTheme] = useState(currentTheme);
    useEffect(() => {
        const observer = new MutationObserver(() => setTheme(currentTheme()));
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
        return () => observer.disconnect();
    }, []);
    return <span className="inline-flex shrink-0" aria-hidden="true">
        <ThinkingOrb state="working" size={16} pointCount={420} theme={theme} />
    </span>;
}
