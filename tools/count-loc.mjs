// Usage: node tools/count-loc.mjs [dir]  -> files and non-blank lines by type. Used for estimate-vs-actual tracking.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";

const root = process.argv[2] ?? ".";
const skip = new Set(["node_modules", ".git", "dist", ".wrangler", "sources"]);
const rows = {};
(function walk(d) {
  for (const n of readdirSync(d)) {
    if (skip.has(n)) continue;
    const p = join(d, n);
    const s = statSync(p);
    if (s.isDirectory()) walk(p);
    else {
      const e = extname(n) || n;
      const t = readFileSync(p, "utf8");
      rows[e] ??= { files: 0, lines: 0 };
      rows[e].files++;
      rows[e].lines += t.split("\n").filter((l) => l.trim()).length;
    }
  }
})(root);
console.table(rows);
