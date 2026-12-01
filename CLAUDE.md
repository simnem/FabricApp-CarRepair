# Claude Code instructions

@AGENTS.md

## Working in this project with Claude Code

- This is a Microsoft Fabric App built with Rayfin (Data App template): React + Vite + Three.js.
  Read `SETUP.md` for what the app does and where everything lives.
- The Rayfin skills are in `.claude/skills/` (copied from `.agents/skills/`). Where AGENTS.md links
  to `.agents/skills/...`, the same file is under `.claude/skills/...`.
- The `rayfin` MCP server (`.mcp.json`) is a documentation server for the Rayfin SDK and CLI.
  Use `search_docs` / `get_doc` before guessing an API. The real work happens through the CLI.
- Always run the CLI as `npx rayfin ...` so the project's own version is used.
- The user works on Windows; give PowerShell-friendly commands.

## Fabric actions need the user's go-ahead

- Never run `npx rayfin up` (deploy), `connector add/remove` or `secret` commands without asking first.
  Prefer `npx rayfin up --dry-run` to show what a deploy would do.
- If a command needs sign-in, ask the user to run `npx rayfin login` themselves.
- Never read or print `rayfin/.env*`, `.env.local` or `rayfin/.temp/` (they hold keys and model data).

## This app

- Connector name: `repairModel`. Part KPIs come from `src/queries/car/part-kpis.dax`.
- Part IDs in `src/config/parts.ts` must match both the 3D object names and the model's part ID column.
- No mock data in the app (see AGENTS.md). The demo with sample numbers lives outside this project.
