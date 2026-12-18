#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const allowlistPath = "docs/quality/audit-allowlist.json";
const allowlist = existsSync(allowlistPath) ? JSON.parse(readFileSync(allowlistPath, "utf8")) : { advisories: [] };
const allowed = new Map(allowlist.advisories.map((entry) => [entry.id, entry]));

let raw;
try {
  raw = execFileSync("pnpm", ["audit", "--json"], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
} catch (error) {
  raw = error.stdout ?? "";
}
if (!raw.trim()) {
  console.error("Dependency audit produced no JSON. Run pnpm audit manually.");
  process.exit(1);
}

const report = JSON.parse(raw);
const high = Object.values(report.advisories ?? {}).filter((advisory) => ["high", "critical"].includes(advisory.severity));
const unexpected = [];
const accepted = [];

for (const advisory of high) {
  const id = advisory.github_advisory_id ?? `npm-${advisory.id}`;
  const entry = allowed.get(id);
  if (entry) accepted.push({ ...advisory, id, reason: entry.reason });
  else unexpected.push({ ...advisory, id });
}

if (accepted.length > 0) {
  console.log(`Accepted advisories (${accepted.length}):`);
  for (const advisory of accepted) console.log(`  ${advisory.id} ${advisory.severity} ${advisory.module_name}: ${advisory.reason}`);
}

if (unexpected.length > 0) {
  console.error(
    `\nDependency audit failed: ${unexpected.length} unaccepted high or critical advisor${unexpected.length === 1 ? "y" : "ies"}.`,
  );
  for (const advisory of unexpected) {
    console.error(`  ${advisory.id} ${advisory.severity} ${advisory.module_name} — ${advisory.title}`);
    console.error(`    ${advisory.url}`);
  }
  console.error("\nUpgrade the dependency, or add a reviewed entry to docs/quality/audit-allowlist.json with an owner and review date.");
  process.exit(1);
}

console.log(`\nDependency audit passed: ${high.length} high/critical advisor${high.length === 1 ? "y" : "ies"} reviewed.`);
