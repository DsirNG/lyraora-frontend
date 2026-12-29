import React from "react";

/**
 * Softly blurred Lyraora workspace silhouette backdrop (macOS lock screen / Feishu style).
 * Mirrors the real WorkspaceShell geometry (left sidebar + rounded main chat canvas + bottom composer)
 * using purely semantic monochrome tokens with zero runtime animation overhead.
 */
const LoginAmbientBackdrop = () => (
    <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 hidden select-none overflow-hidden bg-canvas md:block"
    >
        {/* Blurred workspace architecture layer */}
        <div className="h-full w-full scale-[1.015] p-4 opacity-60 blur-[4.5px]">
            <div className="grid h-full w-full grid-cols-1 gap-3 md:grid-cols-[248px_minmax(0,1fr)]">
                {/* Left Sidebar Silhouette */}
                <div className="hidden flex-col justify-between rounded-panel border border-border/70 bg-surface/80 p-4 md:flex">
                    <div className="space-y-5">
                        {/* Brand + New Chat pill */}
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <div className="h-7 w-7 rounded-lg bg-ink/15" />
                                <div className="h-3.5 w-16 rounded-full bg-ink/15" />
                            </div>
                            <div className="h-7 w-7 rounded-lg bg-surface-muted/80" />
                        </div>

                        <div className="h-9 w-full rounded-xl bg-ink/12" />

                        {/* Primary navigation entries */}
                        <div className="space-y-2">
                            <div className="flex items-center gap-2.5 rounded-lg bg-surface-muted/75 px-2.5 py-2">
                                <div className="h-3.5 w-3.5 rounded bg-ink/20" />
                                <div className="h-2.5 w-16 rounded-full bg-ink/18" />
                            </div>
                            {[56, 48, 64, 52].map((w, idx) => (
                                <div
                                    key={idx}
                                    className="flex items-center gap-2.5 px-2.5 py-1.5"
                                >
                                    <div className="h-3.5 w-3.5 rounded bg-ink/10" />
                                    <div
                                        className="h-2.5 rounded-full bg-ink/10"
                                        style={{ width: `${w}px` }}
                                    />
                                </div>
                            ))}
                        </div>

                        {/* Recent conversations */}
                        <div className="border-t border-border/60 pt-4">
                            <div className="mb-3 h-2 w-14 rounded-full bg-ink/10" />
                            <div className="space-y-2.5">
                                {[82, 66, 90, 58, 74, 62].map((pct, idx) => (
                                    <div
                                        key={idx}
                                        className="h-2.5 rounded-full bg-ink/10"
                                        style={{ width: `${pct}%` }}
                                    />
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Bottom account bar */}
                    <div className="flex items-center gap-2.5 border-t border-border/60 pt-3.5">
                        <div className="h-8 w-8 shrink-0 rounded-full bg-ink/15" />
                        <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="h-2.5 w-20 rounded-full bg-ink/15" />
                            <div className="h-2 w-28 rounded-full bg-ink/10" />
                        </div>
                    </div>
                </div>

                {/* Right Main Rounded Workspace Canvas */}
                <div className="flex h-full min-h-0 flex-col justify-between overflow-hidden rounded-panel border border-border/80 bg-surface-elevated/75">
                    {/* Top workspace header */}
                    <div className="flex items-center justify-between border-b border-border/60 px-6 py-4">
                        <div className="flex items-center gap-3">
                            <div className="h-3.5 w-36 rounded-full bg-ink/15" />
                            <div className="h-5 w-16 rounded-full bg-surface-muted/80" />
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="h-7 w-20 rounded-lg bg-surface-muted/75" />
                            <div className="h-7 w-7 rounded-lg bg-surface-muted/75" />
                        </div>
                    </div>

                    {/* Middle AI conversation thread silhouette */}
                    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-between gap-6 px-6 py-8">
                        {/* Turn 1: User bubble */}
                        <div className="flex justify-end">
                            <div className="w-64 space-y-2 rounded-2xl bg-surface-muted/85 px-4 py-3">
                                <div className="h-2.5 w-48 rounded-full bg-ink/18" />
                                <div className="h-2.5 w-32 rounded-full bg-ink/12" />
                            </div>
                        </div>

                        {/* Turn 1: Assistant response + Artifact card */}
                        <div className="space-y-3.5">
                            <div className="space-y-2">
                                <div className="h-2.5 w-3/4 rounded-full bg-ink/12" />
                                <div className="h-2.5 w-5/6 rounded-full bg-ink/10" />
                                <div className="h-2.5 w-2/3 rounded-full bg-ink/10" />
                            </div>
                            <div className="max-w-lg rounded-2xl border border-border/80 bg-surface/85 p-4">
                                <div className="flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-3">
                                        <div className="h-9 w-9 rounded-xl bg-ink/12" />
                                        <div className="space-y-1.5">
                                            <div className="h-3 w-36 rounded-full bg-ink/16" />
                                            <div className="h-2 w-24 rounded-full bg-ink/10" />
                                        </div>
                                    </div>
                                    <div className="h-7 w-16 rounded-lg bg-surface-muted/90" />
                                </div>
                            </div>
                        </div>

                        {/* Turn 2: Assistant continuation near lower area */}
                        <div className="space-y-2">
                            <div className="h-2.5 w-2/3 rounded-full bg-ink/10" />
                            <div className="h-2.5 w-1/2 rounded-full bg-ink/10" />
                        </div>
                    </div>

                    {/* Bottom floating composer silhouette */}
                    <div className="px-6 pb-5 pt-2">
                        <div className="mx-auto flex h-24 w-full max-w-2xl flex-col justify-between rounded-2xl border border-border/80 bg-surface/85 p-3.5">
                            <div className="h-3 w-44 rounded-full bg-ink/12" />
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <div className="h-7 w-7 rounded-lg bg-surface-muted/85" />
                                    <div className="h-7 w-20 rounded-lg bg-surface-muted/85" />
                                </div>
                                <div className="h-8 w-8 rounded-full bg-ink/18" />
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        {/* Soft macOS depth scrim & edge vignette so the floating login card commands focus */}
        <div
            className="absolute inset-0"
            style={{
                background:
                    "radial-gradient(ellipse 72% 68% at 50% 50%, color-mix(in srgb, var(--color-canvas) 32%, transparent) 0%, color-mix(in srgb, var(--color-canvas) 78%, transparent) 100%)",
            }}
        />
    </div>
);

export default LoginAmbientBackdrop;
