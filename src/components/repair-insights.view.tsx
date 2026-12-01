import { useCallback, useMemo, useState, type ReactNode } from "react";
import { Box, CarFront, Flame, Moon, MousePointerClick, RotateCcw, ScanEye, Sun } from "lucide-react";
import { CarViewer, type ModelInfo } from "@/components/car-viewer/car-viewer.component";
import { HeatLegend, PartPanel, PartTooltip, type KpiState } from "@/components/part-panel/part-panel.component";
import { PARTS } from "@/config/parts";
import { useThemeContext } from "@/hooks/theme.context";
import { HEAT_RAMP, heatColour, normalise, repairRateRange } from "@/lib/part-kpis";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL ?? "/";
const MODEL_URL = `${BASE}models/car.glb`;
const DRACO_PATH = `${BASE}draco/`;
const PART_IDS = PARTS.map((part) => part.id);

function ToggleButton({
    pressed,
    onClick,
    icon,
    label,
}: {
    pressed?: boolean;
    onClick: () => void;
    icon: ReactNode;
    label: string;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-pressed={pressed}
            className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-200 font-semibold leading-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                pressed ? "border-brand bg-brand text-on-brand" : "border-border bg-card text-foreground hover:bg-hover",
            )}
        >
            {icon}
            <span className="hidden sm:inline">{label}</span>
        </button>
    );
}

interface RepairInsightsViewProps {
    kpiState: KpiState;
    onRetry: () => void;
    /** Optional strip shown above the header (used by the demo preview). */
    banner?: ReactNode;
}

/** The whole page: header, 3D viewer and side panel. Data arrives through `kpiState`. */
export function RepairInsightsView({ kpiState, onRetry, banner }: RepairInsightsViewProps) {
    const { isDark, toggleTheme } = useThemeContext();
    const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
    const [panelHoverPartId, setPanelHoverPartId] = useState<string | null>(null);
    const [heatmapOn, setHeatmapOn] = useState(true);
    const [xray, setXray] = useState(false);
    const [resetSignal, setResetSignal] = useState(0);
    const [modelInfo, setModelInfo] = useState<ModelInfo | null>(null);

    const range = useMemo(() => (kpiState.status === "ready" ? repairRateRange(kpiState.kpis, PART_IDS) : null), [kpiState]);

    const heatColours = useMemo(() => {
        if (kpiState.status !== "ready" || !range) return null;
        const colours = new Map<string, string>();
        for (const id of PART_IDS) {
            const rate = kpiState.kpis.get(id)?.repairRate;
            if (typeof rate === "number") colours.set(id, heatColour(normalise(rate, range)));
        }
        return colours;
    }, [kpiState, range]);

    const renderTooltip = useCallback((partId: string) => <PartTooltip partId={partId} state={kpiState} />, [kpiState]);

    const missingParts = modelInfo ? PART_IDS.filter((id) => !modelInfo.partIds.includes(id)) : [];

    return (
        <div className="flex h-screen min-h-[600px] flex-col bg-background text-foreground">
            {banner}
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-6">
                <div className="flex items-center gap-3">
                    <div className="flex size-9 items-center justify-center rounded-lg bg-brand text-on-brand">
                        <CarFront size={20} aria-hidden />
                    </div>
                    <div>
                        <h1 className="text-page-title font-page-title leading-600 text-emphasis-foreground">Repair insights</h1>
                        <p className="text-page-subtitle font-page-subtitle leading-300 text-muted-foreground">
                            Explore repair rates and costs by part, right on the car
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <ToggleButton pressed={heatmapOn} onClick={() => setHeatmapOn((v) => !v)} icon={<Flame size={16} aria-hidden />} label="Heatmap" />
                    <ToggleButton pressed={xray} onClick={() => setXray((v) => !v)} icon={<ScanEye size={16} aria-hidden />} label="X-ray" />
                    <ToggleButton onClick={() => setResetSignal((n) => n + 1)} icon={<RotateCcw size={16} aria-hidden />} label="Reset view" />
                    <button
                        type="button"
                        onClick={toggleTheme}
                        className="rounded-lg border border-border bg-card p-2 text-foreground hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
                    >
                        {isDark ? <Sun size={16} /> : <Moon size={16} />}
                    </button>
                </div>
            </header>

            <main className="grid min-h-0 flex-1 grid-cols-1 gap-4 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_360px]">
                <section className="relative min-h-[420px] overflow-hidden rounded-2xl border border-border bg-muted shadow-container-4">
                    <CarViewer
                        modelUrl={MODEL_URL}
                        dracoPath={DRACO_PATH}
                        heat={heatmapOn ? heatColours : null}
                        xray={xray}
                        isDark={isDark}
                        selectedPartId={selectedPartId}
                        externalHoverPartId={panelHoverPartId}
                        resetSignal={resetSignal}
                        onSelect={setSelectedPartId}
                        onModelReady={setModelInfo}
                        renderTooltip={renderTooltip}
                    >
                        {modelInfo && (
                            <div className="pointer-events-none absolute left-4 top-4 z-10 flex flex-col items-start gap-2">
                                {modelInfo.source === "placeholder" ? (
                                    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/90 px-3 py-1 text-200 text-muted-foreground backdrop-blur">
                                        <Box size={14} aria-hidden /> Placeholder car. Add public/models/car.glb to use your model.
                                    </span>
                                ) : (
                                    missingParts.length > 0 && (
                                        <span className="rounded-full border border-border bg-card/90 px-3 py-1 text-200 text-muted-foreground backdrop-blur">
                                            {missingParts.length} part{missingParts.length > 1 ? "s" : ""} not found in the model
                                        </span>
                                    )
                                )}
                            </div>
                        )}
                        {heatmapOn && range && (
                            <div className="pointer-events-none absolute bottom-4 left-4 z-10">
                                <HeatLegend range={range} colours={HEAT_RAMP} />
                            </div>
                        )}
                        <div className="pointer-events-none absolute bottom-4 right-4 z-10 hidden items-center gap-1.5 rounded-full bg-card/80 px-3 py-1 text-200 text-muted-foreground backdrop-blur md:inline-flex">
                            <MousePointerClick size={14} aria-hidden /> Drag to rotate · Scroll to zoom · Click a part
                        </div>
                    </CarViewer>
                </section>

                <PartPanel
                    state={kpiState}
                    onRetry={onRetry}
                    selectedPartId={selectedPartId}
                    onSelect={setSelectedPartId}
                    onHoverPart={setPanelHoverPartId}
                    heat={heatColours}
                    range={range}
                    modelInfo={modelInfo}
                />
            </main>
        </div>
    );
}

