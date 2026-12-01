import { useEffect, useRef, type ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, RefreshCw, TriangleAlert, X } from "lucide-react";
import { PARTS, getPart } from "@/config/parts";
import { formatKpi, type PartKpi, type PartKpiMap, type RepairRateRange, normalise } from "@/lib/part-kpis";
import { connection } from "@/queries/car/part-kpis";
import type { ModelInfo } from "@/components/car-viewer/car-viewer.component";
import { cn } from "@/lib/utils";

export type KpiState =
    | { status: "loading" }
    | { status: "error"; category?: string; message: string }
    | { status: "ready"; kpis: PartKpiMap };

// ------------------------------------------------------------------ shared bits

function RateChange({ kpi, compact = false }: { kpi: PartKpi; compact?: boolean }) {
    const change = formatKpi.pointsChange(kpi.repairRate, kpi.repairRatePY);
    if (!change || kpi.repairRate === null || kpi.repairRatePY === null) return null;
    const diff = kpi.repairRate - kpi.repairRatePY;
    if (Math.abs(diff) < 1e-9) {
        return <span className="text-200 leading-200 text-muted-foreground">No change vs last year</span>;
    }
    const worse = diff > 0; // more repairs is worse
    const Icon = worse ? ArrowUpRight : ArrowDownRight;
    return (
        <span className={cn("inline-flex items-center gap-1 text-200 leading-200", worse ? "text-destructive" : "text-success")}>
            <Icon size={14} aria-hidden />
            {change}
            {!compact && <span className="text-muted-foreground">vs last year</span>}
            <span className="sr-only">{worse ? "(worse)" : "(better)"}</span>
        </span>
    );
}

function Stat({ label, value, children }: { label: string; value: string; children?: ReactNode }) {
    return (
        <div className="rounded-lg border border-border bg-background p-3">
            <div className="text-200 leading-200 text-muted-foreground">{label}</div>
            <div className="mt-1 font-numeric text-500 font-semibold leading-500 text-emphasis-foreground tabular-nums">{value}</div>
            {children}
        </div>
    );
}

// ------------------------------------------------------------------ tooltip

export function PartTooltip({ partId, state }: { partId: string; state: KpiState }) {
    const part = getPart(partId);
    const kpi = state.status === "ready" ? state.kpis.get(partId) : undefined;
    return (
        <div>
            <div className="text-300 font-semibold leading-300 text-emphasis-foreground">{part?.label ?? partId}</div>
            <div className="text-200 leading-200 text-muted-foreground">{part?.category}</div>
            <div className="mt-2">
                {state.status === "loading" && <div className="text-200 text-muted-foreground">Loading KPIs…</div>}
                {state.status === "error" && <div className="text-200 text-muted-foreground">KPIs unavailable. See the panel for details.</div>}
                {state.status === "ready" && !kpi && <div className="text-200 text-muted-foreground">No data for this part.</div>}
                {kpi && (
                    <>
                        <div className="flex items-baseline justify-between gap-2">
                            <span className="text-200 text-muted-foreground">Repair rate</span>
                            <span className="font-numeric text-400 font-semibold text-emphasis-foreground tabular-nums">
                                {formatKpi.percent(kpi.repairRate)}
                            </span>
                        </div>
                        <div className="flex justify-end">
                            <RateChange kpi={kpi} compact />
                        </div>
                        <div className="mt-1 flex justify-between text-200 leading-300">
                            <span className="text-muted-foreground">Repairs</span>
                            <span className="tabular-nums text-foreground">{formatKpi.integer(kpi.repairs)}</span>
                        </div>
                        <div className="flex justify-between text-200 leading-300">
                            <span className="text-muted-foreground">Avg repair cost</span>
                            <span className="tabular-nums text-foreground">{formatKpi.currency(kpi.avgRepairCost)}</span>
                        </div>
                    </>
                )}
            </div>
            <div className="mt-2 border-t border-border pt-2 text-100 uppercase tracking-wide text-muted-foreground">Click for details</div>
        </div>
    );
}

