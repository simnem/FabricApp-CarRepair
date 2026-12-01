import type { DataTable } from "@microsoft/fabric-visuals-core";
import { COST_CURRENCY } from "@/config/parts";
import { PART_KPI_FIELDS } from "@/queries/car/part-kpis";

export interface PartKpi {
    readonly partId: string;
    readonly repairRate: number | null;
    readonly repairRatePY: number | null;
    readonly repairs: number | null;
    readonly avgRepairCost: number | null;
    readonly warrantyClaims: number | null;
}

export type PartKpiMap = ReadonlyMap<string, PartKpi>;

function toNumber(value: unknown): number | null {
    if (value === null || value === undefined || value === "") return null;
    const n = typeof value === "number" ? value : Number(value);
    return Number.isFinite(n) ? n : null;
}

/**
 * Turns the part KPI query result (after `toDataTable`) into a lookup keyed by part ID,
 * so hovering a part is an O(1) read with no query.
 *
 * Throws when the part ID column is missing: that means `columnMetadata` keys don't match
 * the DAX output names, and the caller shows it as a setup error.
 */
export function toPartKpiMap(table: DataTable): PartKpiMap {
    const index = (name: string) => table.columns.findIndex((col) => col.name === name);
    const idCol = index(PART_KPI_FIELDS.partId);
    if (idCol < 0) {
        const found = table.columns.map((col) => col.name).join(", ");
        throw new Error(
            `The part KPI query returned no "${PART_KPI_FIELDS.partId}" column (found: ${found}). ` +
                "Update the columnMetadata keys in src/queries/car/part-kpis.ts to the exact DAX output names.",
        );
    }

    const cols = {
        repairRate: index(PART_KPI_FIELDS.repairRate),
        repairRatePY: index(PART_KPI_FIELDS.repairRatePY),
        repairs: index(PART_KPI_FIELDS.repairs),
        avgRepairCost: index(PART_KPI_FIELDS.avgRepairCost),
        warrantyClaims: index(PART_KPI_FIELDS.warrantyClaims),
    };
    const read = (row: readonly unknown[], col: number) => (col < 0 ? null : toNumber(row[col]));

    const map = new Map<string, PartKpi>();
    for (const row of table.rows) {
        const rawId = row[idCol];
        if (rawId === null || rawId === undefined) continue;
        const partId = String(rawId).trim().toUpperCase();
        map.set(partId, {
            partId,
            repairRate: read(row, cols.repairRate),
            repairRatePY: read(row, cols.repairRatePY),
            repairs: read(row, cols.repairs),
            avgRepairCost: read(row, cols.avgRepairCost),
            warrantyClaims: read(row, cols.warrantyClaims),
        });
    }
    return map;
}

export interface RepairRateRange {
    readonly min: number;
    readonly max: number;
}

export function repairRateRange(kpis: PartKpiMap, partIds: readonly string[]): RepairRateRange | null {
    const values = partIds
        .map((id) => kpis.get(id)?.repairRate)
        .filter((v): v is number => typeof v === "number");
    if (values.length === 0) return null;
    return { min: Math.min(...values), max: Math.max(...values) };
}

/** 0..1 position of a value within the range; a flat range sits in the middle. */
export function normalise(value: number, range: RepairRateRange): number {
    if (range.max === range.min) return 0.5;
    return (value - range.min) / (range.max - range.min);
}

// Sequential one-hue ramp (orange, light -> dark) for repair-rate magnitude.
// Orange keeps it apart from the blue used for hover and selection.
export const HEAT_RAMP = ["#fcd9c4", "#f8b089", "#f47230", "#d0561b", "#a63f0f"] as const;

function hexToRgb(hex: string): [number, number, number] {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Colour on the heat ramp for a 0..1 position. */
export function heatColour(t: number): string {
    const clamped = Math.min(1, Math.max(0, t));
    const scaled = clamped * (HEAT_RAMP.length - 1);
    const i = Math.min(HEAT_RAMP.length - 2, Math.floor(scaled));
    const f = scaled - i;
    const a = hexToRgb(HEAT_RAMP[i]);
    const b = hexToRgb(HEAT_RAMP[i + 1]);
    const mix = a.map((c, k) => Math.round(c + (b[k] - c) * f));
    return `#${mix.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

const percent = new Intl.NumberFormat(undefined, { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });
const integer = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
const currency = new Intl.NumberFormat(undefined, { style: "currency", currency: COST_CURRENCY, maximumFractionDigits: 0 });
const points = new Intl.NumberFormat(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: "exceptZero" });

const DASH = "–";

export const formatKpi = {
    percent: (v: number | null | undefined) => (v === null || v === undefined ? DASH : percent.format(v)),
    integer: (v: number | null | undefined) => (v === null || v === undefined ? DASH : integer.format(v)),
    currency: (v: number | null | undefined) => (v === null || v === undefined ? DASH : currency.format(v)),
    /** Change in percentage points, e.g. 0.031 - 0.025 -> "+0.6 pp". */
    pointsChange: (current: number | null, previous: number | null) =>
        current === null || previous === null ? null : `${points.format((current - previous) * 100)} pp`,
};
