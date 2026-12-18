// Create the Cloudflare resources each CSMS environment needs and record their ids.
// Usage:
//   CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... node infra/cloudflare/bootstrap.mjs --env all
//   node infra/cloudflare/bootstrap.mjs --env dev --dry-run
// Resources are matched by name, so reruns are safe. Workers are created on first deploy.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const ENVIRONMENTS = ["dev", "staging", "production"];
const PROJECTS = "infra/cloudflare/projects.json";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const envArg = args[args.indexOf("--env") + 1] ?? "all";
const targets = envArg === "all" ? ENVIRONMENTS : [envArg];

if (!targets.every((env) => ENVIRONMENTS.includes(env))) {
  console.error(`unknown environment ${envArg}; use one of ${ENVIRONMENTS.join(", ")}, or all`);
  process.exit(1);
}

const token = process.env.CLOUDFLARE_API_TOKEN;
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
if (!dryRun && (!token || !accountId)) {
  console.error("CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are required (or pass --dry-run)");
  process.exit(1);
}

const api = async (method, path, body) => {
  const response = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json();
  if (!response.ok || payload.success === false) {
    throw new Error(`${method} ${path} failed: ${JSON.stringify(payload.errors ?? payload)}`);
  }
  return payload.result;
};

const findD1 = async (name) => {
  const result = await api("GET", `/accounts/${accountId}/d1/database?name=${encodeURIComponent(name)}`);
  return (result ?? []).find((database) => database.name === name);
};

const findKv = async (title) => {
  const result = await api("GET", `/accounts/${accountId}/storage/kv/namespaces?per_page=100`);
  return (result ?? []).find((namespace) => namespace.title === title);
};

const findR2 = async (name) => {
  const result = await api("GET", `/accounts/${accountId}/r2/buckets`);
  return (result?.buckets ?? []).find((bucket) => bucket.name === name);
};

async function ensure(kind, name, find, create, dryIds) {
  if (dryRun) {
    console.log(`[dry-run] ensure ${kind} ${name}`);
    return { id: dryIds[kind] ?? "00000000-0000-0000-0000-000000000000", name };
  }
  const existing = await find(name);
  if (existing) {
    console.log(`= ${kind} ${name} (${existing.uuid ?? existing.id})`);
    return { id: existing.uuid ?? existing.id, name };
  }
  const created = await create(name);
  console.log(`+ ${kind} ${name} (${created.uuid ?? created.id})`);
  return { id: created.uuid ?? created.id, name };
}

const projects = existsSync(PROJECTS) ? JSON.parse(readFileSync(PROJECTS, "utf8")) : {};

for (const env of targets) {
  console.log(`\n[${env}]`);
  const names = {
    d1: `csms-db-${env}`,
    apiKv: `csms-kv-${env}`,
    webKv: `csms-web-session-${env}`,
    consoleKv: `csms-console-session-${env}`,
    r2: `csms-assets-${env}`,
  };

  const d1 = await ensure("d1", names.d1, findD1, (name) => api("POST", `/accounts/${accountId}/d1/database`, { name }), {
    d1: "00000000-0000-0000-0000-000000000000",
  });
  const apiKv = await ensure("kv", names.apiKv, findKv, (title) => api("POST", `/accounts/${accountId}/storage/kv/namespaces`, { title }), {
    kv: "00000000000000000000000000000000",
  });
  const webKv = await ensure("kv", names.webKv, findKv, (title) => api("POST", `/accounts/${accountId}/storage/kv/namespaces`, { title }), {
    kv: "00000000000000000000000000000000",
  });
  const consoleKv = await ensure(
    "kv",
    names.consoleKv,
    findKv,
    (title) => api("POST", `/accounts/${accountId}/storage/kv/namespaces`, { title }),
    { kv: "00000000000000000000000000000000" },
  );
  const r2 = await ensure("r2", names.r2, findR2, (name) => api("POST", `/accounts/${accountId}/r2/buckets`, { name }), { r2: names.r2 });

  const subdomain = dryRun ? "example" : (await api("GET", `/accounts/${accountId}/workers/subdomain`))?.subdomain;
  projects[env] = {
    accountId: accountId ?? "00000000000000000000000000000000",
    apiUrl: `https://csms-api-${env}.${subdomain}.workers.dev`,
    d1: { name: d1.name, id: d1.id },
    kv: {
      api: { name: apiKv.name, id: apiKv.id },
      web: { name: webKv.name, id: webKv.id },
      console: { name: consoleKv.name, id: consoleKv.id },
    },
    r2: r2.name,
  };
}

if (dryRun) {
  console.log("\n[dry-run] no projects.json written");
} else {
  writeFileSync(PROJECTS, `${JSON.stringify(projects, null, 2)}\n`);
  console.log(`\nwrote ${PROJECTS}`);
}
