import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Download, FolderOpen, RotateCcw } from "lucide-react";
import Button from "@shared/ui/primitives/Button";

const CHECKER_STYLE = {
    backgroundImage:
        "linear-gradient(45deg, #e5e7eb 25%, transparent 25%)," +
        "linear-gradient(-45deg, #e5e7eb 25%, transparent 25%)," +
        "linear-gradient(45deg, transparent 75%, #e5e7eb 75%)," +
        "linear-gradient(-45deg, transparent 75%, #e5e7eb 75%)",
    backgroundSize: "16px 16px",
    backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
    backgroundColor: "#f3f4f6",
};

export default function CursorHotspotEditor({
    roles,
    hotspots,
    onChange,
    onLoadRemote,
    onPickLocalZip,
    loading,
    hasPackageUrl,
    disabled,
}) {
    const { t } = useTranslation();
    const [selectedRole, setSelectedRole] = useState("Arrow");
    const [stageBg, setStageBg] = useState("light");
    const [dragging, setDragging] = useState(false);
    const boxRef = useRef(null);
    const localInputRef = useRef(null);

    const active = roles.find((item) => item.role === selectedRole) || roles[0] || null;
    const override = active && hotspots ? hotspots[active.role] : undefined;
    const nx = override ? override.x : active?.defaultX ?? 0;
    const ny = override ? override.y : active?.defaultY ?? 0;
    const px = active && active.width > 1 ? Math.round(nx * (active.width - 1)) : 0;
    const py = active && active.height > 1 ? Math.round(ny * (active.height - 1)) : 0;
    const stageSize = active ? Math.min(220, Math.max(128, active.width)) : 160;

    const updatePoint = (nextX, nextY) => {
        if (!active || disabled) return;
        const snappedX = active.width > 1 ? Math.round(Math.max(0, Math.min(1, nextX)) * (active.width - 1)) / (active.width - 1) : 0;
        const snappedY = active.height > 1 ? Math.round(Math.max(0, Math.min(1, nextY)) * (active.height - 1)) / (active.height - 1) : 0;
        onChange({
            ...(hotspots || {}),
            [active.role]: {
                x: Math.round(snappedX * 1e6) / 1e6,
                y: Math.round(snappedY * 1e6) / 1e6,
            },
        });
    };

    const handlePointer = (event) => {
        const rect = boxRef.current?.getBoundingClientRect();
        if (!rect || rect.width <= 0 || rect.height <= 0) return;
        updatePoint((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
    };

    const handleKeyDown = (event) => {
        if (!active || disabled) return;
        const step = event.shiftKey ? 4 : 1;
        let dx = 0;
        let dy = 0;
        if (event.key === "ArrowLeft") dx = -step;
        else if (event.key === "ArrowRight") dx = step;
        else if (event.key === "ArrowUp") dy = -step;
        else if (event.key === "ArrowDown") dy = step;
        else return;
        event.preventDefault();
        const nextPx = Math.max(0, Math.min(active.width - 1, px + dx));
        const nextPy = Math.max(0, Math.min(active.height - 1, py + dy));
        updatePoint(active.width > 1 ? nextPx / (active.width - 1) : 0, active.height > 1 ? nextPy / (active.height - 1) : 0);
    };

    const resetRole = () => {
        if (!active || !hotspots || !hotspots[active.role]) return;
        const next = { ...hotspots };
        delete next[active.role];
        onChange(Object.keys(next).length > 0 ? next : null);
    };

    const stageStyle = stageBg === "grid" ? CHECKER_STYLE : stageBg === "dark" ? { backgroundColor: "#141519" } : { backgroundColor: "#ffffff" };

    return (
        <div className="rounded-xl border border-line bg-surface p-4 sm:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h3 className="text-body font-semibold text-ink">{t("cursorThemes.hotspotTitle")}</h3>
                    <p className="text-caption text-ink-muted">{t("cursorThemes.hotspotDesc")}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <input
                        ref={localInputRef}
                        type="file"
                        accept=".zip"
                        className="hidden"
                        onChange={(event) => {
                            const file = event.target.files?.[0];
                            event.target.value = "";
                            if (file) onPickLocalZip(file);
                        }}
                    />
                    {hasPackageUrl && (
                        <Button type="button" variant="outline" size="sm" icon={Download} loading={loading} onClick={onLoadRemote}>
                            {t("cursorThemes.hotspotLoadRemote")}
                        </Button>
                    )}
                    <Button type="button" variant="outline" size="sm" icon={FolderOpen} disabled={loading || disabled} onClick={() => localInputRef.current?.click()}>
                        {t("cursorThemes.hotspotLoadLocal")}
                    </Button>
                </div>
            </div>

            {roles.length === 0 ? (
                <p className="mt-3 rounded-lg bg-surface-muted px-3 py-4 text-center text-caption text-ink-muted">
                    {t("cursorThemes.hotspotEmpty")}
                </p>
            ) : (
                <div className="mt-4 space-y-3">
                    <div className="flex flex-wrap gap-1.5">
                        {roles.map((item) => {
                            const isActive = active?.role === item.role;
                            const hasCustom = Boolean(hotspots?.[item.role]);
                            return (
                                <button
                                    key={item.role}
                                    type="button"
                                    onClick={() => setSelectedRole(item.role)}
                                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-caption transition-colors ${isActive ? "border-ink bg-ink text-surface" : "border-line bg-surface-muted text-ink hover:border-ink/40"}`}
                                >
                                    <span>{t(`cursorThemes.role_${item.role}`, { defaultValue: item.role })}</span>
                                    {hasCustom && <span className={`h-1.5 w-1.5 rounded-full ${isActive ? "bg-red-400" : "bg-red-500"}`} />}
                                </button>
                            );
                        })}
                    </div>

                    {active && (
                        <div className="flex flex-col items-center gap-3 rounded-xl border border-line p-4" style={stageStyle}>
                            <div className="flex w-full items-center justify-between gap-2 text-caption">
                                <span className={stageBg === "dark" ? "text-neutral-300" : "text-ink-muted"}>
                                    {t("cursorThemes.hotspotCoords", { x: px, y: py, size: active.width === active.height ? active.width : `${active.width}×${active.height}` })}
                                </span>
                                <div className="inline-flex rounded-lg border border-line bg-surface p-0.5">
                                    {["light", "dark", "grid"].map((mode) => (
                                        <button
                                            key={mode}
                                            type="button"
                                            onClick={() => setStageBg(mode)}
                                            className={`rounded-md px-2 py-0.5 text-caption ${stageBg === mode ? "bg-ink text-surface" : "text-ink-muted"}`}
                                        >
                                            {t(`cursorThemes.bg_${mode}`)}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div
                                ref={boxRef}
                                tabIndex={0}
                                role="application"
                                aria-label={t("cursorThemes.hotspotTitle")}
                                onKeyDown={handleKeyDown}
                                onPointerDown={(event) => {
                                    event.currentTarget.setPointerCapture(event.pointerId);
                                    setDragging(true);
                                    handlePointer(event);
                                }}
                                onPointerMove={(event) => {
                                    if (dragging) handlePointer(event);
                                }}
                                onPointerUp={(event) => {
                                    setDragging(false);
                                    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                                        event.currentTarget.releasePointerCapture(event.pointerId);
                                    }
                                }}
                                onPointerCancel={() => setDragging(false)}
                                className="relative cursor-crosshair select-none border border-red-400/50 focus:outline-none focus:ring-2 focus:ring-red-400/50"
                                style={{ width: stageSize, height: stageSize }}
                            >
                                <img
                                    src={active.previewUrl}
                                    alt={active.role}
                                    draggable={false}
                                    className="pointer-events-none h-full w-full object-contain"
                                />
                                <div
                                    className="pointer-events-none absolute"
                                    style={{ left: `${nx * 100}%`, top: `${ny * 100}%` }}
                                >
                                    <span className="absolute -left-[2px] -top-[11px] h-[22px] w-[4px] rounded-full bg-white/95" />
                                    <span className="absolute -left-[11px] -top-[2px] h-[4px] w-[22px] rounded-full bg-white/95" />
                                    <span className="absolute -left-[1px] -top-[9px] h-[18px] w-[2px] rounded-full bg-red-500" />
                                    <span className="absolute -left-[9px] -top-[1px] h-[2px] w-[18px] rounded-full bg-red-500" />
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-center gap-3 rounded-lg border border-line bg-surface px-3 py-1.5 text-caption text-ink-muted">
                                <span>{t("cursorThemes.hotspotHint")}</span>
                                <Button type="button" variant="outline" size="sm" icon={RotateCcw} disabled={!override || disabled} onClick={resetRole}>
                                    {t("cursorThemes.hotspotReset")}
                                </Button>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
