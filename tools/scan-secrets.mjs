#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { extname } from "node:path";

const SKIP_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".ico",
  ".woff",
  ".woff2",
  ".ttf",
  ".zip",
  ".pdf",
  ".mp4",
  ".snap",
]);
const SKIP_FILES = new Set(["pnpm-lock.yaml", "package-lock.json", "yarn.lock"]);
const MAX_BYTES = 1_500_000;

const patterns = [
  { name: "private key", re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/ },
  { name: "GitHub token", re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b/ },
  { name: "GitHub fine-grained token", re: /\bgithub_pat_[A-Za-z0-9_]{30,}\b/ },
  { name: "OpenAI key", re: /\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}\b/ },
  { name: "AWS access key", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: "Slack token", re: /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/ },
  { name: "Resend key", re: /\bre_[A-Za-z0-9]{24,}\b/ },
  { name: "Supabase service role key", re: /SUPABASE_SERVICE_ROLE_KEY\s*[:=]\s*['"]?[A-Za-z0-9._-]{30,}/ },
  { name: "Nedbank client secret", re: /NEDBANK_CLIENT_SECRET\s*[:=]\s*['"]?[A-Za-z0-9._-]{16,}/ },
  { name: "JWT", re: /\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\b/ },
  {
    name: "credential assignment",
    re: /\b(?:api[_-]?key|client[_-]?secret|password|access[_-]?token)\s*[:=]\s*['"][A-Za-z0-9_\-./+]{32,}['"]/i,
  },
];

const placeholders =
  /(example|sample|dummy|placeholder|replace_?me|change_?me|dev-only|mock|test-secret|process\.env|\$\{|your[-_]|xxx|redacted)/i;

const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
const findings = [];

for (const file of files) {
  if (SKIP_FILES.has(file) || SKIP_EXTENSIONS.has(extname(file).toLowerCase())) continue;
  let text;
  try {
    const buffer = readFileSync(file);
    if (buffer.byteLength > MAX_BYTES) continue;
    if (buffer.includes(0)) continue;
    text = buffer.toString("utf8");
  } catch {
    continue;
  }
  const lines = text.split("\n");
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.length > 4_000 || placeholders.test(line)) continue;
    for (const pattern of patterns) {
      if (pattern.re.test(line)) findings.push({ file, line: index + 1, rule: pattern.name });
    }
  }
}

if (findings.length > 0) {
  console.error(`Secret scan failed: ${findings.length} possible secret(s) in tracked files.`);
  for (const finding of findings) console.error(`  ${finding.file}:${finding.line}  ${finding.rule}`);
  console.error("Remove the value, rotate the credential, and keep it in Cloudflare secrets or GitHub Actions secrets.");
  process.exit(1);
}

console.log(`Secret scan passed: ${files.length} tracked files checked.`);
