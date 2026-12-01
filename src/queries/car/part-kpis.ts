// Part KPIs for the 3D car: one row per part, keyed by the part ID used in the 3D model.
//
// BEFORE FIRST USE — the table, column and measure names in part-kpis.dax are placeholders.
//   1. Register your semantic model under the connector name below:
//        npx rayfin connector add --type fabric-semanticmodel --name repairModel \
//          --workspace-id <workspaceId> --item-id <semanticModelId>
//   2. Find your real names:
//        npx fabric-app-semantic-model-tools query-schema --search "part repair warranty"
//   3. Edit part-kpis.dax, then run it and copy the exact output column names into
//      `columnMetadata` below:
//        npx fabric-app-semantic-model-tools run-dax-query --dax src/queries/car/part-kpis.dax --alias repairModel
//   Keep the `name` aliases unchanged: the app reads columns by those aliases.

import type { ColumnMetadataMap } from "@/lib/to-data-table";
import query from "./part-kpis.dax?raw";

/** Connector name declared in rayfin/rayfin.yml. */
export const connection = "repairModel";

/** Aliases the app reads. Keys in `columnMetadata` map raw DAX output names to these. */
export const PART_KPI_FIELDS = {
    partId: "partId",
    repairRate: "repairRate",
    repairRatePY: "repairRatePY",
    repairs: "repairs",
    avgRepairCost: "avgRepairCost",
    warrantyClaims: "warrantyClaims",
} as const;

export const columnMetadata: ColumnMetadataMap = {
    "Part[Part ID]": { name: PART_KPI_FIELDS.partId, displayName: "Part" },
    "[Repair Rate]": { name: PART_KPI_FIELDS.repairRate, displayName: "Repair rate", format: "0.0%" },
    "[Repair Rate PY]": { name: PART_KPI_FIELDS.repairRatePY, displayName: "Repair rate (PY)", format: "0.0%" },
    "[Repairs]": { name: PART_KPI_FIELDS.repairs, displayName: "Repairs", format: "#,0" },
    "[Avg Repair Cost]": { name: PART_KPI_FIELDS.avgRepairCost, displayName: "Avg repair cost", format: "£#,0" },
    "[Warranty Claims]": { name: PART_KPI_FIELDS.warrantyClaims, displayName: "Warranty claims", format: "#,0" },
};

export interface PartKpisQuery {
    connection: string;
    query: string;
    columnMetadata: ColumnMetadataMap;
}

export function partKpisQuery(): PartKpisQuery {
    return { connection, query, columnMetadata };
}
