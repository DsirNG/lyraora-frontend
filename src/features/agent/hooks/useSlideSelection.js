import { useState } from "react";

/** Capture the range before focus moves to the quote button, including on touch. */
export default function useSlideSelection() {
    const [selection, setSelection] = useState(null);
    const capture = event => {
        const { value, selectionStart, selectionEnd, dataset } = event.target;
        const text = selectionEnd > selectionStart ? value.slice(selectionStart, selectionEnd).trim() : "";
        const index = dataset.elementIndex == null ? undefined : Number(dataset.elementIndex);
        setSelection(text ? { text, index } : null);
    };
    const clear = () => setSelection(null);
    return { selection, capture, clear };
}
