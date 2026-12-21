#!/usr/bin/env node
const args = new Map();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i].replace(/^--/, ""), process.argv[i + 1]);

const baseUrl = (args.get("base-url") ?? process.env.LOAD_BASE_URL ?? "http://127.0.0.1:8787").replace(/\/$/, "");
const scenario = args.get("scenario") ?? "feed";
const p95Budget = Number(args.get("p95-ms") ?? (scenario === "feed" ? 300 : 500));
const maxErrorRate = Number(args.get("error-rate") ?? 0.01);
const timeoutMs = Number(args.get("timeout-ms") ?? 5000);
const durationSeconds = Number(args.get("duration") ?? 60);
const requestsPerUser = Number(args.get("requests") ?? 1);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const percentile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)] ?? 0;

async function firstProduct() {
  const response = await fetch(`${baseUrl}/v1/catalogue/products?limit=1`, { signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) throw new Error(`cannot read a product: HTTP ${response.status}`);
  const body = await response.json();
  return body.items?.[0]?.id ?? body.products?.[0]?.id ?? "cement";
}

async function feedRequest() {
  return fetch(`${baseUrl}/v1/catalogue/products?limit=24`, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
  });
}

let checkoutProduct = args.get("product") ?? null;
async function checkoutRequest() {
  checkoutProduct ??= await firstProduct();
  return fetch(`${baseUrl}/v1/quotes/price`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ lines: [{ productId: checkoutProduct, quantity: 10, labourInLoan: true }] }),
    signal: AbortSignal.timeout(timeoutMs),
  });
}

async function measure(request) {
  const started = performance.now();
  let status = 0;
  try {
    const response = await request();
    status = response.status;
    await response.arrayBuffer();
  } catch {
    status = -1;
  }
  return { ms: performance.now() - started, status };
}

async function runFeed() {
  const concurrency = Number(args.get("concurrency") ?? 5000);
  const thinkTime = Number(args.get("think-time-ms") ?? 0);
  const rampMs = Number(args.get("ramp-ms") ?? 0);
  const deadline = performance.now() + durationSeconds * 1000;
  const results = await Promise.all(
    Array.from({ length: concurrency }, async (_, index) => {
      if (rampMs > 0) await sleep((rampMs / concurrency) * index);
      const user = [];
      if (thinkTime <= 0) {
        for (let i = 0; i < requestsPerUser; i += 1) user.push(await measure(feedRequest));
        return user;
      }
      while (performance.now() < deadline) {
        user.push(await measure(feedRequest));
        const left = deadline - performance.now();
        if (left <= 0) break;
        await sleep(Math.min(thinkTime, left));
      }
      return user;
    }),
  );
  return results.flat();
}

async function runCheckout() {
  const ratePerHour = Number(args.get("rate-per-hour") ?? 200);
  const total = Math.max(1, Math.ceil((ratePerHour * durationSeconds) / 3600));
  const gap = (durationSeconds * 1000) / total;
  const results = [];
  const started = performance.now();
  for (let i = 0; i < total; i += 1) {
    const due = started + i * gap;
    const wait = due - performance.now();
    if (wait > 0) await sleep(wait);
    results.push(await measure(checkoutRequest));
  }
  return results;
}

function report(label, results, elapsedMs) {
  const sorted = results.map((result) => result.ms).sort((a, b) => a - b);
  const errors = results.filter((result) => result.status < 200 || result.status >= 300);
  const errorRate = errors.length / results.length;
  const p95 = percentile(sorted, 95);
  const byStatus = results.reduce((acc, result) => {
    acc[result.status] = (acc[result.status] ?? 0) + 1;
    return acc;
  }, {});
  console.log(`\n${label}`);
  console.log(`  requests      ${results.length}`);
  console.log(`  elapsed       ${(elapsedMs / 1000).toFixed(2)} s`);
  console.log(`  throughput    ${(results.length / (elapsedMs / 1000)).toFixed(1)} req/s`);
  console.log(`  p50 / p95/p99 ${percentile(sorted, 50).toFixed(0)} / ${p95.toFixed(0)} / ${percentile(sorted, 99).toFixed(0)} ms`);
  console.log(`  errors        ${errors.length} (${(errorRate * 100).toFixed(2)}%)`);
  console.log(`  status        ${JSON.stringify(byStatus)}`);
  const failed = p95 > p95Budget || errorRate > maxErrorRate;
  console.log(`  p95 budget    ${p95Budget} ms ${p95 <= p95Budget ? "PASS" : "FAIL"}`);
  console.log(`  error budget  ${(maxErrorRate * 100).toFixed(1)}% ${errorRate <= maxErrorRate ? "PASS" : "FAIL"}`);
  if (failed) process.exitCode = 1;
}

const started = performance.now();
const results = scenario === "checkout" ? await runCheckout() : await runFeed();
report(
  scenario === "checkout" ? `Checkout pricing at ${args.get("rate-per-hour") ?? 200}/hour` : "Feed users",
  results,
  performance.now() - started,
);
