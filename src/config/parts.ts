// Part catalogue: the bridge between the 3D model and the semantic model.
//
// Every interactive part has a stable ID. The same ID must appear in two places:
//   1. The 3D model: the object (or a parent group) is named with the ID, e.g. `TYRES`,
//      `TYRES_FL`, `BRAKES_FRONT_L` or `ENGINE.001`. Anything after `_` or `.` is ignored,
//      so several meshes (all four tyres) can share one part and one set of KPIs.
//   2. The semantic model: the part ID column returned by `src/queries/car/part-kpis.dax`.
//
// Add, rename or remove parts here. The label is shown in the UI; the KPI values come
// from the semantic model, never from this file.

export interface PartDefinition {
    /** Stable ID shared by the 3D object names and the semantic model's part ID column. */
    readonly id: string;
    /** User-facing name. */
    readonly label: string;
    /** Grouping shown under the name. */
    readonly category: string;
}

export const PARTS: readonly PartDefinition[] = [
    { id: "BRAKES_FRONT", label: "Front brakes", category: "Brakes" },
    { id: "BRAKES_REAR", label: "Rear brakes", category: "Brakes" },
    { id: "TYRES", label: "Tyres", category: "Wheels & tyres" },
    { id: "SUSPENSION", label: "Suspension", category: "Chassis" },
    { id: "ENGINE", label: "Engine", category: "Powertrain" },
    { id: "EXHAUST", label: "Exhaust", category: "Powertrain" },
    { id: "BATTERY", label: "Battery", category: "Electrical" },
    { id: "HEADLIGHTS", label: "Headlights", category: "Lighting" },
    { id: "TAILLIGHTS", label: "Tail lights", category: "Lighting" },
    { id: "WINDSCREEN", label: "Windscreen", category: "Body & glass" },
];

const PARTS_BY_ID = new Map(PARTS.map((part) => [part.id, part]));

// Longest IDs first so a more specific ID always wins a prefix match.
const IDS_LONGEST_FIRST = [...PARTS.map((part) => part.id)].sort((a, b) => b.length - a.length);

export function getPart(partId: string): PartDefinition | undefined {
    return PARTS_BY_ID.get(partId);
}

/**
 * Resolves a 3D object name to a part ID. Matches the ID exactly, or the ID followed by
 * `_` or `.` (so `BRAKES_FRONT_L` and `TYRES.002` both resolve). Case-insensitive.
 */
export function partIdFromObjectName(name: string): string | undefined {
    const upper = name.trim().toUpperCase();
    for (const id of IDS_LONGEST_FIRST) {
        if (upper === id || upper.startsWith(`${id}_`) || upper.startsWith(`${id}.`)) {
            return id;
        }
    }
    return undefined;
}

/** Currency used to format repair cost values. */
export const COST_CURRENCY = "GBP";