// ------------------------------------------------------------------ legend

export function HeatLegend({ range, colours }: { range: RepairRateRange; colours: readonly string[] }) {
    return (
        <div className="rounded-lg border border-border bg-card/90 px-3 py-2 shadow-container-4 backdrop-blur">
            <div className="text-200 font-semibold leading-200 text-foreground">Repair rate</div>
            <div className="mt-1.5 h-2 w-40 rounded-full" style={{ background: `linear-gradient(to right, ${colours.join(", ")})` }} aria-hidden />
            <div className="mt-1 flex w-40 justify-between text-100 leading-200 text-muted-foreground tabular-nums">
                <span>{formatKpi.percent(range.min)}</span>
                <span>{formatKpi.percent(range.max)}</span>
            </div>
        </div>
    );
}

// ------------------------------------------------------------------ panel

interface PartPanelProps {
    state: KpiState;
    onRetry: () => void;
    selectedPartId: string | null;
    onSelect: (partId: string | null) => void;
    onHoverPart: (partId: string | null) => void;
    heat: ReadonlyMap<string, string> | null;
    range: RepairRateRange | null;
    modelInfo: ModelInfo | null;
}

export function PartPanel({ state, onRetry, selectedPartId, onSelect, onHoverPart, heat, range, modelInfo }: PartPanelProps) {
    const selected = selectedPartId ? getPart(selectedPartId) : undefined;
    const detailsRef = useRef<HTMLElement>(null);

    // Bring the details card into view when a part is picked (e.g. from low in the list).
    useEffect(() => {
        if (selectedPartId) detailsRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }, [selectedPartId]);
    const selectedKpi = selectedPartId && state.status === "ready" ? state.kpis.get(selectedPartId) : undefined;

    const ranked = [...PARTS].sort((a, b) => {
        if (state.status !== "ready") return 0;
        const ra = state.kpis.get(a.id)?.repairRate ?? -Infinity;
        const rb = state.kpis.get(b.id)?.repairRate ?? -Infinity;
        return rb - ra;
    });

    return (
        <aside className="flex h-full min-h-0 flex-col gap-4 overflow-y-auto">
            {/* Selected part */}
            <section ref={detailsRef} className="shrink-0 scroll-mt-4 rounded-xl border border-border bg-card p-4 shadow-container-2" aria-live="polite">
                {!selected ? (
                    <div className="py-2">
                        <h2 className="text-visual-title font-visual-title text-emphasis-foreground">Part details</h2>
                        <p className="mt-1 text-300 leading-300 text-muted-foreground">
                            Hover over the car to preview a part, then click it, or pick one from the list below.
                        </p>
                    </div>
                ) : (
                    <div>
                        <div className="flex items-start justify-between gap-2">
                            <div>
                                <h2 className="text-visual-title font-visual-title text-emphasis-foreground">{selected.label}</h2>
                                <div className="text-200 leading-200 text-muted-foreground">{selected.category}</div>
                            </div>
                            <button
                                type="button"
                                onClick={() => onSelect(null)}
                                className="rounded-md p-1 text-muted-foreground hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                aria-label="Clear selection"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        {state.status === "loading" && <div className="mt-4 h-24 animate-pulse rounded-lg bg-muted" />}
                        {state.status === "error" && (
                            <p className="mt-3 text-300 leading-300 text-muted-foreground">KPIs are unavailable until the data connection works.</p>
                        )}
                        {state.status === "ready" && !selectedKpi && (
                            <p className="mt-3 text-300 leading-300 text-muted-foreground">
                                The semantic model has no row for part ID <code className="font-monospace">{selected.id}</code>.
                            </p>
                        )}
                        {selectedKpi && (
                            <div className="mt-4 grid grid-cols-2 gap-2">
                                <div className="col-span-2">
                                    <Stat label="Repair rate" value={formatKpi.percent(selectedKpi.repairRate)}>
                                        <div className="mt-1">
                                            <RateChange kpi={selectedKpi} />
                                        </div>
                                    </Stat>
                                </div>
                                <Stat label="Repairs" value={formatKpi.integer(selectedKpi.repairs)} />
                                <Stat label="Avg repair cost" value={formatKpi.currency(selectedKpi.avgRepairCost)} />
                                <div className="col-span-2">
                                    <Stat label="Warranty claims" value={formatKpi.integer(selectedKpi.warrantyClaims)} />
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </section>

            {/* Data connection problems */}
            {state.status === "error" && (
                <section role="alert" className="shrink-0 rounded-xl border border-destructive/40 bg-card p-4">
                    <div className="flex items-center gap-2 text-300 font-semibold text-destructive">
                        <TriangleAlert size={16} aria-hidden />
                        Couldn't load part KPIs
                    </div>
                    <p className="mt-1 break-words text-200 leading-300 text-foreground">
                        {state.category && <span className="font-semibold">{state.category}: </span>}
                        {state.message}
                    </p>
                    <p className="mt-2 text-200 leading-300 text-muted-foreground">
                        The app reads from the <code className="font-monospace">{connection}</code> connector. Register your semantic model with{" "}
                        <code className="font-monospace">npx rayfin connector add</code>, then match the names in{" "}
                        <code className="font-monospace">src/queries/car/part-kpis.dax</code>. See SETUP.md.
                    </p>
                    <button
                        type="button"
                        onClick={onRetry}
                        className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-200 font-semibold text-foreground hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                        <RefreshCw size={14} aria-hidden /> Try again
                    </button>
                </section>
            )}

            {/* Ranked parts */}
            <section className="flex shrink-0 flex-col rounded-xl border border-border bg-card p-4 shadow-container-2">
                <h2 className="text-visual-title font-visual-title text-emphasis-foreground">Parts by repair rate</h2>
                <p className="text-200 leading-200 text-muted-foreground">Highest first. Hover to find a part on the car.</p>
                <ul className="mt-3 flex flex-col gap-0.5">
                    {ranked.map((part) => {
                        const kpi = state.status === "ready" ? state.kpis.get(part.id) : undefined;
                        const inModel = !modelInfo || modelInfo.partIds.includes(part.id);
                        const width = kpi?.repairRate !== null && kpi?.repairRate !== undefined && range ? 8 + normalise(kpi.repairRate, range) * 92 : 0;
                        const isSelected = part.id === selectedPartId;
                        return (
                            <li key={part.id}>
                                <button
                                    type="button"
                                    onClick={() => onSelect(isSelected ? null : part.id)}
                                    onMouseEnter={() => onHoverPart(part.id)}
                                    onMouseLeave={() => onHoverPart(null)}
                                    onFocus={() => onHoverPart(part.id)}
                                    onBlur={() => onHoverPart(null)}
                                    aria-pressed={isSelected}
                                    className={cn(
                                        "w-full rounded-lg px-2 py-2 text-left hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                        isSelected && "bg-accent",
                                    )}
                                >
                                    <div className="flex items-baseline justify-between gap-2">
                                        <span className="text-300 leading-300 text-foreground">
                                            {part.label}
                                            {!inModel && <span className="ml-2 text-100 text-muted-foreground">not in 3D model</span>}
                                        </span>
                                        <span className="font-numeric text-300 tabular-nums text-foreground">
                                            {state.status === "loading" ? "" : formatKpi.percent(kpi?.repairRate)}
                                        </span>
                                    </div>
                                    <div className="mt-1 h-1.5 w-full rounded-full bg-muted">
                                        {state.status === "loading" ? (
                                            <div className="h-full w-1/2 animate-pulse rounded-full bg-border" />
                                        ) : (
                                            width > 0 && (
                                                <div
                                                    className="h-full rounded-full"
                                                    style={{ width: `${width}%`, background: heat?.get(part.id) ?? "var(--color-brand)" }}
                                                />
                                            )
                                        )}
                                    </div>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            </section>
        </aside>
    );
}
