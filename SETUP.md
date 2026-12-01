# Repair insights: 3D car app (Fabric Apps / Rayfin)

An interactive 3D car. Hover a part to highlight it and see its repair KPIs, click it for details, switch on the heatmap to colour every part by repair rate, and use X-ray to see parts inside the body. All KPI values come live from your Power BI semantic model through a Rayfin connector.

Built on the Rayfin **Data App** template (`npx rayfin init --template dataapp`), React + Vite + Three.js.

## What's where

| File | What it does |
|---|---|
| `src/config/parts.ts` | The part catalogue: part IDs, labels, categories. **Part IDs link the 3D model to the data.** |
| `src/queries/car/part-kpis.dax` | The one DAX query: one row per part with its KPIs. |
| `src/queries/car/part-kpis.ts` | Connector name (`repairModel`) and column mapping for that query. |
| `src/App.tsx` | Runs the query and turns the result into a lookup by part ID. |
| `src/components/repair-insights.view.tsx` | Page layout: header, toggles, 3D viewer, side panel. |
| `src/components/car-viewer/car-scene.ts` | Three.js scene: picking, outlines, heatmap colours, X-ray, camera moves. |
| `src/components/car-viewer/placeholder-car.ts` | Stand-in car used until `public/models/car.glb` exists. |
| `src/components/part-panel/part-panel.component.tsx` | Details card, ranked parts list, tooltip, legend. |
| `public/draco/` | Decoder for Draco-compressed models. |

## 1. Before you start

- Fabric Apps (preview) enabled for you in the Fabric admin portal (Tenant settings → Fabric apps).
- The **Semantic Model Execute Queries REST API** tenant setting enabled (Integration settings).
- **Build** and **Read** permission on the semantic model, which must be on a Fabric or Power BI capacity.
- Contributor (or higher) on the workspace the app will live in.
- Node.js 22.

```bash
npm install
npx rayfin login
```

## 2. Connect your semantic model

```bash
# Find the model's IDs (or take them from its URL: /groups/<workspaceId>/datasets/<itemId>/...)
npx rayfin connector search "<model name>" --all-workspaces --type fabric-semanticmodel --json

# Register it under the name the app expects
npx rayfin connector add --type fabric-semanticmodel --name repairModel --workspace-id <workspaceId> --item-id <itemId>
```

Skip the `npm install` line `connector add` prints; the template already has those packages.

## 3. Point the query at your tables and measures

The DAX uses placeholder names (`'Part'[Part ID]`, `[Repair Rate]`, `[Repair Rate PY]`, `[Repair Count]`, `[Avg Repair Cost]`, `[Warranty Claims]`).

1. Look up your real names:
   ```bash
   npx fabric-app-semantic-model-tools query-schema --search "part repair warranty"
   ```
2. Edit `src/queries/car/part-kpis.dax`.
3. Run it and note the exact output column names:
   ```bash
   npx fabric-app-semantic-model-tools run-dax-query --dax src/queries/car/part-kpis.dax --alias repairModel
   ```
4. Put those names as the keys in `columnMetadata` in `src/queries/car/part-kpis.ts`. Keep the `name` values as they are.

**Part IDs must match.** The part column must return the IDs in `src/config/parts.ts` (`TYRES`, `BRAKES_FRONT`, `ENGINE`…, case doesn't matter). If your model uses its own part codes, add a mapping column or table in the model, or change the IDs in `parts.ts` to yours. A part with no row shows "No data for this part"; a missing measure shows "–".

If anything is off, the side panel shows the connector's error message and a retry button.

## 4. Run it locally

```bash
npm run dev
```

Open the app item in the Fabric portal and add `&devUri=http://localhost:5173` to the end of its URL. You'll see your local code with real sign-in and data.

## 5. Deploy

```bash
npx rayfin up --workspace-uri "<workspace URL>"
# later, frontend-only changes:
npx rayfin up staticapp deploy
```

Users need access to the workspace and Build/Read on the semantic model. Queries run as the signed-in user, so row-level security still applies.

## 6. Use your own car model

1. Generate the car from a photo (Meshy, Tripo, Rodin…), then open it in Blender.
2. Split out each interactive part and **name the object (or its parent) with the part ID**. Anything after `_` or `.` is ignored, so `TYRES_FL`, `TYRES_FR`, `BRAKES_FRONT_L` and `ENGINE.001` all work, and all four tyres share one set of KPIs.
3. Reduce polygons (Decimate) and export as **binary glTF (.glb)**. Draco compression is fine.
4. Save it as `public/models/car.glb`.

The viewer scales the model to a standard size and puts it on the ground automatically. It matches parts by name, and anything without a part name counts as body (it fades in X-ray mode). A chip in the top-left shows how many catalogue parts weren't found in the model.

## Adding or changing parts

Edit `PARTS` in `src/config/parts.ts`, name the matching objects in the model, and make sure the DAX returns a row with that ID.

## Notes

- `npm test` reports one failing test, `src/main.spec.tsx` (translation timing). It fails the same way on an untouched Data App template, so it isn't caused by this app.
- The template's agent instructions (`AGENTS.md`, `.agents/skills/`) are kept, so GitHub Copilot CLI or Claude Code can keep working on the project.

## Working with Claude Code in VS Code

The project is set up for Claude Code as a Fabric app agent:

| File | Purpose |
|---|---|
| `CLAUDE.md` | Loads the template's `AGENTS.md` plus Claude-specific rules (ask before deploying, never read secrets). |
| `.claude/skills/` | The Rayfin skills (DAX authoring, schema discovery, visuals, connectors…). Refresh with `npm run sync:claude`. |
| `.mcp.json` | Starts the Rayfin MCP server (Rayfin SDK and CLI docs). |
| `.claude/settings.json` | Enables that server; read-only and build commands run freely, deploys and connector changes ask first. |

1. Install the **Claude Code** extension in VS Code and sign in.
2. Open this folder in VS Code, open a terminal, and run `npm install` and `npx rayfin login`.
3. Open Claude Code. Approve the `rayfin` MCP server if asked, and check it with `/mcp`.
4. Ask for what you want, for example: *"Connect the semantic model in workspace X called Y as repairModel, find the part and repair measures, and update part-kpis.dax so the app shows real data."*

To start a brand-new Fabric app with the agent, scaffold it with `npm create @microsoft/rayfin@latest -- <name> --template dataapp`, then copy `CLAUDE.md`, `.claude/` and `scripts/sync-claude-skills.mjs` into it and run `node scripts/sync-claude-skills.mjs`.
