export const STACK_MAX_WIDTH = 420;
export const STACK_MAX_HEIGHT = 420;
export const STACK_DEFAULT_SIZE = 320;

export function fitBoundedImageBox(
    naturalWidth,
    naturalHeight,
    maxWidth = STACK_MAX_WIDTH,
    maxHeight = STACK_MAX_HEIGHT,
) {
    const w = Number(naturalWidth);
    const h = Number(naturalHeight);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
        return {
            width: STACK_DEFAULT_SIZE,
            height: STACK_DEFAULT_SIZE,
            ratio: "1 / 1",
        };
    }
    const scale = Math.min(maxWidth / w, maxHeight / h);
    return {
        width: Math.max(1, Math.round(w * scale)),
        height: Math.max(1, Math.round(h * scale)),
        ratio: `${w} / ${h}`,
    };
}
