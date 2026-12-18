// Usage: node tools/make-increment.mjs <name> "<summary>" <dir-with-changed-files>
// Builds increments/<seq>-<name>/ with INCREMENT.json (what it applies to, files added/changed/removed) ready to zip.
// Rule: an increment contains ONLY new or changed files, mirrors the master folder layout, never contains secrets.

import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const [name, summary, src] = process.argv.slice(2);
if (!name || !summary || !src) {
  console.error('usage: make-increment <name> "<summary>" <dir>');
  process.exit(2);
}
const master = JSON.parse(readFileSync("VERSION.json", "utf8"));
const seq = String(readdirSync("increments").filter((d) => /^\d{3}-/.test(d)).length + 1).padStart(3, "0");
const dest = join("increments", `${seq}-${name}`);
mkdirSync(dest, { recursive: true });
const files = [];
(function walk(d) {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    statSync(p).isDirectory() ? walk(p) : files.push(p);
  }
})(src);
const entries = files.map((p) => {
  const rel = relative(src, p);
  const target = join(dest, "files", rel);
  mkdirSync(join(target, ".."), { recursive: true });
  cpSync(p, target);
  return { path: rel, action: existsSync(rel) ? "changed" : "added", sha256: createHash("sha256").update(readFileSync(p)).digest("hex") };
});
writeFileSync(
  join(dest, "INCREMENT.json"),
  JSON.stringify(
    { id: `${seq}-${name}`, summary, appliesToMaster: master.version, createdAt: new Date().toISOString(), files: entries, removed: [] },
    null,
    2,
  ),
);
console.log(`created ${dest} with ${entries.length} file(s). Zip it as csms-increment-${seq}-${name}.zip`);
