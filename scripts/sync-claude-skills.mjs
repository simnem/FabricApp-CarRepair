// Copies the Rayfin agent skills (.agents/skills) to where Claude Code looks for them
// (.claude/skills). Run after `npx rayfin init ai-files install` refreshes the skills:
//   npm run sync:claude
import { cpSync, existsSync, rmSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const from = resolve(root, ".agents/skills");
const to = resolve(root, ".claude/skills");

if (!existsSync(from)) {
    console.error("No .agents/skills folder. Run `npx rayfin init ai-files install` first.");
    process.exit(1);
}
rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true });
console.log("Synced Rayfin skills to .claude/skills");
