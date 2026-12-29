import { useEffect, useRef, useState } from "react";

const FRAME_MS = 24;
const sharedPrefix = (left, right) => {
    let end = 0;
    while (end < left.length && left[end] === right[end]) end++;
    // Do not leave half of a Unicode surrogate pair on screen.
    if (end && /[\uD800-\uDBFF]/u.test(left[end - 1])) end--;
    return left.slice(0, end);
};

/** Presentation-only pacing; durable SSE offsets and snapshots stay untouched. */
export function useAgentAnswerReveal({ steps, timeline, active, generation }) {
    const liveAnswer = steps.findLast((step) => ["answer", "answer_delta"].includes(step.type));
    const lastUser = timeline.findLastIndex((row) => row.role === "user");
    const savedAnswer = !active && timeline.findLast((row, index) =>
        index > lastUser && row.role === "assistant" && ["answer", "message"].includes(row.kind));
    const source = liveAnswer || savedAnswer || null;
    const target = source?.content || "";
    const latest = useRef({ target, active });
    const [reduceMotion, setReduceMotion] = useState(() => window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false);
    const [frame, setFrame] = useState({ generation, enrolled: active, text: "" });
    const pending = !reduceMotion && frame.generation === generation && frame.enrolled && frame.text !== target;

    useEffect(() => {
        const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
        if (!media) return undefined;
        const update = () => setReduceMotion(media.matches);
        update();
        media.addEventListener?.("change", update);
        return () => media.removeEventListener?.("change", update);
    }, []);

    useEffect(() => {
        latest.current = { target, active };
        setFrame((previous) => {
            const current = previous.generation === generation
                ? previous : { generation, enrolled: false, text: "" };
            const enrolled = current.enrolled || active || Boolean(liveAnswer);
            const text = enrolled ? sharedPrefix(current.text, target) : target;
            return current === previous && enrolled === current.enrolled && text === current.text
                ? previous : { generation, enrolled, text };
        });
    }, [target, active, generation, liveAnswer]);

    useEffect(() => {
        if (!pending) return undefined;
        const timer = window.setInterval(() => {
            setFrame((current) => {
                if (current.generation !== generation || !current.enrolled) return current;
                const goal = latest.current.target;
                const prefix = sharedPrefix(current.text, goal);
                if (prefix === goal) return current.text === goal ? current : { ...current, text: goal };
                const count = Math.max(1, Math.ceil((goal.length - prefix.length) / 60));
                let end = prefix.length;
                for (let index = 0; index < count && end < goal.length; index++) {
                    end += goal.codePointAt(end) > 0xFFFF ? 2 : 1;
                }
                return { ...current, text: goal.slice(0, end) };
            });
        }, FRAME_MS);
        return () => window.clearInterval(timer);
    }, [generation, pending]);

    const enrolled = frame.generation === generation && frame.enrolled;
    const content = reduceMotion ? target : enrolled ? sharedPrefix(frame.text, target) : active ? "" : target;
    const matches = (entry) => source && (entry === source || (source.id != null
        ? entry.id === source.id : entry.type === source.type && entry.content === source.content));
    return { matches, content, isStreaming: Boolean(source && (active || content !== target)) };
}
