// Render per-environment Wrangler configs and deploy the API, storefront and console.
// Usage: node infra/cloudflare/deploy.mjs <dev|staging|production> [--dry-run] [--skip-build]
// Requires infra/cloudflare/projects.json (see bootstrap.mjs) and CLOUDFLARE_API_TOKEN.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const ENVIRONMENTS = ["dev", "staging", "production"];
const args = process.argv.slice(2);
const env = args.find((arg) => !arg.startsWith("--"));
const dryRun = args.includes("--dry-run");
const skipBuild = args.includes("--skip-build");

if (!env || !ENVIRONMENTS.includes(env)) {
  console.error(`usage: node infra/cloudflare/deploy.mjs <${ENVIRONMENTS.join("|")}> [--dry-run] [--skip-build]`);
  process.exit(1);
}

const projects = JSON.parse(readFileSync("infra/cloudflare/projects.json", "utf8"));
const project = projects[env];
if (!project) {
  console.error(`no projects.json entry for ${env}; run bootstrap.mjs first`);
  process.exit(1);
}

const render = (template, values) => {
  let text = readFileSync(`infra/cloudflare/templates/${template}`, "utf8");
  for (const [key, value] of Object.entries(values)) text = text.replaceAll(`__${key}__`, value);
  return text;
};

const configs = {
  api: {
    dir: "apps/api",
    template: "api.wrangler.jsonc",
    values: { ENV: env, D1_ID: project.d1.id, KV_ID: project.kv.api.id },
  },
  web: {
    dir: "apps/web",
    template: "web.wrangler.jsonc",
    values: { ENV: env, SESSION_KV_ID: project.kv.web.id },
  },
  console: {
    dir: "apps/console",
    template: "console.wrangler.jsonc",
    values: { ENV: env, SESSION_KV_ID: project.kv.console.id },
  },
};

const rendered = {};
for (const [name, config] of Object.entries(configs)) {
  const path = resolve(config.dir, `.wrangler-deploy/${env}.jsonc`);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, render(config.template, config.values));
  rendered[name] = path;
  console.log(`rendered ${path}`);
}

const run = (command, commandArgs, options = {}) => {
  const printable = [command, ...commandArgs].join(" ");
  console.log(`\n$ ${printable}`);
  if (dryRun) return;
  execFileSync(command, commandArgs, { ...options, stdio: options.input ? ["pipe", "inherit", "inherit"] : "inherit" });
};

const wrangler = (cwd, commandArgs, input) => {
  run("pnpm", ["exec", "wrangler", ...commandArgs], { cwd, ...(input ? { input } : {}) });
};

wrangler("apps/api", ["d1", "migrations", "apply", "DB", "--remote", "-c", rendered.api]);
wrangler("apps/api", ["deploy", "-c", rendered.api]);

if (!skipBuild) {
  run("pnpm", ["--filter", "@csms/web", "build"], { env: { ...process.env, API_URL: project.apiUrl } });
  run("pnpm", ["--filter", "@csms/console", "build"], { env: { ...process.env, API_URL: project.apiUrl } });
}
wrangler("apps/web", ["deploy", "-c", rendered.web]);
wrangler("apps/console", ["deploy", "-c", rendered.console]);

if (process.env.SESSION_SECRET) {
  for (const name of ["api", "web", "console"]) {
    wrangler(configs[name].dir, ["secret", "put", "SESSION_SECRET", "-c", rendered[name]], `${process.env.SESSION_SECRET}\n`);
  }
} else {
  console.log("\nSESSION_SECRET not set; existing secret (if any) is unchanged");
}

if (process.env.PAYOUT_SECRET) {
  wrangler(configs.api.dir, ["secret", "put", "PAYOUT_SECRET", "-c", rendered.api], `${process.env.PAYOUT_SECRET}\n`);
} else {
  console.log("PAYOUT_SECRET not set; creator bank details fall back to SESSION_SECRET");
}

for (const name of ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"]) {
  if (process.env[name]) wrangler(configs.api.dir, ["secret", "put", name, "-c", rendered.api], `${process.env[name]}\n`);
}

console.log(`\n${dryRun ? "[dry-run] " : ""}deployed ${env}: api ${project.apiUrl}`);
