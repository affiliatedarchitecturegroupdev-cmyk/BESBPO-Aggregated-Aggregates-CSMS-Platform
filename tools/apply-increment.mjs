// Usage: node tools/apply-increment.mjs <path-to-unzipped-increment>  -> copies files into this master, verifies hashes, bumps VERSION.json, appends CHANGELOG.

import { createHash } from "node:crypto";
import { appendFileSync, cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const dir = process.argv[2];
const inc = JSON.parse(readFileSync(join(dir, "INCREMENT.json"), "utf8"));
const v = JSON.parse(readFileSync("VERSION.json", "utf8"));
if (inc.appliesToMaster !== v.version) {
  console.error(`increment is for master ${inc.appliesToMaster}, this is ${v.version}`);
  process.exit(1);
}
for (const f of inc.files) {
  const src = join(dir, "files", f.path);
  const h = createHash("sha256").update(readFileSync(src)).digest("hex");
  if (h !== f.sha256) {
    console.error("hash mismatch", f.path);
    process.exit(1);
  }
}
for (const f of inc.files) {
  mkdirSync(dirname(f.path), { recursive: true });
  cpSync(join(dir, "files", f.path), f.path);
}
const [maj, min, pat] = v.version.split(".").map(Number);
v.version = `${maj}.${min}.${pat + 1}`;
v.increments.push(inc.id);
writeFileSync("VERSION.json", `${JSON.stringify(v, null, 2)}\n`);
appendFileSync("CHANGELOG.md", `\n## ${v.version} (${new Date().toISOString().slice(0, 10)}): ${inc.id}\n${inc.summary}\n`);
console.log(`applied ${inc.id}; master is now ${v.version}. Run: node tools/manifest.mjs`);
