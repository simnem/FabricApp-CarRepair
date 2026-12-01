import { useCallback, useMemo } from "react";
import type { KpiState } from "@/components/part-panel/part-panel.component";
import { RepairInsightsView } from "@/components/repair-insights.view";
import { useSemanticModelQuery } from "@/hooks/use-semantic-model-query";
import { toPartKpiMap } from "@/lib/part-kpis";
import { toDataTable } from "@/lib/to-data-table";
import { partKpisQuery } from "@/queries/car";

/** Loads part KPIs from the semantic model and hands them to the page. */
function App() {
    const { connection, query, columnMetadata } = partKpisQuery();
    const { data, isLoading, refetch } = useSemanticModelQuery({ connection, query });

    const kpiState: KpiState = useMemo(() => {
        if (isLoading || !data) return { status: "loading" };
        if (data.status === "error") return { status: "error", category: data.error.category, message: data.error.message };
        try {
            return { status: "ready", kpis: toPartKpiMap(toDataTable(data.table, columnMetadata)) };
        } catch (err) {
            return { status: "error", category: "setup", message: err instanceof Error ? err.message : String(err) };
        }
    }, [data, isLoading, columnMetadata]);

    const retry = useCallback(() => void refetch(), [refetch]);

    return <RepairInsightsView kpiState={kpiState} onRetry={retry} />;
}

export default App;
