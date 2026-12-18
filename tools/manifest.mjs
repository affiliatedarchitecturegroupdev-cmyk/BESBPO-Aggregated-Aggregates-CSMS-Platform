// Usage: node tools/manifest.mjs [--check]  -> writes/validates MANIFEST.sha256 (every file in the pack).

import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const root = process.cwd();
const out = join(root, "MANIFEST.sha256");
const files = [];
(function walk(d) {
  for (const n of readdirSync(d).sort()) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) {
      if (n !== "node_modules" && n !== ".git") walk(p);
    } else if (n !== "MANIFEST.sha256") files.push(p);
  }
})(root);
const line = (p) => `${createHash("sha256").update(readFileSync(p)).digest("hex")}  ${relative(root, p)}`;
if (process.argv.includes("--check")) {
  const expected = new Map(
    readFileSync(out, "utf8")
      .trim()
      .split("\n")
      .map((l) => {
        const [h, ...r] = l.split("  ");
        return [r.join("  "), h];
      }),
  );
  let bad = 0;
  for (const p of files) {
    const [h, ...r] = line(p).split("  ");
    const k = r.join("  ");
    if (expected.get(k) !== h) {
      console.log("CHANGED/NEW:", k);
      bad++;
    }
    expected.delete(k);
  }
  for (const k of expected.keys()) {
    console.log("MISSING:", k);
    bad++;
  }
  console.log(bad ? `${bad} difference(s)` : "manifest OK");
  process.exit(bad ? 1 : 0);
} else {
  writeFileSync(out, `${files.map(line).join("\n")}\n`);
  console.log(`wrote MANIFEST.sha256 (${files.length} files)`);
}
