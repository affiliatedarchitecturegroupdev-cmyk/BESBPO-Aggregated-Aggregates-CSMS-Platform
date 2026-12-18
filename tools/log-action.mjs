// Append an agent action to .metrics/actions.jsonl. Usage:
//   node tools/log-action.mjs <action> <task> "note"
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const [action, task, note = ""] = process.argv.slice(2);
if (!action || !task) {
  console.error('Usage: node tools/log-action.mjs <action> <task> "note"');
  process.exit(1);
}

let totals = null;
if (existsSync(".metrics/snapshots")) {
  const names = readdirSync(".metrics/snapshots")
    .filter((name) => name.endsWith(".json"))
    .sort();
  if (names.length > 0) totals = JSON.parse(readFileSync(join(".metrics/snapshots", names.at(-1)), "utf8")).totals;
}

mkdirSync(".metrics", { recursive: true });
appendFileSync(".metrics/actions.jsonl", `${JSON.stringify({ at: new Date().toISOString(), action, task, note, totals })}\n`);
console.log(`logged ${action} ${task}`);
