import { useEffect, useRef, useState, type ReactNode } from "react";
import { CarScene, type ModelInfo } from "./car-scene";

interface CarViewerProps {
    /** URL of the .glb model. When it is missing, a placeholder car is shown. */
    modelUrl: string;
    /** Folder holding the Draco decoder files, for compressed models. */
    dracoPath: string;
    /** Part ID -> colour for the heatmap, or null to show original materials. */
    heat: ReadonlyMap<string, string> | null;
    xray: boolean;
    isDark: boolean;
    selectedPartId: string | null;
    /** A part hovered elsewhere in the UI (e.g. the parts list), highlighted in 3D. */
    externalHoverPartId: string | null;
    /** Increment to send the camera back to its starting view. */
    resetSignal: number;
    onSelect: (partId: string | null) => void;
    onModelReady: (info: ModelInfo) => void;
    renderTooltip: (partId: string) => ReactNode;
    /** Overlays drawn on top of the canvas (legend, hints). */
    children?: ReactNode;
}

export function CarViewer({
    modelUrl,
    dracoPath,
    heat,
    xray,
    isDark,
    selectedPartId,
    externalHoverPartId,
    resetSignal,
    onSelect,
    onModelReady,
    renderTooltip,
    children,
}: CarViewerProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const canvasHostRef = useRef<HTMLDivElement>(null);
    const tooltipRef = useRef<HTMLDivElement>(null);
    const sceneRef = useRef<CarScene | null>(null);
    const [hoveredPartId, setHoveredPartId] = useState<string | null>(null);
    const [webglError, setWebglError] = useState<string | null>(null);

    // Latest callbacks, so the scene is created once and never torn down for a new closure.
    const callbacksRef = useRef({ onSelect, onModelReady });
    useEffect(() => {
        callbacksRef.current = { onSelect, onModelReady };
    }, [onSelect, onModelReady]);

    useEffect(() => {
        const host = canvasHostRef.current;
        if (!host) return;
        let scene: CarScene;
        try {
            scene = new CarScene(host, {
                onHover: setHoveredPartId,
                onPointerMove: (clientX, clientY) => {
                    const tooltip = tooltipRef.current;
                    const container = containerRef.current;
                    if (!tooltip || !container) return;
                    const rect = container.getBoundingClientRect();
                    const width = tooltip.offsetWidth;
                    const height = tooltip.offsetHeight;
                    let x = clientX - rect.left + 16;
                    let y = clientY - rect.top + 16;
                    if (x + width > rect.width - 8) x = clientX - rect.left - width - 16;
                    if (y + height > rect.height - 8) y = clientY - rect.top - height - 16;
                    tooltip.style.transform = `translate(${Math.max(8, x)}px, ${Math.max(8, y)}px)`;
                },
                onSelect: (partId) => callbacksRef.current.onSelect(partId),
                onModelReady: (info) => callbacksRef.current.onModelReady(info),
            });
        } catch (err) {
            setWebglError(err instanceof Error ? err.message : String(err)); // eslint-disable-line react-hooks/set-state-in-effect
            return;
        }
        sceneRef.current = scene;
        void scene.loadModel(modelUrl, dracoPath);
        return () => {
            scene.dispose();
            sceneRef.current = null;
        };
    }, [modelUrl, dracoPath]);

    useEffect(() => sceneRef.current?.setHeat(heat), [heat]);
    useEffect(() => sceneRef.current?.setXray(xray), [xray]);
    useEffect(() => sceneRef.current?.setTheme(isDark), [isDark]);
    useEffect(() => sceneRef.current?.setSelected(selectedPartId), [selectedPartId]);
    useEffect(() => sceneRef.current?.setExternalHover(externalHoverPartId), [externalHoverPartId]);
    useEffect(() => {
        if (resetSignal > 0) sceneRef.current?.resetView();
    }, [resetSignal]);

    return (
        <div ref={containerRef} className="relative h-full w-full overflow-hidden">
            <div ref={canvasHostRef} className="absolute inset-0" aria-label="Interactive 3D car. Click a part to see its KPIs." role="img" />
            {webglError && (
                <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-300 leading-300 text-muted-foreground">
                    The 3D view needs WebGL, which isn't available in this browser. The parts list still works.
                </div>
            )}
            {children}
            <div
                ref={tooltipRef}
                className="pointer-events-none absolute left-0 top-0 z-20 w-64 rounded-xl border border-border bg-card/95 p-3 shadow-container-16 backdrop-blur transition-opacity duration-100"
                style={{ opacity: hoveredPartId ? 1 : 0 }}
                role="tooltip"
                aria-hidden={!hoveredPartId}
            >
                {hoveredPartId && renderTooltip(hoveredPartId)}
            </div>
        </div>
    );
}

export type { ModelInfo };
