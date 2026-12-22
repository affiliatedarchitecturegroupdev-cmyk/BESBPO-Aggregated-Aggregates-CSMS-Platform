import assert from "node:assert/strict";
import { test } from "node:test";
import { addBusinessHours } from "@csms/domain";
import { applyUplift, computeFees, DEFAULT_CONFIG } from "@csms/fee-engine";
import { customerIdForEmail, signSession } from "@csms/shared/auth";
import type { Env } from "../src/env.ts";
import { app } from "../src/index.ts";
import { runCartReminders } from "../src/jobs/cart-reminders.ts";
import { runPriceLockExpiry } from "../src/jobs/price-lock.ts";
import { runPolling, runReconciliation } from "../src/jobs/reconcile.ts";
import { awardLoyaltyForDeliveredOrder } from "../src/loyalty.ts";
import { queueWhatsApp } from "../src/notifications.ts";
import { freshD1 } from "./d1-sqlite.ts";

const SECRET = "test-secret";

const makeEnv = (overrides: Partial<Env> = {}): Env => ({
  DB: freshD1(),
  LENDER: "mock",
  SESSION_SECRET: SECRET,
  ENVIRONMENT: "test",
  ...overrides,
});
const customerToken = () =>
  signSession({ sub: "cust_1", role: "customer", email: "customer@example.com", name: "Test Customer", emailVerified: true }, SECRET);
const staffToken = (role: "agent" | "manager" | "finance" | "mgmt" | "qs") =>
  signSession({ sub: `staff_${role}`, role, email: `${role}@example.com`, amr: ["pwd", "totp"] }, SECRET);

const json = (body: unknown, token?: string): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
  body: JSON.stringify(body),
});

async function createOrder(env: Env, token: string, lines = [{ productId: "ibr", quantity: 60, labourInLoan: true }]) {
  const quoteResponse = await app.request("/v1/quotes", json({ lines }, token), env);
  assert.equal(quoteResponse.status, 201);
  const quote = (await quoteResponse.json()) as { id: string; breakdown: { totalCents: number } };
  const orderResponse = await app.request(
    "/v1/orders",
    json(
      {
        quoteId: quote.id,
        address: { line1: "12 Main Road", town: "Durban", province: "KZN" },
        customer: { email: "customer@example.com", name: "Test Customer" },
      },
      token,
    ),
    env,
  );
  assert.equal(orderResponse.status, 201);
  return { quote, order: (await orderResponse.json()) as { id: string; orderRef: string; totalCents: number } };
}

async function fundOrder(env: Env, token: string, orderRef: string) {
  await app.request(`/v1/loans/${orderRef}/start`, { method: "POST", headers: { authorization: `Bearer ${token}` } }, env);
  await app.request(`/v1/loans/${orderRef}/offers`, { headers: { authorization: `Bearer ${token}` } }, env);
  await app.request(
    `/v1/loans/${orderRef}/accept`,
    json({ offerId: "MOCK-UNSECURED", termMonths: 36, insuranceAccepted: true }, token),
    env,
  );
}

test("health reports the database", async () => {
  const response = await app.request("/health", {}, makeEnv());
  assert.equal(response.status, 200);
  const body = (await response.json()) as { ok: boolean; db: string };
  assert.equal(body.ok, true);
  assert.equal(body.db, "ok");
});

test("catalogue lists 115 products, searches, and returns spec rows", async () => {
  const env = makeEnv();
  const list = await app.request("/v1/catalogue/products?limit=200", {}, env);
  assert.equal(list.status, 200);
  assert.equal(((await list.json()) as { items: unknown[] }).items.length, 115);

  const search = await app.request("/v1/catalogue/products?q=tile", {}, env);
  const found = ((await search.json()) as { items: { name: string }[] }).items;
  assert.ok(found.length > 0);
  assert.ok(found.some((item) => item.name.toLowerCase().includes("tile")));

  const cases = [
    ["cement", "Cement 50 kg 42.5N"],
    ["ceement", "Cement 50 kg 42.5N"],
    ["ibr", "IBR roof sheet 0.5 mm x 6 m"],
    ["tiles", "Floor tile 600 x 600"],
    ["tilez", "Floor tile 600 x 600"],
  ];
  for (const [query, expected] of cases) {
    const response = await app.request(`/v1/catalogue/products?q=${query}`, {}, env);
    const items = ((await response.json()) as { items: { name: string }[] }).items;
    assert.ok(
      items.some((item) => item.name === expected),
      `${query} should find ${expected}`,
    );
  }

  const filtered = await app.request("/v1/catalogue/products?q=tile&dept=decor", {}, env);
  const filteredItems = ((await filtered.json()) as { items: { department: string }[] }).items;
  assert.ok(filteredItems.length > 0);
  assert.ok(filteredItems.every((item) => item.department === "decor"));

  const brands = await app.request("/v1/catalogue/brands", {}, env);
  assert.equal(brands.status, 200);
  const brandItems = ((await brands.json()) as { items: { brand: string; count: number }[] }).items;
  assert.ok(brandItems.some((item) => item.brand === "TileWorks" && item.count > 0));

  const brandFiltered = await app.request("/v1/catalogue/products?brand=TileWorks", {}, env);
  const brandProducts = ((await brandFiltered.json()) as { items: { brand: string }[] }).items;
  assert.ok(brandProducts.length > 0);
  assert.ok(brandProducts.every((item) => item.brand === "TileWorks"));

  const cheapest = await app.request("/v1/catalogue/products?sort=price_asc&limit=5", {}, env);
  const prices = ((await cheapest.json()) as { items: { basePriceCents: number }[] }).items.map((item) => item.basePriceCents);
  assert.deepEqual(
    prices,
    [...prices].sort((a, b) => a - b),
  );

  const detail = await app.request("/v1/catalogue/products/brick", {}, env);
  assert.equal(detail.status, 200);
  const product = (await detail.json()) as { specs: unknown[]; related: unknown[]; basePriceCents: number; brand: string };
  assert.ok(product.basePriceCents > 0);
  assert.equal(product.brand, "BuildMax");
  assert.ok(product.specs.length > 0);
  assert.ok(product.related.length > 0);

  assert.equal((await app.request("/v1/catalogue/products/nope", {}, env)).status, 404);
});

test("headline ranking and price alerts follow staff permissions and notify on a drop", async () => {
  const env = makeEnv();
  const manager = await staffToken("manager");
  const mgmt = await staffToken("mgmt");
  const customer = await customerToken();

  const classes = await app.request("/v1/catalogue/admin/headlines", { headers: { authorization: `Bearer ${manager}` } }, env);
  assert.equal(classes.status, 200);
  const classList = ((await classes.json()) as { classes: { id: string; products: { id: string }[] }[] }).classes;
  const cementClass = classList.find((item) => item.id === "c009");
  assert.ok(cementClass);
  assert.ok(cementClass.products.some((item) => item.id === "cement"));

  const ranked = await app.request(
    "/v1/catalogue/admin/headlines/c009",
    {
      method: "PUT",
      headers: { "content-type": "application/json", authorization: `Bearer ${manager}` },
      body: JSON.stringify({
        items: [
          { productId: "cement", rank: 1, source: "research", note: "Founder headline list" },
          { productId: "g_mcem", rank: 2, source: "manual" },
        ],
      }),
    },
    env,
  );
  assert.equal(ranked.status, 200);

  const publicHeadlines = await app.request("/v1/catalogue/headlines", {}, env);
  const headlineItems = ((await publicHeadlines.json()) as { items: { classId: string; rank: number; product: { id: string } }[] }).items;
  assert.deepEqual(
    headlineItems.filter((item) => item.classId === "c009").map((item) => [item.rank, item.product.id]),
    [
      [1, "cement"],
      [2, "g_mcem"],
    ],
  );

  const wrongClass = await app.request(
    "/v1/catalogue/admin/headlines/c009",
    {
      method: "PUT",
      headers: { "content-type": "application/json", authorization: `Bearer ${manager}` },
      body: JSON.stringify({ items: [{ productId: "tile", rank: 1 }] }),
    },
    env,
  );
  assert.equal(wrongClass.status, 400);

  const alert = await app.request("/v1/price-alerts", json({ productId: "cement", targetPriceCents: 10000 }, customer), env);
  assert.equal(alert.status, 201);
  const alertBody = (await alert.json()) as { id: string; productId: string; targetPriceCents: number };
  assert.equal(alertBody.productId, "cement");
  assert.equal(alertBody.targetPriceCents, 10000);

  const managerPrice = await app.request(
    "/v1/catalogue/admin/products/cement/price",
    {
      method: "PUT",
      headers: { "content-type": "application/json", authorization: `Bearer ${manager}` },
      body: JSON.stringify({ basePriceCents: 9000 }),
    },
    env,
  );
  assert.equal(managerPrice.status, 403);

  const mgmtPrice = await app.request(
    "/v1/catalogue/admin/products/cement/price",
    {
      method: "PUT",
      headers: { "content-type": "application/json", authorization: `Bearer ${mgmt}` },
      body: JSON.stringify({ basePriceCents: 9900, reason: "Supplier decrease" }),
    },
    env,
  );
  assert.equal(mgmtPrice.status, 200);
  assert.equal(((await mgmtPrice.json()) as { alertsNotified: number }).alertsNotified, 1);

  const notes = await app.request("/v1/notifications", { headers: { authorization: `Bearer ${customer}` } }, env);
  const noteItems = ((await notes.json()) as { items: { kind: string; title: string }[] }).items;
  assert.ok(noteItems.some((item) => item.kind === "price" && item.title.includes("Cement")));

  const demand = await app.request("/v1/catalogue/admin/price-alerts", { headers: { authorization: `Bearer ${manager}` } }, env);
  assert.equal(demand.status, 200);
  const demandItems = ((await demand.json()) as { items: { productId: string; activeAlerts: number }[] }).items;
  assert.equal(demandItems.find((item) => item.productId === "cement")?.activeAlerts, 1);

  const cancelled = await app.request(
    `/v1/price-alerts/${alertBody.id}`,
    { method: "DELETE", headers: { authorization: `Bearer ${customer}` } },
    env,
  );
  assert.equal(cancelled.status, 200);
  const after = await app.request("/v1/price-alerts", { headers: { authorization: `Bearer ${customer}` } }, env);
  assert.equal(((await after.json()) as { items: { status: string }[] }).items[0]?.status, "cancelled");
});

test("seven completeness templates expose tiers and prototype quantities", async () => {
  const env = makeEnv();
  const response = await app.request("/v1/catalogue/templates", {}, env);
  assert.equal(response.status, 200);
  const body = (await response.json()) as {
    items: { id: string; status: string; lines: { productId: string; quantity: number; tier: string; productName: string }[] }[];
  };
  assert.equal(body.items.length, 7);
  const roof = body.items.find((item) => item.id === "roof");
  assert.ok(roof);
  assert.equal(roof.lines.find((line) => line.productId === "ibr")?.quantity, 40);
  assert.equal(roof.lines.find((line) => line.productId === "ibr")?.tier, "essential");
  assert.equal(roof.lines.find((line) => line.productId === "insul")?.tier, "optional");
  assert.ok(roof.lines.every((line) => line.productName.length > 0));

  const sized = await app.request("/v1/catalogue/templates/roof?n=80", {}, env);
  assert.equal(sized.status, 200);
  const sizedBody = (await sized.json()) as { values: { n: number }; lines: { productId: string; quantity: number }[] };
  assert.equal(sizedBody.values.n, 80);
  assert.equal(sizedBody.lines.find((line) => line.productId === "ibr")?.quantity, 80);

  assert.equal((await app.request("/v1/catalogue/templates/nope", {}, env)).status, 404);
});

test("template builder hides drafts, records validation role and keeps QS precedence", async () => {
  const env = makeEnv();
  const mgmt = await staffToken("mgmt");
  const qs = await staffToken("qs");
  const auth = (token: string) => ({ authorization: `Bearer ${token}` });
  const write = (token: string, body: unknown) => ({
    method: "PUT",
    headers: { ...auth(token), "content-type": "application/json" },
    body: JSON.stringify(body),
  });

  const admin = await app.request("/v1/admin/templates", { headers: auth(mgmt) }, env);
  assert.equal(admin.status, 200);
  const adminBody = (await admin.json()) as { items: { id: string; status: string; validatedRole: string | null }[] };
  assert.equal(adminBody.items.length, 7);
  assert.ok(adminBody.items.every((item) => item.status === "validated" && item.validatedRole === "qs"));

  const blocked = await app.request("/v1/admin/templates/roof", write(mgmt, { values: { n: 41 } }), env);
  assert.equal(blocked.status, 409);

  const edited = await app.request("/v1/admin/templates/roof", write(qs, { values: { n: 41 } }), env);
  assert.equal(edited.status, 200);
  assert.equal(((await edited.json()) as { status: string }).status, "draft");

  const hidden = await app.request("/v1/catalogue/templates", {}, env);
  const hiddenBody = (await hidden.json()) as { items: { id: string }[] };
  assert.equal(hiddenBody.items.length, 6);
  assert.ok(!hiddenBody.items.some((item) => item.id === "roof"));
  assert.equal((await app.request("/v1/catalogue/templates/roof", {}, env)).status, 404);

  const mgmtValidated = await app.request("/v1/admin/templates/roof/validate", { method: "POST", headers: auth(mgmt) }, env);
  assert.equal(mgmtValidated.status, 200);
  assert.equal(((await mgmtValidated.json()) as { validatedRole: string }).validatedRole, "mgmt");
  const visible = await app.request("/v1/catalogue/templates/roof", {}, env);
  assert.equal(visible.status, 200);
  const visibleBody = (await visible.json()) as { lines: { productId: string; quantity: number }[] };
  assert.equal(visibleBody.lines.find((line) => line.productId === "ibr")?.quantity, 41);

  const qsValidated = await app.request("/v1/admin/templates/roof/validate", { method: "POST", headers: auth(qs) }, env);
  assert.equal(qsValidated.status, 200);
  assert.equal(((await qsValidated.json()) as { validatedRole: string }).validatedRole, "qs");
  const overwrite = await app.request("/v1/admin/templates/roof/validate", { method: "POST", headers: auth(mgmt) }, env);
  assert.equal(overwrite.status, 409);

  const retired = await app.request("/v1/admin/templates/roof/retire", { method: "POST", headers: auth(mgmt) }, env);
  assert.equal(retired.status, 200);
  assert.equal((await app.request("/v1/catalogue/templates/roof", {}, env)).status, 404);
});

test("email verification issues a single-use token and marks the user verified", async () => {
  const env = makeEnv();
  const start = await app.request(
    "/v1/auth/email/start",
    {
      method: "POST",
      headers: { "content-type": "application/json", "accept-language": "zu-ZA,en;q=0.8" },
      body: JSON.stringify({ email: "new.customer@example.com" }),
    },
    env,
  );
  assert.equal(start.status, 200);
  const started = (await start.json()) as { ok: boolean; expiresAt: string; devToken?: string };
  assert.equal(started.ok, true);
  assert.ok(started.devToken);
  assert.ok(started.expiresAt > new Date().toISOString());
  const verificationEmail = await env.DB.prepare(
    "SELECT template, locale, status, html FROM email_outbox WHERE to_email=? ORDER BY created_at",
  )
    .bind("new.customer@example.com")
    .first<{ template: string; locale: string; status: string; html: string }>();
  assert.equal(verificationEmail?.template, "verify_email");
  assert.equal(verificationEmail?.locale, "zu");
  assert.equal(verificationEmail?.status, "logged");
  assert.ok(verificationEmail?.html.includes("Qinisekisa"));

  const bad = await app.request("/v1/auth/email/verify", json({ token: "x".repeat(40) }), env);
  assert.equal(bad.status, 400);

  const verified = await app.request(
    "/v1/auth/email/verify",
    {
      method: "POST",
      headers: { "content-type": "application/json", "accept-language": "zu-ZA" },
      body: JSON.stringify({ token: started.devToken }),
    },
    env,
  );
  assert.equal(verified.status, 200);
  assert.deepEqual(await verified.json(), { email: "new.customer@example.com", verified: true });
  const user = await env.DB.prepare("SELECT email_verified_at FROM users WHERE email=?")
    .bind("new.customer@example.com")
    .first<{ email_verified_at: string | null }>();
  assert.ok(user?.email_verified_at);
  const welcome = await env.DB.prepare("SELECT template, locale FROM email_outbox WHERE to_email=? AND template='welcome'")
    .bind("new.customer@example.com")
    .first<{ template: string; locale: string }>();
  assert.equal(welcome?.template, "welcome");
  assert.equal(welcome?.locale, "zu");

  const replay = await app.request("/v1/auth/email/verify", json({ token: started.devToken }), env);
  assert.equal(replay.status, 400);
});

test("staff API sessions need the TOTP authentication method", async () => {
  const env = makeEnv();
  const noTotp = await signSession({ sub: "staff_manager", role: "manager", email: "manager@example.com" }, SECRET);
  const response = await app.request("/v1/admin/creators", { headers: { authorization: `Bearer ${noTotp}` } }, env);
  assert.equal(response.status, 401);
  assert.equal(((await response.json()) as { error: { message: string } }).error.message, "staff session with 2FA required");
});

test("creator applications need a verified email", async () => {
  const env = makeEnv();
  const unverified = await signSession({ sub: "cust_unverified", role: "customer", email: "unverified@example.com" }, SECRET);
  const response = await app.request(
    "/v1/creators/apply",
    json({ handle: "unverified-creator", displayName: "Unverified", mode: "cash" }, unverified),
    env,
  );
  assert.equal(response.status, 403);
  assert.equal(((await response.json()) as { error: { message: string } }).error.message, "verify your email before applying");
});

test("pricing uses the fee engine and rejects unknown products", async () => {
  const env = makeEnv();
  const response = await app.request("/v1/quotes/price", json({ lines: [{ productId: "tile", quantity: 2, labourInLoan: true }] }), env);
  assert.equal(response.status, 200);
  const body = (await response.json()) as { breakdown: { totalCents: number }; lines: { lineCents: number }[] };
  const expected = computeFees([{ materialCents: applyUplift(18900, 8) * 2, labourInLoan: true }], DEFAULT_CONFIG);
  assert.equal(body.lines[0]?.lineCents, applyUplift(18900, 8) * 2);
  assert.equal(body.breakdown.totalCents, expected.totalCents);

  const bad = await app.request("/v1/quotes/price", json({ lines: [{ productId: "nope", quantity: 1, labourInLoan: false }] }), env);
  assert.equal(bad.status, 400);
});

test("a customer creates an order, cannot jump states, and can cancel", async () => {
  const env = makeEnv();
  const token = await customerToken();
  const { order } = await createOrder(env, token);

  const detail = await app.request(`/v1/orders/${order.orderRef}`, { headers: { authorization: `Bearer ${token}` } }, env);
  assert.equal(detail.status, 200);
  const detailBody = (await detail.json()) as { order: { state: string }; lines: unknown[] };
  assert.equal(detailBody.order.state, "quoted");
  assert.equal(detailBody.lines.length, 1);

  const illegal = await app.request(`/v1/orders/${order.id}/transition`, json({ to: "delivered" }, token), env);
  assert.equal(illegal.status, 409);

  const cancel = await app.request(`/v1/orders/${order.id}/transition`, json({ to: "cancelled" }, token), env);
  assert.equal(cancel.status, 200);

  const anonymous = await app.request(`/v1/orders/${order.orderRef}`, {}, env);
  assert.equal(anonymous.status, 401);
});

test("order creation rejects a financed total below the R30 000 minimum", async () => {
  const env = makeEnv();
  const token = await customerToken();
  const quoteResponse = await app.request(
    "/v1/quotes",
    json({ lines: [{ productId: "screws", quantity: 1, labourInLoan: false }] }, token),
    env,
  );
  assert.equal(quoteResponse.status, 201);
  const quote = (await quoteResponse.json()) as { id: string; breakdown: { totalCents: number } };
  assert.ok(quote.breakdown.totalCents < DEFAULT_CONFIG.minLoanCents);

  const orderResponse = await app.request(
    "/v1/orders",
    json(
      {
        quoteId: quote.id,
        address: { line1: "1 Short Road", town: "Durban", province: "KZN" },
        customer: { email: "customer@example.com" },
      },
      token,
    ),
    env,
  );
  assert.equal(orderResponse.status, 400);
  const body = (await orderResponse.json()) as { error: { code: string; message: string } };
  assert.equal(body.error.code, "invalid_request");
  assert.match(body.error.message, /R30 000/);
});

test("loan flow: intent, bank status, offers for all terms, accept", async () => {
  const env = makeEnv();
  const token = await customerToken();
  const { order } = await createOrder(env, token, [{ productId: "tile", quantity: 200, labourInLoan: true }]);

  const start = await app.request(
    `/v1/loans/${order.orderRef}/start`,
    { method: "POST", headers: { authorization: `Bearer ${token}` } },
    env,
  );
  assert.equal(start.status, 200);
  const started = (await start.json()) as { lenderRef: string; state: string };
  assert.equal(started.state, "intent_created");

  const bank = await app.request(`/v1/loans/${order.orderRef}/bank-status`, { headers: { authorization: `Bearer ${token}` } }, env);
  assert.equal(bank.status, 200);

  const offers = await app.request(`/v1/loans/${order.orderRef}/offers`, { headers: { authorization: `Bearer ${token}` } }, env);
  assert.equal(offers.status, 200);
  const offerBody = (await offers.json()) as { offers: { offerId: string }[]; terms: { months: number; instalmentCents: number }[] };
  assert.equal(offerBody.terms.length, 7);
  assert.deepEqual(
    offerBody.terms.map((t) => t.months),
    [6, 12, 24, 36, 48, 60, 72],
  );
  assert.ok(offerBody.terms.every((t) => t.instalmentCents > 0));

  const accept = await app.request(
    `/v1/loans/${order.orderRef}/accept`,
    json({ offerId: offerBody.offers[0]?.offerId, termMonths: 48, insuranceAccepted: true }, token),
    env,
  );
  assert.equal(accept.status, 200);
  assert.equal(((await accept.json()) as { state: string }).state, "loan_created");

  const status = await app.request(`/v1/loans/${order.orderRef}/status`, { headers: { authorization: `Bearer ${token}` } }, env);
  assert.equal(((await status.json()) as { state: string }).state, "loan_created");

  const detail = await app.request(`/v1/orders/${order.orderRef}`, { headers: { authorization: `Bearer ${token}` } }, env);
  const body = (await detail.json()) as { order: { state: string }; loan: { state: string } };
  assert.equal(body.order.state, "credit_approved");
  assert.equal(body.loan.state, "loan_created");
});

test("only a manager or management records funds, and the audit trail records it", async () => {
  const env = makeEnv();
  const token = await customerToken();
  const { order } = await createOrder(env, token, [{ productId: "tile", quantity: 200, labourInLoan: true }]);
  await fundOrder(env, token, order.orderRef);

  const agent = await staffToken("agent");
  const denied = await app.request(
    `/v1/admin/orders/${order.id}/funds-received`,
    json({ amountCents: order.totalCents, bankReference: "BANK-1" }, agent),
    env,
  );
  assert.equal(denied.status, 403);

  const manager = await staffToken("manager");
  const wrongAmount = await app.request(
    `/v1/admin/orders/${order.id}/funds-received`,
    json({ amountCents: order.totalCents + 1, bankReference: "BANK-1" }, manager),
    env,
  );
  assert.equal(wrongAmount.status, 409);

  const ok = await app.request(
    `/v1/admin/orders/${order.id}/funds-received`,
    json({ amountCents: order.totalCents, bankReference: "BANK-1" }, manager),
    env,
  );
  assert.equal(ok.status, 200);

  const report = await app.request("/v1/admin/reports", { headers: { authorization: `Bearer ${manager}` } }, env);
  assert.equal(report.status, 200);
  const reportBody = (await report.json()) as { fundsReceived: { total_cents: number } };
  assert.equal(Number(reportBody.fundsReceived.total_cents), order.totalCents);

  const audit = await app.request("/v1/admin/audit?limit=50", { headers: { authorization: `Bearer ${manager}` } }, env);
  const auditBody = (await audit.json()) as { items: { action: string }[] };
  assert.ok(auditBody.items.some((entry) => entry.action === "order.funds_received"));
});

test("analytics reports the funnel, daily series and a bounded forecast", async () => {
  const env = makeEnv();
  const token = await customerToken();
  const manager = await staffToken("manager");
  const { order } = await createOrder(env, token);
  await fundOrder(env, token, order.orderRef);

  const response = await app.request("/v1/admin/analytics?days=30", { headers: { authorization: `Bearer ${manager}` } }, env);
  assert.equal(response.status, 200);
  const body = (await response.json()) as {
    window: { days: number };
    kpis: { orders: number; gmvCents: number; approvalRatePct: number };
    funnel: { key: string; count: number }[];
    daily: unknown[];
    forecast: { horizonDays: number; confidence: string; orders: { expected: number; low: number; high: number } };
  };
  assert.equal(body.window.days, 30);
  assert.equal(body.daily.length, 30);
  assert.ok(body.kpis.orders >= 1);
  assert.ok(body.kpis.gmvCents >= order.totalCents);
  assert.ok(body.kpis.approvalRatePct >= 0 && body.kpis.approvalRatePct <= 100);
  assert.equal(body.funnel.find((step) => step.key === "orders")?.count, 1);
  assert.equal(body.forecast.horizonDays, 7);
  assert.ok(["low", "medium", "high"].includes(body.forecast.confidence));
  assert.ok(body.forecast.orders.low <= body.forecast.orders.expected);
  assert.ok(body.forecast.orders.expected <= body.forecast.orders.high);

  const clamped = await app.request("/v1/admin/analytics?days=999", { headers: { authorization: `Bearer ${manager}` } }, env);
  assert.equal(((await clamped.json()) as { window: { days: number } }).window.days, 180);

  const customer = await app.request("/v1/admin/analytics", { headers: { authorization: `Bearer ${token}` } }, env);
  assert.equal(customer.status, 401);
});

test("supplier payments need a different approver", async () => {
  const env = makeEnv();
  const token = await customerToken();
  const { order } = await createOrder(env, token, [{ productId: "tile", quantity: 200, labourInLoan: true }]);
  const manager = await staffToken("manager");
  const finance = await staffToken("finance");

  await fundOrder(env, token, order.orderRef);
  await app.request(
    `/v1/admin/orders/${order.id}/funds-received`,
    json({ amountCents: order.totalCents, bankReference: "BANK-2" }, manager),
    env,
  );

  const supplierOrder = await app.request(
    `/v1/admin/orders/${order.id}/supplier-orders`,
    json({ supplierId: "sup_bm_1", amountCents: order.totalCents }, manager),
    env,
  );
  assert.equal(supplierOrder.status, 201);
  const so = (await supplierOrder.json()) as { id: string };

  const dueBy = new Date(Date.now() + 3_600_000).toISOString();
  const prepared = await app.request(
    "/v1/admin/supplier-payments",
    json({ supplierOrderId: so.id, amountCents: order.totalCents, dueBy }, finance),
    env,
  );
  assert.equal(prepared.status, 201);
  const payment = (await prepared.json()) as { id: string };

  const selfApprove = await app.request(`/v1/admin/supplier-payments/${payment.id}/approve`, json({ paymentId: payment.id }, finance), env);
  assert.equal(selfApprove.status, 403);

  const approved = await app.request(`/v1/admin/supplier-payments/${payment.id}/approve`, json({ paymentId: payment.id }, manager), env);
  assert.equal(approved.status, 200);
});

test("a supplier order gets four business hours to confirm and the console sees the clock", async () => {
  const env = makeEnv();
  const token = await customerToken();
  const manager = await staffToken("manager");
  const { order } = await createOrder(env, token, [{ productId: "tile", quantity: 200, labourInLoan: true }]);

  await fundOrder(env, token, order.orderRef);
  const funded = await app.request(
    `/v1/admin/orders/${order.id}/funds-received`,
    json({ amountCents: order.totalCents, bankReference: "BANK-SLA" }, manager),
    env,
  );
  assert.equal(funded.status, 200);

  const before = Date.now();
  const placed = await app.request(
    `/v1/admin/orders/${order.id}/supplier-orders`,
    json({ supplierId: "sup_bm_1", amountCents: order.totalCents }, manager),
    env,
  );
  assert.equal(placed.status, 201);
  const supplierOrder = (await placed.json()) as { id: string; channel: string; sentAt: string | null; confirmDueAt: string };
  assert.equal(supplierOrder.channel, "email");
  assert.ok(supplierOrder.sentAt);
  const due = new Date(supplierOrder.confirmDueAt).getTime();
  assert.ok(Math.abs(due - addBusinessHours(before, 4)) < 5_000, "due clock is four business hours");

  const outbox = await env.DB.prepare("SELECT template, to_email FROM email_outbox WHERE template='supplier_order_request'").all<{
    template: string;
    to_email: string;
  }>();
  assert.equal(outbox.results.length, 1);
  assert.equal(outbox.results[0]?.to_email, "orders@example.invalid");

  const detail = await app.request(`/v1/admin/orders/${order.id}`, { headers: { authorization: `Bearer ${manager}` } }, env);
  const detailBody = (await detail.json()) as { supplierOrders: { id: string; confirm_due_at: string; state: string }[] };
  assert.equal(detailBody.supplierOrders[0]?.id, supplierOrder.id);
  assert.equal(detailBody.supplierOrders[0]?.state, "placed");
  assert.equal(detailBody.supplierOrders[0]?.confirm_due_at, supplierOrder.confirmDueAt);

  const confirmed = await app.request(`/v1/admin/supplier-orders/${supplierOrder.id}/confirm`, json({}, manager), env);
  assert.equal(confirmed.status, 200);
  const duplicate = await app.request(`/v1/admin/supplier-orders/${supplierOrder.id}/confirm`, json({}, manager), env);
  assert.equal(duplicate.status, 409);
  const declined = await app.request(
    `/v1/admin/supplier-orders/${supplierOrder.id}/decline`,
    json({ reason: "Out of stock" }, manager),
    env,
  );
  assert.equal(declined.status, 409);
});

test("a manager unwinds a funded order and the customer sees the lender repayment", async () => {
  const env = makeEnv();
  const token = await customerToken();
  const manager = await staffToken("manager");
  const mgmt = await staffToken("mgmt");
  const { order } = await createOrder(env, token, [{ productId: "tile", quantity: 200, labourInLoan: true }]);

  await fundOrder(env, token, order.orderRef);
  const funded = await app.request(
    `/v1/admin/orders/${order.id}/funds-received`,
    json({ amountCents: order.totalCents, bankReference: "BANK-UNWIND" }, manager),
    env,
  );
  assert.equal(funded.status, 200);

  const policy = await app.request(
    "/v1/admin/settings",
    {
      method: "PUT",
      headers: { authorization: `Bearer ${mgmt}`, "content-type": "application/json" },
      body: JSON.stringify({
        key: "unwind_policy",
        value: { penaltyCents: 200_000, handlingMinPercent: 15, handlingMaxPercent: 20, resaleMaxPercent: 50 },
      }),
    },
    env,
  );
  assert.equal(policy.status, 200);

  const badHandling = await app.request(
    `/v1/admin/orders/${order.id}/unwind`,
    json(
      {
        materialsPaidToSuppliersCents: order.totalCents,
        unspentFundsCents: 0,
        returnableSharePercent: 100,
        handlingFeePercent: 30,
        resaleRecoveryPercent: 0,
      },
      manager,
    ),
    env,
  );
  assert.equal(badHandling.status, 400);

  const started = await app.request(
    `/v1/admin/orders/${order.id}/unwind`,
    json(
      {
        materialsPaidToSuppliersCents: order.totalCents,
        unspentFundsCents: 0,
        returnableSharePercent: 100,
        handlingFeePercent: 15,
        resaleRecoveryPercent: 0,
        supplierNotes: "Collection booked with the supplier.",
      },
      manager,
    ),
    env,
  );
  assert.equal(started.status, 201);
  const startedBody = (await started.json()) as {
    id: string;
    estimate: { recoveredCents: number; sendToLenderCents: number; customerOwesCompanyCents: number };
    policy: { penaltyCents: number };
  };
  assert.equal(startedBody.policy.penaltyCents, 200_000);
  assert.equal(startedBody.estimate.sendToLenderCents, Math.max(0, startedBody.estimate.recoveredCents - 200_000));

  const detail = await app.request(`/v1/orders/${order.orderRef}`, { headers: { authorization: `Bearer ${token}` } }, env);
  const detailBody = (await detail.json()) as {
    order: { state: string };
    loan: { state: string };
    unwind: { status: string; send_to_lender_cents: number };
  };
  assert.equal(detailBody.order.state, "unwinding");
  assert.equal(detailBody.loan.state, "unwinding");
  assert.equal(detailBody.unwind.status, "in_progress");

  const actualRecovery = Math.max(0, startedBody.estimate.recoveredCents - 10_000);
  const completed = await app.request(
    `/v1/admin/orders/${order.id}/unwind/complete`,
    json({ lenderRefundRef: "NED-REF-1", actualSupplierRecoveryCents: actualRecovery }, manager),
    env,
  );
  assert.equal(completed.status, 200);
  const completedBody = (await completed.json()) as {
    status: string;
    actualSendToLenderCents: number;
    actualCustomerOwesCompanyCents: number;
  };
  assert.equal(completedBody.status, "completed");
  assert.equal(completedBody.actualSendToLenderCents, Math.max(0, actualRecovery - 200_000));

  const closed = await app.request(`/v1/orders/${order.orderRef}`, { headers: { authorization: `Bearer ${token}` } }, env);
  const closedBody = (await closed.json()) as { order: { state: string }; loan: { state: string }; unwind: { status: string } };
  assert.equal(closedBody.order.state, "closed");
  assert.equal(closedBody.loan.state, "closed");
  assert.equal(closedBody.unwind.status, "completed");

  const again = await app.request(`/v1/admin/orders/${order.id}/unwind/complete`, json({ lenderRefundRef: "NED-REF-2" }, manager), env);
  assert.equal(again.status, 409);

  const agent = await staffToken("agent");
  const { order: other } = await createOrder(env, token, [{ productId: "tile", quantity: 200, labourInLoan: true }]);
  await fundOrder(env, token, other.orderRef);
  const denied = await app.request(
    `/v1/admin/orders/${other.id}/unwind`,
    json(
      {
        materialsPaidToSuppliersCents: other.totalCents,
        unspentFundsCents: 0,
        returnableSharePercent: 100,
        handlingFeePercent: 15,
        resaleRecoveryPercent: 0,
      },
      agent,
    ),
    env,
  );
  assert.equal(denied.status, 403);
});

test("a supplier signs the agreement, verifies the bank and only then goes live", async () => {
  const env = makeEnv();
  const manager = await staffToken("manager");

  const invalid = await app.request(
    "/v1/suppliers/applications",
    json({
      legalName: "KZN Roofing Supply",
      regNumber: "2019/123456/07",
      contactName: "Thandi Mokoena",
      contactEmail: "not-an-email",
      contactMobile: "0820000000",
      orderChannel: "email",
    }),
    env,
  );
  assert.equal(invalid.status, 400);

  const created = await app.request(
    "/v1/suppliers/applications",
    json({
      legalName: "KZN Roofing Supply",
      tradingName: "KZN Roofing",
      regNumber: "2019/123456/07",
      vatNumber: "4123456789",
      contactName: "Thandi Mokoena",
      contactEmail: "thandi@kznroofing.example",
      contactMobile: "0820000000",
      orderChannel: "email",
      orderContact: "orders@kznroofing.example",
    }),
    env,
  );
  assert.equal(created.status, 201);
  const createdBody = (await created.json()) as { id: string; token: string; onboardingUrl: string };
  assert.ok(createdBody.token.length >= 32);
  assert.match(createdBody.onboardingUrl, /\/suppliers\/onboarding\//);

  const stored = await env.DB.prepare("SELECT token_hash FROM supplier_applications WHERE id=?").bind(createdBody.id).first<{
    token_hash: string;
  }>();
  assert.notEqual(stored?.token_hash, createdBody.token);
  assert.equal(stored?.token_hash.length, 64);

  const status = await app.request(`/v1/suppliers/applications/${createdBody.token}`, {}, env);
  assert.equal(status.status, 200);
  assert.equal(((await status.json()) as { status: string }).status, "draft");

  const noConsent = await app.request(
    `/v1/suppliers/applications/${createdBody.token}/agreement`,
    json({ signatureName: "Thandi Mokoena", agreementVersion: "supplier-agreement-v1", accepted: false }),
    env,
  );
  assert.equal(noConsent.status, 400);

  const signed = await app.request(
    `/v1/suppliers/applications/${createdBody.token}/agreement`,
    json({ signatureName: "Thandi Mokoena", agreementVersion: "supplier-agreement-v1", accepted: true }),
    env,
  );
  assert.equal(signed.status, 200);
  assert.equal(((await signed.json()) as { status: string }).status, "agreement_signed");

  const bank = await app.request(
    `/v1/suppliers/applications/${createdBody.token}/bank`,
    json({
      accountHolder: "KZN Roofing Supply",
      bankName: "Nedbank",
      accountNumber: "1234567890",
      branchCode: "198765",
      accountType: "cheque",
      proofReference: "BANK-LETTER-1",
    }),
    env,
  );
  assert.equal(bank.status, 200);
  const bankBody = (await bank.json()) as { status: string; bankStatus: string; bankAccountLast4: string };
  assert.equal(bankBody.status, "bank_submitted");
  assert.equal(bankBody.bankStatus, "submitted");
  assert.equal(bankBody.bankAccountLast4, "7890");

  const early = await app.request(`/v1/admin/supplier-applications/${createdBody.id}/review`, json({ decision: "approve" }, manager), env);
  assert.equal(early.status, 409);

  const verified = await app.request(
    `/v1/admin/supplier-applications/${createdBody.id}/bank-verification`,
    json({ decision: "verify", reference: "NED-BANK-CHECK-1" }, manager),
    env,
  );
  assert.equal(verified.status, 200);
  assert.equal(((await verified.json()) as { bankStatus: string }).bankStatus, "verified");

  const approved = await app.request(
    `/v1/admin/supplier-applications/${createdBody.id}/review`,
    json({ decision: "approve" }, manager),
    env,
  );
  assert.equal(approved.status, 200);
  const approvedBody = (await approved.json()) as { status: string; supplierId: string };
  assert.equal(approvedBody.status, "approved");
  assert.ok(approvedBody.supplierId);

  const goLive = await app.request(`/v1/admin/suppliers/${approvedBody.supplierId}/status`, json({ status: "active" }, manager), env);
  assert.equal(goLive.status, 200);
  assert.equal(((await goLive.json()) as { status: string }).status, "active");

  const seedSupplier = await app.request("/v1/admin/suppliers/sup_energy_1/status", json({ status: "active" }, manager), env);
  assert.equal(seedSupplier.status, 409);
  assert.match(((await seedSupplier.json()) as { error: { message: string } }).error.message, /signed agreement/);

  const customer = await customerToken();
  const forbidden = await app.request(
    `/v1/admin/supplier-applications/${createdBody.id}/review`,
    json({ decision: "approve" }, customer),
    env,
  );
  assert.equal(forbidden.status, 401);
});

test("admin routes reject customers and anonymous callers", async () => {
  const env = makeEnv();
  assert.equal((await app.request("/v1/admin/orders", {}, env)).status, 401);
  const customer = await customerToken();
  assert.equal((await app.request("/v1/admin/orders", { headers: { authorization: `Bearer ${customer}` } }, env)).status, 401);
  const agent = await staffToken("agent");
  const put = await app.request(
    "/v1/admin/settings",
    {
      method: "PUT",
      headers: { authorization: `Bearer ${agent}`, "content-type": "application/json" },
      body: JSON.stringify({ key: "x", value: 1 }),
    },
    env,
  );
  assert.equal(put.status, 403);
});

test("every response carries a request reference", async () => {
  const response = await app.request("/health", {}, makeEnv());
  assert.ok(response.headers.get("x-request-id"));
});

test("security headers are present and request bodies are capped", async () => {
  const env = makeEnv();
  const response = await app.request("/health", {}, env);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("x-frame-options"), "DENY");
  assert.match(response.headers.get("content-security-policy") ?? "", /default-src 'none'/);
  assert.ok(response.headers.get("x-request-id"));

  const oversized = await app.request(
    "/v1/quotes/price",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ lines: [{ productId: "tile", quantity: 1, padding: "x".repeat(70_000) }] }),
    },
    env,
  );
  assert.equal(oversized.status, 413);
});

test("cross-site writes are rejected before a route runs", async () => {
  const env = makeEnv();
  const body = JSON.stringify({ lines: [{ productId: "tile", quantity: 1, labourInLoan: false }] });

  const crossOrigin = await app.request(
    "/v1/quotes/price",
    { method: "POST", headers: { "content-type": "application/json", origin: "https://evil.example" }, body },
    env,
  );
  assert.equal(crossOrigin.status, 403);
  assert.equal(((await crossOrigin.json()) as { error: { code: string } }).error.code, "forbidden");

  const crossSite = await app.request(
    "/v1/quotes/price",
    { method: "POST", headers: { "content-type": "application/json", "sec-fetch-site": "cross-site" }, body },
    env,
  );
  assert.equal(crossSite.status, 403);

  const formPost = await app.request(
    "/v1/quotes/price",
    { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "productId=tile" },
    env,
  );
  assert.equal(formPost.status, 415);
});

test("rate limits stop a request flood and advertise the retry window", async () => {
  const env = makeEnv();
  const headers = { "cf-connecting-ip": "203.0.113.9" };
  let last = await app.request("/health", { headers }, env);
  for (let i = 0; i < 299; i += 1) last = await app.request("/health", { headers }, env);
  assert.equal(last.status, 200);
  assert.equal(last.headers.get("x-ratelimit-remaining"), "0");

  const blocked = await app.request("/health", { headers }, env);
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get("retry-after")) > 0);
  assert.equal(((await blocked.json()) as { error: { code: string } }).error.code, "rate_limited");
});

test("authenticated floods are limited per account even when the IP rotates", async () => {
  const env = makeEnv();
  const token = await signSession({ sub: "cust_rate", role: "customer", email: "rate@example.com" }, SECRET);
  const body = JSON.stringify({ method: "email" });
  const request = (ip: string) =>
    app.request(
      "/v1/account/sessions",
      { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}`, "cf-connecting-ip": ip }, body },
      env,
    );
  let last = await request("198.51.100.1");
  for (let i = 0; i < 59; i += 1) last = await request(`198.51.100.${i + 2}`);
  assert.equal(last.status, 201);
  const blocked = await request("203.0.113.77");
  assert.equal(blocked.status, 429);
});

test("signing out everywhere invalidates tokens minted before the revoke", async () => {
  const env = makeEnv();
  const token = await signSession({ sub: "cust_revoke", role: "customer", email: "revoke@example.com" }, SECRET);
  const at = new Date().toISOString();
  await env.DB.prepare("INSERT INTO users (id, auth_id, email, created_at) VALUES (?,?,?,?)")
    .bind("cust_revoke", "cust_revoke", "revoke@example.com", at)
    .run();
  const before = await app.request("/v1/account", { headers: { authorization: `Bearer ${token}` } }, env);
  assert.equal(before.status, 200);

  const revoked = await app.request(
    "/v1/account/sessions/revoke-all",
    { method: "POST", headers: { authorization: `Bearer ${token}` } },
    env,
  );
  assert.equal(revoked.status, 200);

  const after = await app.request("/v1/account", { headers: { authorization: `Bearer ${token}` } }, env);
  assert.equal(after.status, 401);
});

test("deleted accounts cannot keep using an unexpired token", async () => {
  const env = makeEnv();
  const token = await signSession({ sub: "cust_deleted", role: "customer", email: "deleted@example.com" }, SECRET);
  const at = new Date().toISOString();
  await env.DB.prepare("INSERT INTO users (id, auth_id, email, created_at, deleted_at) VALUES (?,?,?,?,?)")
    .bind("cust_deleted", "cust_deleted", "deleted+token@invalid.local", at, at)
    .run();
  const response = await app.request("/v1/account", { headers: { authorization: `Bearer ${token}` } }, env);
  assert.equal(response.status, 401);
});

test("decline and no-record scenarios drive the decision states", async () => {
  const declineEnv = makeEnv();
  declineEnv.LENDER_SCENARIO = "decline";
  const token = await customerToken();
  const declinedOrder = await createOrder(declineEnv, token, [{ productId: "tile", quantity: 200, labourInLoan: true }]);
  await app.request(
    `/v1/loans/${declinedOrder.order.orderRef}/start`,
    { method: "POST", headers: { authorization: `Bearer ${token}` } },
    declineEnv,
  );
  await app.request(`/v1/loans/${declinedOrder.order.orderRef}/bank-status`, { headers: { authorization: `Bearer ${token}` } }, declineEnv);
  const declined = await app.request(
    `/v1/loans/${declinedOrder.order.orderRef}/offers`,
    { headers: { authorization: `Bearer ${token}` } },
    declineEnv,
  );
  assert.equal(declined.status, 409);
  assert.equal(((await declined.json()) as { error: { code: string } }).error.code, "credit_declined");
  const declinedDetail = await app.request(
    `/v1/orders/${declinedOrder.order.orderRef}`,
    { headers: { authorization: `Bearer ${token}` } },
    declineEnv,
  );
  const declinedBody = (await declinedDetail.json()) as { order: { state: string }; loan: { state: string } };
  assert.equal(declinedBody.order.state, "credit_declined");
  assert.equal(declinedBody.loan.state, "declined");

  await app.request("/v1/dev/lender-scenario", json({ scenario: "approve" }), declineEnv);
  const reopened = await app.request(
    `/v1/loans/${declinedOrder.order.orderRef}/offers`,
    { headers: { authorization: `Bearer ${token}` } },
    declineEnv,
  );
  assert.equal(reopened.status, 409);
  assert.equal(((await reopened.json()) as { error: { code: string } }).error.code, "credit_declined");
  const lateAccept = await app.request(
    `/v1/loans/${declinedOrder.order.orderRef}/accept`,
    json({ offerId: "MOCK-UNSECURED", termMonths: 36, insuranceAccepted: true }, token),
    declineEnv,
  );
  assert.equal(lateAccept.status, 409);
  assert.equal(((await lateAccept.json()) as { error: { code: string } }).error.code, "credit_declined");

  const pendingEnv = makeEnv();
  pendingEnv.LENDER_SCENARIO = "no_record";
  const pendingOrder = await createOrder(pendingEnv, token, [{ productId: "tile", quantity: 200, labourInLoan: true }]);
  await app.request(
    `/v1/loans/${pendingOrder.order.orderRef}/start`,
    { method: "POST", headers: { authorization: `Bearer ${token}` } },
    pendingEnv,
  );
  const bank = await app.request(
    `/v1/loans/${pendingOrder.order.orderRef}/bank-status`,
    { headers: { authorization: `Bearer ${token}` } },
    pendingEnv,
  );
  const bankBody = (await bank.json()) as { hasRecord: boolean; loanState: string };
  assert.equal(bankBody.hasRecord, false);
  assert.equal(bankBody.loanState, "intent_created");
  const blockedOffers = await app.request(
    `/v1/loans/${pendingOrder.order.orderRef}/offers`,
    { headers: { authorization: `Bearer ${token}` } },
    pendingEnv,
  );
  assert.equal(blockedOffers.status, 409);
  assert.equal(((await blockedOffers.json()) as { error: { code: string } }).error.code, "conflict");
});

test("the mock scenario switch is available outside production only", async () => {
  const env = makeEnv();
  const set = await app.request("/v1/dev/lender-scenario", json({ scenario: "blocked" }), env);
  assert.equal(set.status, 200);
  assert.equal(((await set.json()) as { scenario: string }).scenario, "blocked");

  const production = { ...makeEnv(), ENVIRONMENT: "production" };
  const denied = await app.request("/v1/dev/lender-scenario", json({ scenario: "approve" }), production);
  assert.equal(denied.status, 404);
});

test("a blocked bank profile declines the order at the bank-status step", async () => {
  const env = makeEnv();
  env.LENDER_SCENARIO = "blocked";
  const token = await customerToken();
  const created = await createOrder(env, token, [{ productId: "tile", quantity: 200, labourInLoan: true }]);
  await app.request(`/v1/loans/${created.order.orderRef}/start`, { method: "POST", headers: { authorization: `Bearer ${token}` } }, env);
  const bank = await app.request(`/v1/loans/${created.order.orderRef}/bank-status`, { headers: { authorization: `Bearer ${token}` } }, env);
  assert.equal(bank.status, 200);
  const body = (await bank.json()) as { isBlocked: boolean; loanState: string };
  assert.equal(body.isBlocked, true);
  assert.equal(body.loanState, "declined");

  const detail = await app.request(`/v1/orders/${created.order.orderRef}`, { headers: { authorization: `Bearer ${token}` } }, env);
  const detailBody = (await detail.json()) as { order: { state: string }; loan: { state: string } };
  assert.equal(detailBody.order.state, "credit_declined");
  assert.equal(detailBody.loan.state, "declined");
});

test("a timeout after the lender accepted is reconciled, and a repeat accept is idempotent", async () => {
  const env = makeEnv();
  env.LENDER_SCENARIO = "timeout_after_accept";
  const token = await customerToken();
  const created = await createOrder(env, token, [{ productId: "tile", quantity: 200, labourInLoan: true }]);
  await app.request(`/v1/loans/${created.order.orderRef}/start`, { method: "POST", headers: { authorization: `Bearer ${token}` } }, env);
  const accept = await app.request(
    `/v1/loans/${created.order.orderRef}/accept`,
    json({ offerId: "MOCK-UNSECURED", termMonths: 36, insuranceAccepted: true }, token),
    env,
  );
  assert.equal(accept.status, 200);
  const first = (await accept.json()) as { loanRef: string; state: string };
  assert.equal(first.state, "loan_created");

  const repeat = await app.request(
    `/v1/loans/${created.order.orderRef}/accept`,
    json({ offerId: "MOCK-UNSECURED", termMonths: 36, insuranceAccepted: true }, token),
    env,
  );
  assert.equal(repeat.status, 200);
  const second = (await repeat.json()) as { loanRef: string; idempotent: boolean };
  assert.equal(second.idempotent, true);
  assert.equal(second.loanRef, first.loanRef);
});

test("expired price locks stop accepting orders and future locks stay open", async () => {
  const env = makeEnv();
  const token = await customerToken();
  const lines = [{ productId: "tile", quantity: 200, labourInLoan: true }];
  const quoteResponse = await app.request("/v1/quotes", json({ lines }, token), env);
  assert.equal(quoteResponse.status, 201);
  const quote = (await quoteResponse.json()) as { id: string };

  const futureResponse = await app.request("/v1/quotes", json({ lines }, token), env);
  assert.equal(futureResponse.status, 201);
  const future = (await futureResponse.json()) as { id: string };

  await env.DB.prepare("UPDATE quotes SET expires_at='2000-01-01T00:00:00.000Z' WHERE id=?").bind(quote.id).run();
  const result = await runPriceLockExpiry(env, new Date("2026-12-18T10:00:00.000Z"));
  assert.deepEqual(result, { checked: 1, expired: 1 });

  const expired = await env.DB.prepare("SELECT status FROM quotes WHERE id=?").bind(quote.id).first<{ status: string }>();
  const open = await env.DB.prepare("SELECT status FROM quotes WHERE id=?").bind(future.id).first<{ status: string }>();
  assert.equal(expired?.status, "expired");
  assert.equal(open?.status, "open");

  const order = await app.request(
    "/v1/orders",
    json({ quoteId: quote.id, address: { line1: "12 Main Road", town: "Durban", province: "KZN" } }, token),
    env,
  );
  assert.equal(order.status, 409);
  assert.equal(((await order.json()) as { error: { code: string } }).error.code, "conflict");
});

test("hourly reconciliation rescues an order after a missed accept update", async () => {
  const env = makeEnv();
  const token = await customerToken();
  const { order } = await createOrder(env, token, [{ productId: "tile", quantity: 200, labourInLoan: true }]);
  await app.request(`/v1/loans/${order.orderRef}/start`, { method: "POST", headers: { authorization: `Bearer ${token}` } }, env);
  await app.request(`/v1/loans/${order.orderRef}/bank-status`, { headers: { authorization: `Bearer ${token}` } }, env);
  const accept = await app.request(
    `/v1/loans/${order.orderRef}/accept`,
    json({ offerId: "MOCK-UNSECURED", termMonths: 36, insuranceAccepted: true }, token),
    env,
  );
  assert.equal(accept.status, 200);

  await env.DB.prepare("UPDATE loans SET state='accepted', next_poll_at='2099-01-01T00:00:00.000Z', poll_attempts=0 WHERE order_id=?")
    .bind(order.id)
    .run();
  await env.DB.prepare("UPDATE orders SET state='credit_pending' WHERE id=?").bind(order.id).run();

  const result = await runReconciliation(env, new Date("2026-12-18T10:05:00.000Z"));
  assert.equal(result.checked, 1);
  assert.equal(result.moved, 1);
  assert.equal(result.ordersMoved, 1);

  const detail = await app.request(`/v1/orders/${order.orderRef}`, { headers: { authorization: `Bearer ${token}` } }, env);
  const body = (await detail.json()) as { order: { state: string }; loan: { state: string } };
  assert.equal(body.order.state, "credit_approved");
  assert.equal(body.loan.state, "loan_created");

  const audits = await env.DB.prepare("SELECT action, detail_json FROM audit_log WHERE entity='order' AND entity_id=? ORDER BY at")
    .bind(order.id)
    .all<{ action: string; detail_json: string | null }>();
  assert.ok(audits.results.some((row) => row.action === "order.transition" && row.detail_json?.includes("lender_reconciliation")));
});

test("polling backs off when the lender has no new state", async () => {
  const env = makeEnv();
  const token = await customerToken();
  const { order } = await createOrder(env, token, [{ productId: "tile", quantity: 200, labourInLoan: true }]);
  await app.request(`/v1/loans/${order.orderRef}/start`, { method: "POST", headers: { authorization: `Bearer ${token}` } }, env);
  await app.request(`/v1/loans/${order.orderRef}/bank-status`, { headers: { authorization: `Bearer ${token}` } }, env);
  await app.request(`/v1/loans/${order.orderRef}/offers`, { headers: { authorization: `Bearer ${token}` } }, env);
  await env.DB.prepare("UPDATE loans SET next_poll_at=NULL, poll_attempts=0 WHERE order_id=?").bind(order.id).run();

  const now = new Date("2026-12-18T10:10:00.000Z");
  const result = await runPolling(env, now);
  assert.equal(result.checked, 1);
  assert.equal(result.moved, 0);

  const loan = await env.DB.prepare("SELECT poll_attempts, next_poll_at FROM loans WHERE order_id=?")
    .bind(order.id)
    .first<{ poll_attempts: number; next_poll_at: string }>();
  assert.equal(loan?.poll_attempts, 1);
  assert.equal(loan?.next_poll_at, new Date(now.getTime() + 10_000).toISOString());
});

class FakeR2 {
  store = new Map<string, { bytes: ArrayBuffer; contentType: string }>();
  async put(key: string, value: ArrayBuffer, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown> {
    this.store.set(key, { bytes: value, contentType: options?.httpMetadata?.contentType ?? "application/octet-stream" });
    return {};
  }
  async get(key: string): Promise<unknown> {
    const item = this.store.get(key);
    if (!item) return null;
    return {
      body: item.bytes,
      size: item.bytes.byteLength,
      httpMetadata: { contentType: item.contentType },
      httpEtag: '"test"',
    };
  }
  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }
}

const imageForm = (type = "image/png") => {
  const form = new FormData();
  form.set("image", new File([new Uint8Array([137, 80, 78, 71])], "sample.png", { type }));
  return form;
};

test("merchandising rails are driven by rows and cover best sellers, new arrivals, budget and recent views", async () => {
  const env = makeEnv();
  const token = await customerToken();
  await createOrder(env, token, [{ productId: "ibr", quantity: 60, labourInLoan: true }]);

  const response = await app.request("/v1/catalogue/rails?recent=tile,brick", {}, env);
  assert.equal(response.status, 200);
  const body = (await response.json()) as { items: { id: string; kind: string; title: string; items: { id: string }[] }[] };
  const kinds = body.items.map((rail) => rail.kind);
  assert.ok(kinds.includes("best_sellers"));
  assert.ok(kinds.includes("new_arrivals"));
  assert.equal(kinds.filter((kind) => kind === "budget").length, 2);
  assert.ok(kinds.includes("recently_viewed"));

  const best = body.items.find((rail) => rail.kind === "best_sellers");
  assert.equal(best?.items[0]?.id, "ibr");
  const recent = body.items.find((rail) => rail.kind === "recently_viewed");
  assert.deepEqual(
    recent?.items.map((item) => item.id),
    ["tile", "brick"],
  );

  await env.DB.prepare("UPDATE merchandising_rails SET title='Team picks' WHERE id='rail_best'").run();
  const renamed = (await (await app.request("/v1/catalogue/rails", {}, env)).json()) as { items: { title: string }[] };
  assert.ok(renamed.items.some((rail) => rail.title === "Team picks"));
});

test("product and class images upload to R2, serve back, and fall back by class", async () => {
  const assets = new FakeR2();
  const env = makeEnv({ ASSETS: assets as unknown as R2Bucket });
  const manager = await staffToken("manager");
  const mgmt = await staffToken("mgmt");

  const classUpload = await app.request(
    "/v1/catalogue/classes/c010/image",
    { method: "POST", headers: { authorization: `Bearer ${mgmt}` }, body: imageForm() },
    env,
  );
  assert.equal(classUpload.status, 201);
  const classKey = ((await classUpload.json()) as { imageKey: string }).imageKey;
  assert.match(classKey, /^classes\/c010\//);

  const fallback = (await (await app.request("/v1/catalogue/products/brick", {}, env)).json()) as {
    imageKey: string | null;
    classImageKey: string;
  };
  assert.equal(fallback.imageKey, null);
  assert.equal(fallback.classImageKey, classKey);

  const productUpload = await app.request(
    "/v1/catalogue/products/brick/image",
    { method: "POST", headers: { authorization: `Bearer ${manager}` }, body: imageForm() },
    env,
  );
  assert.equal(productUpload.status, 201);
  const productKey = ((await productUpload.json()) as { imageKey: string }).imageKey;
  assert.match(productKey, /^products\/brick\//);

  const image = await app.request(`/v1/catalogue/images/${productKey}`, {}, env);
  assert.equal(image.status, 200);
  assert.equal(image.headers.get("content-type"), "image/png");
  assert.equal(image.headers.get("cross-origin-resource-policy"), "cross-origin");
  assert.equal((await image.arrayBuffer()).byteLength, 4);

  const auditRow = await env.DB.prepare("SELECT action FROM audit_log WHERE action='product.image_updated'").first<{ action: string }>();
  assert.equal(auditRow?.action, "product.image_updated");
});

test("image upload validates storage, file type and permissions", async () => {
  const manager = await staffToken("manager");
  const noStorage = makeEnv();
  const missing = await app.request(
    "/v1/catalogue/products/tile/image",
    { method: "POST", headers: { authorization: `Bearer ${manager}` }, body: imageForm() },
    noStorage,
  );
  assert.equal(missing.status, 503);

  const assets = new FakeR2();
  const env = makeEnv({ ASSETS: assets as unknown as R2Bucket });
  const badType = await app.request(
    "/v1/catalogue/products/tile/image",
    { method: "POST", headers: { authorization: `Bearer ${manager}` }, body: imageForm("text/plain") },
    env,
  );
  assert.equal(badType.status, 415);

  const finance = await staffToken("finance");
  const forbidden = await app.request(
    "/v1/catalogue/products/tile/image",
    { method: "POST", headers: { authorization: `Bearer ${finance}` }, body: imageForm() },
    env,
  );
  assert.equal(forbidden.status, 403);
});

test("wishlist saves, prices and checks the credit range", async () => {
  const env = makeEnv();
  const token = await customerToken();

  const added = await app.request("/v1/wishlist", json({ productId: "tile", quantity: 200 }, token), env);
  assert.equal(added.status, 201);
  assert.equal(((await added.json()) as { quantity: number }).quantity, 200);

  const list = await app.request("/v1/wishlist", { headers: { authorization: `Bearer ${token}` } }, env);
  assert.equal(list.status, 200);
  const body = (await list.json()) as {
    items: { productId: string; quantity: number; lineCents: number }[];
    breakdown: { totalCents: number };
    monthlyCents: number;
    withinCreditRange: boolean;
    disclaimer: string;
  };
  assert.equal(body.items.length, 1);
  assert.equal(body.items[0]?.productId, "tile");
  assert.ok((body.breakdown.totalCents ?? 0) > 0);
  assert.ok(body.monthlyCents > 0);
  assert.equal(body.withinCreditRange, true);
  assert.match(body.disclaimer, /Only Nedbank/);

  const check = await app.request("/v1/wishlist/check", { method: "POST", headers: { authorization: `Bearer ${token}` } }, env);
  assert.equal(check.status, 200);
  assert.equal(((await check.json()) as { items: unknown[] }).items.length, 1);

  const removed = await app.request("/v1/wishlist/tile", { method: "DELETE", headers: { authorization: `Bearer ${token}` } }, env);
  assert.equal(removed.status, 200);
  const empty = await app.request("/v1/wishlist", { headers: { authorization: `Bearer ${token}` } }, env);
  assert.equal(((await empty.json()) as { items: unknown[] }).items.length, 0);
});

test("a declined order issues one cash invoice and a downloadable PDF", async () => {
  const env = makeEnv();
  env.LENDER_SCENARIO = "decline";
  const token = await customerToken();
  const { order } = await createOrder(env, token, [{ productId: "tile", quantity: 200, labourInLoan: true }]);

  await app.request(`/v1/loans/${order.orderRef}/start`, { method: "POST", headers: { authorization: `Bearer ${token}` } }, env);
  await app.request(`/v1/loans/${order.orderRef}/bank-status`, { headers: { authorization: `Bearer ${token}` } }, env);
  const declined = await app.request(`/v1/loans/${order.orderRef}/offers`, { headers: { authorization: `Bearer ${token}` } }, env);
  assert.equal(declined.status, 409);

  const first = await app.request(
    `/v1/orders/${order.orderRef}/cash-invoice`,
    { method: "POST", headers: { authorization: `Bearer ${token}` } },
    env,
  );
  assert.equal(first.status, 201);
  const invoice = (await first.json()) as { id: string; invoiceNumber: string; totalCents: number };
  assert.equal(invoice.totalCents, order.totalCents);
  assert.match(invoice.invoiceNumber, /^CASH-\d{8}-[A-Z0-9]+$/);

  const repeat = await app.request(
    `/v1/orders/${order.orderRef}/cash-invoice`,
    { method: "POST", headers: { authorization: `Bearer ${token}` } },
    env,
  );
  assert.equal(repeat.status, 201);
  assert.equal(((await repeat.json()) as { id: string }).id, invoice.id);

  const pdf = await app.request(`/v1/orders/${order.orderRef}/cash-invoice.pdf`, { headers: { authorization: `Bearer ${token}` } }, env);
  assert.equal(pdf.status, 200);
  assert.equal(pdf.headers.get("content-type"), "application/pdf");
  const bytes = new Uint8Array(await pdf.arrayBuffer());
  const text = new TextDecoder().decode(bytes);
  assert.ok(text.startsWith("%PDF-1.4"));
  assert.ok(text.includes(invoice.invoiceNumber));
  assert.ok(text.includes(order.orderRef));

  const other = await signSession({ sub: "cust_2", role: "customer", email: "other@example.com" }, SECRET);
  assert.equal(
    (await app.request(`/v1/orders/${order.orderRef}/cash-invoice.pdf`, { headers: { authorization: `Bearer ${other}` } }, env)).status,
    403,
  );
});

test("a cash invoice is refused before a credit decline", async () => {
  const env = makeEnv();
  const token = await customerToken();
  const { order } = await createOrder(env, token);
  const response = await app.request(
    `/v1/orders/${order.orderRef}/cash-invoice`,
    { method: "POST", headers: { authorization: `Bearer ${token}` } },
    env,
  );
  assert.equal(response.status, 409);
});

test("service quote builder returns ranges and a simulated quotation read", async () => {
  const env = makeEnv();
  const response = await app.request(
    "/v1/services/quotes",
    json({ materialsCents: 1_000_000, design: true, approvals: true, contingency: true, labour: true }),
    env,
  );
  assert.equal(response.status, 201);
  const quote = (await response.json()) as {
    id: string;
    lowCents: number;
    highCents: number;
    ranges: { design: { lowCents: number; highCents: number } };
  };
  assert.equal(quote.ranges.design.lowCents, 50_000);
  assert.equal(quote.ranges.design.highCents, 220_000);
  assert.equal(quote.lowCents, 1_460_000);
  assert.equal(quote.highCents, 1_770_000);

  const sent = await app.request(`/v1/services/quotes/${quote.id}/send`, { method: "POST" }, env);
  assert.equal(sent.status, 200);
  const read = await app.request(`/v1/services/quotes/${quote.id}/quotation`, json({ filename: "roof-quote.pdf" }), env);
  assert.equal(read.status, 200);
  const parsed = (await read.json()) as { status: string; lines: { productId: string }[] };
  assert.equal(parsed.status, "quotation_read");
  assert.deepEqual(
    parsed.lines.map((line) => line.productId),
    ["ibr", "timber", "screws"],
  );
});

test("project portal exposes the demo project to clients and lets staff advance it", async () => {
  const env = makeEnv();
  const demo = await app.request("/v1/projects/proj_demo", {}, env);
  assert.equal(demo.status, 200);
  const detail = (await demo.json()) as {
    project: { ref: string; budget: [string, number][] };
    tasks: unknown[];
    payments: unknown[];
    docs: unknown[];
  };
  assert.equal(detail.project.ref, "A-1042");
  assert.equal(detail.project.budget.length, 5);
  assert.equal(detail.tasks.length, 15);
  assert.equal(detail.payments.length, 2);
  assert.equal(detail.docs.length, 4);

  const token = await staffToken("manager");
  const created = await app.request(
    "/v1/projects",
    json({ name: "Kitchen, Ballito", ref: "A-2001", budget: [["Materials", 5_000_000]] }, token),
    env,
  );
  assert.equal(created.status, 201);
  const project = (await created.json()) as { id: string };
  const advanced = await app.request(
    `/v1/projects/${project.id}/advance`,
    { method: "POST", headers: { authorization: `Bearer ${token}` } },
    env,
  );
  assert.equal(advanced.status, 200);
  assert.equal(((await advanced.json()) as { phase: number }).phase, 1);
  const update = await app.request(`/v1/projects/${project.id}/updates`, json({ body: "Slab poured." }, token), env);
  assert.equal(update.status, 201);
  const payment = await app.request(`/v1/projects/${project.id}/payments`, json({ label: "Supplier", amountCents: 2_500_000 }, token), env);
  assert.equal(payment.status, 201);

  const readOnly = await app.request("/v1/projects/proj_demo/messages", json({ body: "Hello" }, await customerToken()), env);
  assert.equal(readOnly.status, 403);
});

test("small works posts a job, takes bids and awards one", async () => {
  const env = makeEnv();
  const client = await customerToken();
  const installer = await signSession({ sub: "cust_2", role: "customer", email: "installer@example.com" }, SECRET);
  const created = await app.request("/v1/works", json({ title: "Fix boundary wall", town: "Durban", budgetCents: 800_000 }, client), env);
  assert.equal(created.status, 201);
  const job = (await created.json()) as { id: string };
  const bid = await app.request(`/v1/works/${job.id}/bids`, json({ installer: "Wall Co", amountCents: 750_000, days: 2 }, installer), env);
  assert.equal(bid.status, 201);
  const bidRow = (await bid.json()) as { id: string };
  const awarded = await app.request(`/v1/works/${job.id}/award`, json({ bidId: bidRow.id }, client), env);
  assert.equal(awarded.status, 200);
  const list = await app.request("/v1/works", {}, env);
  const jobs = ((await list.json()) as { items: { id: string; state: string; bids: unknown[] }[] }).items;
  assert.equal(jobs.find((row) => row.id === job.id)?.state, "awarded");
  assert.equal(jobs.find((row) => row.id === job.id)?.bids.length, 1);
});

test("maintenance plans subscribe, pause, resume and cancel", async () => {
  const env = makeEnv();
  const token = await customerToken();
  const plans = await app.request("/v1/maintenance-plans", { headers: { authorization: `Bearer ${token}` } }, env);
  assert.equal(plans.status, 200);
  assert.equal(((await plans.json()) as { items: unknown[] }).items.length, 6);
  assert.equal(
    (await app.request("/v1/maintenance-plans/plan_pool/subscribe", { method: "POST", headers: { authorization: `Bearer ${token}` } }, env))
      .status,
    200,
  );
  for (const status of ["paused", "active", "cancelled"]) {
    const response = await app.request(`/v1/maintenance-plans/plan_pool/status`, json({ status }, token), env);
    assert.equal(response.status, 200);
    assert.equal(((await response.json()) as { status: string }).status, status);
  }
  const after = await app.request("/v1/maintenance-plans", { headers: { authorization: `Bearer ${token}` } }, env);
  const items = ((await after.json()) as { items: { id: string; subscriptionStatus: string | null }[] }).items;
  assert.equal(items.find((item) => item.id === "plan_pool")?.subscriptionStatus, "cancelled");
});

test("invoice import reads the sample, confirms the lines and creates a quoted application", async () => {
  const env = makeEnv();
  const manager = await staffToken("manager");
  const auth = { authorization: `Bearer ${manager}` };
  const read = await app.request("/v1/admin/invoice-imports", json({ filename: "INV-48812.pdf" }, manager), env);
  assert.equal(read.status, 201);
  const imported = (await read.json()) as {
    id: string;
    invoiceNumber: string;
    invoiceTotalCents: number;
    csmsTotalCents: number;
    status: string;
    lines: { productId: string | null; matchStatus: string; lineCents: number }[];
    checks: { key: string; passed: boolean }[];
  };
  assert.equal(imported.status, "read");
  assert.equal(imported.invoiceNumber, "INV-48812");
  assert.equal(imported.invoiceTotalCents, 3_860_000);
  assert.equal(imported.lines.length, 2);
  assert.equal(imported.lines[0]?.productId, "brick");
  assert.equal(imported.lines[0]?.matchStatus, "matched");
  assert.equal(imported.lines[1]?.matchStatus, "included");
  assert.ok(imported.checks.every((check) => check.passed));
  assert.ok(imported.csmsTotalCents > imported.invoiceTotalCents);

  const confirmed = await app.request(
    `/v1/admin/invoice-imports/${imported.id}/confirm`,
    json(
      {
        labourMode: "paid_separately",
        customerEmail: "invoice.customer@example.com",
        customerName: "Invoice Customer",
        acceptPriceDifference: false,
      },
      manager,
    ),
    env,
  );
  assert.equal(confirmed.status, 201);
  const created = (await confirmed.json()) as {
    orderId: string;
    orderRef: string;
    state: string;
    totalCents: number;
    import: { status: string; orderRef: string };
  };
  assert.equal(created.state, "quoted");
  assert.equal(created.import.status, "confirmed");
  assert.equal(created.import.orderRef, created.orderRef);
  assert.ok(created.totalCents > imported.invoiceTotalCents);

  const detail = await app.request(`/v1/admin/orders/${created.orderId}`, { headers: auth }, env);
  assert.equal(detail.status, 200);
  const order = (await detail.json()) as { order: { state: string }; lines: { description: string; quantity: number }[] };
  assert.equal(order.order.state, "quoted");
  assert.equal(order.lines[0]?.description, "Clay stock brick");
  assert.equal(order.lines[0]?.quantity, 10_000);

  const again = await app.request(
    `/v1/admin/invoice-imports/${imported.id}/confirm`,
    json({ labourMode: "paid_separately", acceptPriceDifference: false }, manager),
    env,
  );
  assert.equal(again.status, 409);
});

test("invoice import blocks duplicate invoices, unmatched lines and unaccepted price differences", async () => {
  const env = makeEnv();
  const manager = await staffToken("manager");
  const finance = await staffToken("finance");
  const auth = { authorization: `Bearer ${manager}` };

  assert.equal((await app.request("/v1/admin/invoice-imports", json({ filename: "INV-48812.pdf" }, finance), env)).status, 403);

  const unmatched = await app.request(
    "/v1/admin/invoice-imports",
    json(
      {
        filename: "unknown.pdf",
        invoiceNumber: "INV-UNMATCHED",
        lines: [{ description: "Mystery gravel", quantity: 1, lineCents: 100_000 }],
        totalCents: 100_000,
      },
      manager,
    ),
    env,
  );
  assert.equal(unmatched.status, 201);
  const unmatchedImport = (await unmatched.json()) as { id: string; checks: { key: string; passed: boolean }[] };
  assert.equal(unmatchedImport.checks.find((check) => check.key === "lines_matched")?.passed, false);
  assert.equal(
    (
      await app.request(
        `/v1/admin/invoice-imports/${unmatchedImport.id}/confirm`,
        json({ labourMode: "paid_separately", customerEmail: "blocked@example.com", acceptPriceDifference: true }, manager),
        env,
      )
    ).status,
    409,
  );

  const priced = await app.request(
    "/v1/admin/invoice-imports",
    json(
      {
        filename: "INV-PRICE.pdf",
        invoiceNumber: "INV-PRICE",
        lines: [{ description: "Clay stock brick", quantity: 10_000, unitPriceCents: 400, lineCents: 4_000_000 }],
        totalCents: 4_000_000,
      },
      manager,
    ),
    env,
  );
  assert.equal(priced.status, 201);
  const pricedImport = (await priced.json()) as { id: string; checks: { key: string; passed: boolean }[] };
  assert.equal(pricedImport.checks.find((check) => check.key === "price_matches_catalogue")?.passed, false);
  assert.equal(
    (
      await app.request(
        `/v1/admin/invoice-imports/${pricedImport.id}/confirm`,
        json({ labourMode: "paid_separately", customerEmail: "price@example.com", acceptPriceDifference: false }, manager),
        env,
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await app.request(
        `/v1/admin/invoice-imports/${pricedImport.id}/confirm`,
        json({ labourMode: "paid_separately", customerEmail: "price@example.com", acceptPriceDifference: true }, manager),
        env,
      )
    ).status,
    201,
  );

  const duplicate = await app.request(
    "/v1/admin/invoice-imports",
    json(
      {
        filename: "INV-PRICE.pdf",
        invoiceNumber: "INV-PRICE",
        lines: [{ description: "Clay stock brick", quantity: 10_000, unitPriceCents: 400, lineCents: 4_000_000 }],
        totalCents: 4_000_000,
      },
      manager,
    ),
    env,
  );
  assert.equal(duplicate.status, 201);
  const duplicateImport = (await duplicate.json()) as { id: string; checks: { key: string; passed: boolean }[] };
  assert.equal(duplicateImport.checks.find((check) => check.key === "not_already_financed")?.passed, false);
  assert.equal(
    (
      await app.request(
        `/v1/admin/invoice-imports/${duplicateImport.id}/confirm`,
        json({ labourMode: "paid_separately", customerEmail: "duplicate@example.com", acceptPriceDifference: true }, manager),
        env,
      )
    ).status,
    409,
  );

  const list = await app.request("/v1/admin/invoice-imports", { headers: auth }, env);
  assert.equal(list.status, 200);
  assert.ok(((await list.json()) as { items: unknown[] }).items.length >= 3);
});

test("invoice import reads pasted PDF text lines", async () => {
  const env = makeEnv();
  const manager = await staffToken("manager");
  const response = await app.request(
    "/v1/admin/invoice-imports",
    json(
      {
        filename: "pasted-invoice.pdf",
        invoiceNumber: "INV-PASTED",
        text: "Clay stock brick | 10000 | 386.00 | 38600.00\nDelivery, Durban | 1 | 0.00",
      },
      manager,
    ),
    env,
  );
  assert.equal(response.status, 201);
  const imported = (await response.json()) as {
    invoiceTotalCents: number;
    lines: { description: string; quantity: number; unitPriceCents: number; lineCents: number; productId: string | null }[];
    checks: { key: string; passed: boolean }[];
  };
  assert.equal(imported.invoiceTotalCents, 3_860_000);
  assert.equal(imported.lines[0]?.description, "Clay stock brick");
  assert.equal(imported.lines[0]?.quantity, 10_000);
  assert.equal(imported.lines[0]?.unitPriceCents, 38_600);
  assert.equal(imported.lines[0]?.lineCents, 3_860_000);
  assert.equal(imported.lines[0]?.productId, "brick");
  assert.equal(imported.checks.find((check) => check.key === "total_matches_lines")?.passed, true);
});

test("creator profile, referral link and one pending earning on delivery", async () => {
  const env = makeEnv();
  const creator = await customerToken();
  const manager = await staffToken("manager");

  const applied = await app.request(
    "/v1/creators/apply",
    json({ handle: "thandi-builds", displayName: "Thandi Builds", bio: "Builder in Durban", mode: "cash" }, creator),
    env,
  );
  assert.equal(applied.status, 201);
  const pending = (await applied.json()) as { id: string; status: string; handle: string };
  assert.equal(pending.status, "pending");
  assert.equal(pending.handle, "thandi-builds");

  const publicBefore = await app.request("/v1/creators", {}, env);
  assert.equal(((await publicBefore.json()) as { items: unknown[] }).items.length, 0);

  const activated = await app.request(`/v1/admin/creators/${pending.id}/status`, json({ status: "active" }, manager), env);
  assert.equal(activated.status, 200);

  const linkResponse = await app.request(
    "/v1/creators/me/links",
    json({ label: "My project picks", destinationPath: "/projects" }, creator),
    env,
  );
  assert.equal(linkResponse.status, 201);
  const link = (await linkResponse.json()) as { code: string };

  const profile = await app.request("/v1/creators/thandi-builds", {}, env);
  assert.equal(profile.status, 200);
  const profileBody = (await profile.json()) as { links: { code: string }[]; rateBp: number };
  assert.equal(profileBody.links[0]?.code, link.code);
  assert.equal(profileBody.rateBp, 50);

  const click = await app.request(`/v1/creators/links/${link.code}/click`, { method: "POST" }, env);
  assert.equal(click.status, 200);
  assert.equal(((await click.json()) as { destinationPath: string }).destinationPath, "/projects");

  const buyer = await signSession({ sub: "cust_2", role: "customer", email: "buyer@example.com", name: "Buyer" }, SECRET);
  const quoteResponse = await app.request(
    "/v1/quotes",
    json({ lines: [{ productId: "tile", quantity: 200, labourInLoan: true }] }, buyer),
    env,
  );
  const quote = (await quoteResponse.json()) as { id: string };
  const orderResponse = await app.request(
    "/v1/orders",
    json(
      {
        quoteId: quote.id,
        address: { line1: "1 Buyer Road", town: "Durban", province: "KZN" },
        customer: { email: "buyer@example.com", name: "Buyer" },
        referrerCode: link.code,
      },
      buyer,
    ),
    env,
  );
  assert.equal(orderResponse.status, 201);
  const order = (await orderResponse.json()) as { id: string; orderRef: string };
  await fundOrder(env, buyer, order.orderRef);

  for (const to of ["funds_received", "suppliers_ordered", "in_delivery", "delivered"]) {
    const moved = await app.request(`/v1/orders/${order.id}/transition`, json({ to }, manager), env);
    assert.equal(moved.status, 200, `transition to ${to}`);
  }

  const dashboard = await app.request("/v1/creators/me", { headers: { authorization: `Bearer ${creator}` } }, env);
  assert.equal(dashboard.status, 200);
  const body = (await dashboard.json()) as {
    creator: { status: string };
    earnings: { id: string; status: string; basisCents: number; rateBp: number; amountCents: number; orderRef: string }[];
    totals: { pendingCents: number };
  };
  assert.equal(body.earnings.length, 1);
  assert.equal(body.earnings[0]?.status, "pending");
  assert.equal(body.earnings[0]?.rateBp, 50);
  assert.equal(body.earnings[0]?.orderRef, order.orderRef);
  assert.ok((body.earnings[0]?.basisCents ?? 0) > 0);
  assert.equal(body.earnings[0]?.amountCents, Math.round(((body.earnings[0]?.basisCents ?? 0) * 50) / 10_000));
  assert.equal(body.totals.pendingCents, body.earnings[0]?.amountCents);

  const confirmed = await app.request(`/v1/admin/earnings/${body.earnings[0]?.id}/confirm`, json({}, manager), env);
  assert.equal(confirmed.status, 200);
  const after = (await (await app.request("/v1/creators/me", { headers: { authorization: `Bearer ${creator}` } }, env)).json()) as {
    earnings: { status: string }[];
    totals: { confirmedCents: number; pendingCents: number };
  };
  assert.equal(after.earnings[0]?.status, "confirmed");
  assert.equal(after.totals.pendingCents, 0);
  assert.ok(after.totals.confirmedCents > 0);

  const bank = await app.request(
    "/v1/creators/me/bank-account",
    {
      method: "PUT",
      headers: { authorization: `Bearer ${creator}`, "content-type": "application/json" },
      body: JSON.stringify({ accountHolder: "Thandi Builder", bankName: "FNB", branchCode: "250655", accountNumber: "1234567890" }),
    },
    env,
  );
  assert.equal(bank.status, 200);
  const savedBank = (await bank.json()) as { last4: string; verified: boolean; coolingOffUntil: string };
  assert.equal(savedBank.last4, "7890");
  assert.equal(savedBank.verified, false);
  const finance = await staffToken("finance");
  const earlyVerify = await app.request(`/v1/admin/creators/${pending.id}/bank-account/verify`, json({}, finance), env);
  assert.equal(earlyVerify.status, 409);
  await env.DB.prepare("UPDATE creator_payout_accounts SET cooling_off_until='2020-01-01T00:00:00.000Z' WHERE creator_id=?")
    .bind(pending.id)
    .run();
  const verified = await app.request(`/v1/admin/creators/${pending.id}/bank-account/verify`, json({}, finance), env);
  assert.equal(verified.status, 200);
  assert.equal(((await verified.json()) as { verified: boolean }).verified, true);

  const confirmedAt = new Date(Date.now() - 2 * 86_400_000).toISOString();
  const periodStart = `${confirmedAt.slice(0, 7)}-01`;
  const periodEnd = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  await env.DB.prepare("UPDATE earnings SET confirmed_at=? WHERE id=?").bind(confirmedAt, body.earnings[0]?.id).run();
  const prepared = await app.request("/v1/admin/payouts/prepare", json({ creatorId: pending.id, periodStart, periodEnd }, finance), env);
  assert.equal(prepared.status, 201);
  const payout = (await prepared.json()) as { id: string; amountCents: number; status: string; preparedBy: string };
  assert.equal(payout.status, "prepared");
  assert.ok(payout.amountCents > 0);

  const selfApprove = await app.request(`/v1/admin/payouts/${payout.id}/approve`, json({}, finance), env);
  assert.equal(selfApprove.status, 403);
  const approved = await app.request(`/v1/admin/payouts/${payout.id}/approve`, json({}, manager), env);
  assert.equal(approved.status, 200);
  const paid = await app.request(`/v1/admin/payouts/${payout.id}/pay`, json({ paymentReference: "EFT-2026-0001" }, finance), env);
  assert.equal(paid.status, 200);

  const bankDetails = await app.request(`/v1/admin/payouts/${payout.id}/bank`, { headers: { authorization: `Bearer ${finance}` } }, env);
  assert.equal(bankDetails.status, 200);
  assert.equal(((await bankDetails.json()) as { accountNumber: string }).accountNumber, "1234567890");
  const managerBank = await app.request(`/v1/admin/payouts/${payout.id}/bank`, { headers: { authorization: `Bearer ${manager}` } }, env);
  assert.equal(managerBank.status, 403);

  const statements = await app.request("/v1/creators/me/statements", { headers: { authorization: `Bearer ${creator}` } }, env);
  assert.equal(statements.status, 200);
  const statementBody = (await statements.json()) as {
    items: { paidCents: number; awaitingPayoutCents: number; payoutStatus?: string; payoutDueBy: string }[];
    bank: { last4: string; verified: boolean };
  };
  assert.equal(statementBody.bank.last4, "7890");
  assert.equal(statementBody.bank.verified, true);
  assert.equal(statementBody.items[0]?.payoutStatus, "paid");
  assert.ok((statementBody.items[0]?.paidCents ?? 0) > 0);
  assert.ok(statementBody.items[0]?.payoutDueBy);

  const duplicate = await app.request("/v1/admin/payouts/prepare", json({ creatorId: pending.id, periodStart, periodEnd }, finance), env);
  assert.equal(duplicate.status, 409);
});

test("portal-link adapter returns a hosted application URL and fails closed without configuration", async () => {
  const configured = makeEnv({
    LENDER: "portal",
    NEDBANK_PORTAL_BASE_URL: "https://sandbox.nedbank.test/apply",
    NEDBANK_CLIENT_ID: "client-id",
    NEDBANK_CLIENT_SECRET: "client-secret",
    PUBLIC_WEB_URL: "https://credit.example.test",
  });
  const token = await customerToken();
  const { order } = await createOrder(configured, token, [{ productId: "tile", quantity: 200, labourInLoan: true }]);

  const response = await app.request(
    `/v1/loans/${order.orderRef}/portal-link`,
    { method: "POST", headers: { authorization: `Bearer ${token}` } },
    configured,
  );
  assert.equal(response.status, 200);
  const link = (await response.json()) as { portalUrl: string; lenderRef: string; state: string; expiresAt: string };
  const url = new URL(link.portalUrl);
  assert.equal(url.origin, "https://sandbox.nedbank.test");
  assert.equal(url.pathname, "/apply");
  assert.equal(url.searchParams.get("order_ref"), order.orderRef);
  assert.equal(url.searchParams.get("amount_cents"), String(order.totalCents));
  assert.equal(url.searchParams.get("return_url"), `https://credit.example.test/checkout/decision/pending?order=${order.orderRef}`);
  assert.equal(url.searchParams.get("consent"), "true");
  assert.equal(link.state, "intent_created");
  assert.ok(link.expiresAt);

  const row = await configured.DB.prepare("SELECT state, lender_ref, portal_url FROM loans WHERE order_id=?")
    .bind(order.id)
    .first<{ state: string; lender_ref: string; portal_url: string }>();
  assert.equal(row?.state, "intent_created");
  assert.equal(row?.lender_ref, link.lenderRef);
  assert.equal(row?.portal_url, link.portalUrl);

  const detail = await app.request(`/v1/orders/${order.orderRef}`, { headers: { authorization: `Bearer ${token}` } }, configured);
  assert.equal(((await detail.json()) as { order: { state: string } }).order.state, "credit_pending");

  const again = await app.request(
    `/v1/loans/${order.orderRef}/portal-link`,
    { method: "POST", headers: { authorization: `Bearer ${token}` } },
    configured,
  );
  assert.equal(again.status, 200);
  assert.equal(((await again.json()) as { portalUrl: string }).portalUrl, link.portalUrl);

  const audits = await configured.DB.prepare(
    "SELECT action FROM audit_log WHERE entity='loan' AND entity_id=(SELECT id FROM loans WHERE order_id=?)",
  )
    .bind(order.id)
    .all<{ action: string }>();
  assert.ok(audits.results.some((row) => row.action === "loan.portal_link_created"));

  const missing = makeEnv({ LENDER: "portal" });
  const { order: missingOrder } = await createOrder(missing, token, [{ productId: "tile", quantity: 200, labourInLoan: true }]);
  const failed = await app.request(
    `/v1/loans/${missingOrder.orderRef}/portal-link`,
    { method: "POST", headers: { authorization: `Bearer ${token}` } },
    missing,
  );
  assert.equal(failed.status, 401);
  assert.equal(((await failed.json()) as { error: { code: string } }).error.code, "lender_unavailable");
});

test("official supplier pages expose only published profiles and approved content", async () => {
  const env = makeEnv();
  const list = await app.request("/v1/suppliers", {}, env);
  assert.equal(list.status, 200);
  const items = ((await list.json()) as { items: { slug: string; name: string; productCount: number }[] }).items;
  assert.deepEqual(items.map((item) => item.slug).sort(), ["sample-building-materials", "sample-decor-supply"]);
  assert.ok(items.every((item) => item.productCount > 0));

  const page = await app.request("/v1/suppliers/sample-building-materials", {}, env);
  assert.equal(page.status, 200);
  const body = (await page.json()) as {
    name: string;
    productCount: number;
    products: { supplierId: string }[];
    content: { headline: string; status: string };
  };
  assert.equal(body.name, "Sample Building Materials");
  assert.ok(body.productCount > 0);
  assert.ok(body.products.length > 0);
  assert.ok(body.products.every((product) => product.supplierId === "sup_bm_1"));
  assert.equal(body.content.status, "approved");
  assert.equal(body.content.headline, "Winter stock available");
  assert.equal((await app.request("/v1/suppliers/sample-energy-systems", {}, env)).status, 404);
});

test("supplier content needs moderation and publication needs an active supplier", async () => {
  const env = makeEnv();
  const agent = await staffToken("agent");
  const manager = await staffToken("manager");
  const auth = (token: string) => ({ authorization: `Bearer ${token}` });

  const submit = await app.request(
    "/v1/admin/suppliers/sup_bm_1/content",
    json({ headline: "New delivery window", body: "Orders placed before 11:00 are delivered the next working day." }, agent),
    env,
  );
  assert.equal(submit.status, 201);
  const pending = (await submit.json()) as { id: string; status: string };
  assert.equal(pending.status, "pending");

  const queue = await app.request("/v1/admin/supplier-content?status=pending", { headers: auth(manager) }, env);
  assert.equal(queue.status, 200);
  assert.ok(((await queue.json()) as { items: { id: string }[] }).items.some((item) => item.id === pending.id));

  const denied = await app.request(`/v1/admin/supplier-content/${pending.id}/review`, json({ decision: "approve" }, agent), env);
  assert.equal(denied.status, 403);

  const approved = await app.request(`/v1/admin/supplier-content/${pending.id}/review`, json({ decision: "approve" }, manager), env);
  assert.equal(approved.status, 200);
  assert.equal(((await approved.json()) as { status: string }).status, "approved");

  const page = await app.request("/v1/suppliers/sample-building-materials", {}, env);
  assert.equal(((await page.json()) as { content: { headline: string } }).content.headline, "New delivery window");

  const cannotPublish = await app.request("/v1/admin/suppliers/sup_energy_1/publication", json({ status: "published" }, manager), env);
  assert.equal(cannotPublish.status, 409);

  const unpublish = await app.request("/v1/admin/suppliers/sup_bm_1/publication", json({ status: "draft" }, manager), env);
  assert.equal(unpublish.status, 200);
  assert.equal((await app.request("/v1/suppliers/sample-building-materials", {}, env)).status, 404);

  const republish = await app.request("/v1/admin/suppliers/sup_bm_1/publication", json({ status: "published" }, manager), env);
  assert.equal(republish.status, 200);
  assert.equal((await app.request("/v1/suppliers/sample-building-materials", {}, env)).status, 200);
});

test("order updates create in-app notifications that can be read", async () => {
  const env = makeEnv();
  const token = await customerToken();
  const { order } = await createOrder(env, token);

  const list = await app.request("/v1/notifications", { headers: { authorization: `Bearer ${token}` } }, env);
  assert.equal(list.status, 200);
  const body = (await list.json()) as {
    items: { id: string; title: string; body: string; href: string | null; readAt: string | null }[];
    unread: number;
  };
  assert.ok(body.items.length >= 1);
  assert.equal(body.unread, body.items.filter((item) => !item.readAt).length);
  const created = body.items.find((item) => item.href === `/orders/${order.orderRef}`);
  assert.ok(created);
  assert.ok(created.body.includes(order.orderRef));

  const read = await app.request(
    `/v1/notifications/${created.id}/read`,
    { method: "POST", headers: { authorization: `Bearer ${token}` } },
    env,
  );
  assert.equal(read.status, 200);
  const after = await app.request("/v1/notifications", { headers: { authorization: `Bearer ${token}` } }, env);
  const afterBody = (await after.json()) as { unread: number };
  assert.equal(afterBody.unread, 0);

  const all = await app.request("/v1/notifications/read-all", { method: "POST", headers: { authorization: `Bearer ${token}` } }, env);
  assert.equal(all.status, 200);
  assert.equal(((await all.json()) as { updated: number }).updated, 0);

  const anonymous = await app.request("/v1/notifications", {}, env);
  assert.equal(anonymous.status, 401);
});

test("WhatsApp messages log without a token and block until Meta approves templates", async () => {
  const env = makeEnv();
  const logged = await queueWhatsApp(env, {
    to: "+27 82 000 0000",
    template: "order_update",
    locale: "zu",
    parameters: ["Thandi", "AA-1", "in delivery"],
  });
  assert.equal(logged.status, "logged");
  assert.equal(logged.to_mobile, "+27820000000");

  const blockedEnv = makeEnv({ WHATSAPP_TOKEN: "test-token", WHATSAPP_PHONE_NUMBER_ID: "123" });
  const blocked = await queueWhatsApp(blockedEnv, {
    to: "+27820000001",
    template: "payment_reminder",
    locale: "af",
    parameters: ["Thandi", "R1 200.00", "AA-1", "2026-12-31"],
  });
  assert.equal(blocked.status, "blocked");
  assert.equal(blocked.error, "Meta template approval pending");
});

test("consent saves the marketing choice and keeps history", async () => {
  const env = makeEnv();
  const token = await customerToken();
  const save = await app.request("/v1/consent", json({ analytics: true, marketing: true, source: "preferences" }, token), env);
  assert.equal(save.status, 200);
  const read = await app.request("/v1/consent", { headers: { authorization: `Bearer ${token}` } }, env);
  assert.equal(read.status, 200);
  assert.deepEqual(
    (({ analytics, marketing }) => ({ analytics, marketing }))((await read.json()) as { analytics: boolean; marketing: boolean }),
    { analytics: true, marketing: true },
  );
  const user = await env.DB.prepare("SELECT marketing_consent FROM users WHERE id='cust_1'").first<{ marketing_consent: number }>();
  assert.equal(user?.marketing_consent, 1);
  const history = await env.DB.prepare("SELECT COUNT(*) AS n FROM consent_events WHERE user_id='cust_1'").first<{ n: number }>();
  assert.equal(Number(history?.n), 1);

  const invalid = await app.request("/v1/consent", json({ analytics: "yes", marketing: false }, token), env);
  assert.equal(invalid.status, 400);
  assert.equal((await app.request("/v1/consent", {}, env)).status, 401);
});

test("account profile, addresses, sessions, export and delete work", async () => {
  const env = makeEnv();
  const token = await customerToken();
  const { order } = await createOrder(env, token);

  const before = await app.request("/v1/account", { headers: { authorization: `Bearer ${token}` } }, env);
  assert.equal(before.status, 200);
  const beforeBody = (await before.json()) as { profile: { email: string }; addresses: { id: string }[]; counts: { orders: number } };
  assert.equal(beforeBody.profile.email, "customer@example.com");
  assert.equal(beforeBody.addresses.length, 1);
  assert.equal(beforeBody.counts.orders, 1);

  const profile = await app.request(
    "/v1/account",
    {
      method: "PATCH",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ fullName: "New Name", mobile: "+27821234567", language: "zu", marketing: true }),
    },
    env,
  );
  assert.equal(profile.status, 200);

  const add = await app.request(
    "/v1/account/addresses",
    json({ label: "Site", line1: "9 Ridge Road", suburb: "Morningside", town: "Durban", province: "KZN", postalCode: "4001" }, token),
    env,
  );
  assert.equal(add.status, 201);
  const addressId = ((await add.json()) as { id: string }).id;
  const update = await app.request(
    `/v1/account/addresses/${addressId}`,
    {
      method: "PATCH",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ label: "Yard", line1: "10 Ridge Road", town: "Durban", province: "KZN" }),
    },
    env,
  );
  assert.equal(update.status, 200);

  const session = await app.request("/v1/account/sessions", json({ method: "email" }, token), env);
  assert.equal(session.status, 201);
  const sessions = await app.request("/v1/account/sessions", { headers: { authorization: `Bearer ${token}` } }, env);
  assert.equal(((await sessions.json()) as { sessions: unknown[] }).sessions.length, 1);

  const exported = await app.request("/v1/account/export", { headers: { authorization: `Bearer ${token}` } }, env);
  assert.equal(exported.status, 200);
  const exportBody = (await exported.json()) as {
    reference: string;
    profile: { full_name: string; language: string };
    orders: { order_ref: string; lines: { description: string }[] }[];
    consents: unknown[];
  };
  assert.match(exportBody.reference, /^POPIA-EXP-/);
  assert.equal(exportBody.profile.full_name, "New Name");
  assert.equal(exportBody.profile.language, "zu");
  assert.equal(exportBody.orders[0]?.order_ref, order.orderRef);
  assert.ok((exportBody.orders[0]?.lines.length ?? 0) > 0);

  const removeAddress = await app.request(
    `/v1/account/addresses/${addressId}`,
    { method: "DELETE", headers: { authorization: `Bearer ${token}` } },
    env,
  );
  assert.equal(removeAddress.status, 200);

  const deleted = await app.request("/v1/account/delete", { method: "POST", headers: { authorization: `Bearer ${token}` } }, env);
  assert.equal(deleted.status, 200);
  const deletedBody = (await deleted.json()) as { reference: string };
  assert.match(deletedBody.reference, /^POPIA-DEL-/);
  assert.equal((await app.request("/v1/account", { headers: { authorization: `Bearer ${token}` } }, env)).status, 401);
  const row = await env.DB.prepare("SELECT email, deleted_at FROM users WHERE id='cust_1'").first<{
    email: string;
    deleted_at: string | null;
  }>();
  assert.match(row?.email ?? "", /^deleted\+cust_1@invalid\.local$/);
  assert.ok(row?.deleted_at);
});

test("retention runs delete only expired records and the breach register tracks notifications", async () => {
  const env = makeEnv();
  const mgmt = await staffToken("mgmt");
  const agent = await staffToken("agent");
  const old = "2020-01-01T00:00:00Z";
  const recent = "2026-12-01T00:00:00Z";
  await env.DB.prepare(
    "INSERT INTO users (id, auth_id, email, full_name, language, marketing_consent, created_at, deleted_at, deletion_requested_at) VALUES ('gone','auth_gone','gone@example.com','Gone','en',0,?,?,?)",
  )
    .bind(old, old, old)
    .run();
  await env.DB.prepare(
    "INSERT INTO users (id, auth_id, email, full_name, language, marketing_consent, created_at) VALUES ('cust_1','auth_cust_1','customer@example.com','Customer','en',0,?)",
  )
    .bind(recent)
    .run();
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO support_tickets (id, channel, state, subject, created_at) VALUES ('t_old','email','open','Old ticket',?)",
    ).bind(old),
    env.DB.prepare(
      "INSERT INTO support_tickets (id, channel, state, subject, created_at) VALUES ('t_new','email','open','New ticket',?)",
    ).bind(recent),
    env.DB.prepare("INSERT INTO audit_log (id, at, actor_role, action, entity) VALUES ('a_old',?,'agent','test.old','test')").bind(old),
    env.DB.prepare("INSERT INTO audit_log (id, at, actor_role, action, entity) VALUES ('a_new',?,'agent','test.new','test')").bind(recent),
    env.DB.prepare("INSERT INTO consents (id, user_id, kind, version, granted_at) VALUES ('c_old','gone','terms','1',?)").bind(old),
    env.DB.prepare("INSERT INTO consents (id, user_id, kind, version, granted_at) VALUES ('c_new','cust_1','terms','1',?)").bind(recent),
    env.DB.prepare(
      "INSERT INTO consent_events (id, user_id, analytics, marketing, source, created_at) VALUES ('ce_old','gone',0,0,'banner',?)",
    ).bind(old),
  ]);

  assert.equal((await app.request("/v1/admin/privacy/retention", { headers: { authorization: `Bearer ${agent}` } }, env)).status, 403);

  const dry = await app.request("/v1/admin/privacy/retention/run", json({ dryRun: true, notes: "Quarterly check" }, mgmt), env);
  assert.equal(dry.status, 200);
  const dryBody = (await dry.json()) as { supportTickets: number; auditRows: number; consentRows: number };
  assert.equal(dryBody.supportTickets, 1);
  assert.equal(dryBody.auditRows, 1);
  assert.equal(dryBody.consentRows, 2);
  const stillThere = await env.DB.prepare("SELECT COUNT(*) AS n FROM support_tickets WHERE id='t_old'").first<{ n: number }>();
  assert.equal(Number(stillThere?.n), 1);

  const run = await app.request("/v1/admin/privacy/retention/run", json({ notes: "Quarterly delete" }, mgmt), env);
  assert.equal(run.status, 201);
  const gone = await env.DB.prepare("SELECT COUNT(*) AS n FROM support_tickets WHERE id='t_old'").first<{ n: number }>();
  const kept = await env.DB.prepare("SELECT COUNT(*) AS n FROM support_tickets WHERE id='t_new'").first<{ n: number }>();
  assert.equal(Number(gone?.n), 0);
  assert.equal(Number(kept?.n), 1);
  const runs = await app.request("/v1/admin/privacy/retention", { headers: { authorization: `Bearer ${mgmt}` } }, env);
  assert.equal(((await runs.json()) as { items: unknown[] }).items.length, 1);

  const opened = await app.request(
    "/v1/admin/privacy/breaches",
    json(
      {
        discoveredAt: "2026-12-20T08:00:00Z",
        description: "A test key was exposed in a screenshot.",
        dataCategories: "Test email addresses",
        affectedCount: 3,
        riskLevel: "medium",
        containment: "Key rotated",
      },
      mgmt,
    ),
    env,
  );
  assert.equal(opened.status, 201);
  const breach = (await opened.json()) as { id: string; reference: string; status: string };
  assert.match(breach.reference, /^BR-2026-/);
  assert.equal(breach.status, "open");

  const updated = await app.request(
    `/v1/admin/privacy/breaches/${breach.id}`,
    {
      method: "PATCH",
      headers: { "content-type": "application/json", authorization: `Bearer ${mgmt}` },
      body: JSON.stringify({ status: "contained", notifiedRegulatorAt: "2026-12-20T09:00:00Z" }),
    },
    env,
  );
  assert.equal(updated.status, 200);
  const list = await app.request("/v1/admin/privacy/breaches", { headers: { authorization: `Bearer ${mgmt}` } }, env);
  const listBody = (await list.json()) as { items: { reference: string; status: string; notified_regulator_at: string | null }[] };
  assert.equal(listBody.items[0]?.reference, breach.reference);
  assert.equal(listBody.items[0]?.status, "contained");
  assert.ok(listBody.items[0]?.notified_regulator_at);
});

test("order detail carries the customer notification timeline", async () => {
  const env = makeEnv();
  const token = await customerToken();
  const { order } = await createOrder(env, token);
  const response = await app.request(`/v1/orders/${order.orderRef}`, { headers: { authorization: `Bearer ${token}` } }, env);
  assert.equal(response.status, 200);
  const body = (await response.json()) as { notifications: { title: string; body: string }[]; timeline: unknown[] };
  assert.equal(body.notifications.length, 1);
  assert.equal(body.notifications[0]?.title, "Order confirmed");
  assert.match(body.notifications[0]?.body ?? "", /AA-/);
  assert.ok(body.timeline.length > 0);
});

test("catalogue specs are editable and datasheets are stored in R2", async () => {
  const store = new Map<string, Uint8Array>();
  const assets = {
    put: async (key: string, bytes: Uint8Array) => {
      store.set(key, bytes);
    },
    get: async (key: string) => {
      const bytes = store.get(key);
      return bytes ? { body: bytes, size: bytes.byteLength, httpMetadata: { contentType: "application/pdf" } } : null;
    },
    delete: async (key: string) => {
      store.delete(key);
    },
  } as unknown as R2Bucket;
  const env = makeEnv({ ASSETS: assets });
  const token = await staffToken("manager");

  const list = await app.request("/v1/catalogue/admin/products", { headers: { authorization: `Bearer ${token}` } }, env);
  assert.equal(list.status, 200);
  const first = ((await list.json()) as { items: { id: string; specs: unknown[] }[] }).items.find((item) => item.id === "brick");
  assert.ok(first && first.specs.length > 0);

  const update = await app.request(
    "/v1/catalogue/admin/products/brick/specs",
    {
      method: "PUT",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({
        specs: [
          { label: "Format", value: "222 x 106 x 73 mm" },
          { label: "Mass", value: "3.1 kg" },
        ],
      }),
    },
    env,
  );
  assert.equal(update.status, 200);
  const detail = (await (await app.request("/v1/catalogue/products/brick", {}, env)).json()) as {
    specs: { label: string; value: string }[];
    datasheetUrl: string | null;
  };
  assert.deepEqual(
    detail.specs.map((spec) => spec.label),
    ["Format", "Mass"],
  );

  const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]);
  const upload = await app.request(
    "/v1/catalogue/admin/products/brick/datasheet",
    { method: "PUT", headers: { "content-type": "application/pdf", authorization: `Bearer ${token}` }, body: pdf },
    env,
  );
  assert.equal(upload.status, 201);
  const uploaded = (await upload.json()) as { datasheetKey: string; datasheetUrl: string };
  assert.match(uploaded.datasheetKey, /^datasheets\/brick\/.+\.pdf$/);

  const served = await app.request("/v1/catalogue/products/brick/datasheet", {}, env);
  assert.equal(served.status, 200);
  assert.equal(served.headers.get("content-type"), "application/pdf");
  assert.deepEqual(new Uint8Array(await served.arrayBuffer()), pdf);
  const after = (await (await app.request("/v1/catalogue/products/brick", {}, env)).json()) as { datasheetUrl: string | null };
  assert.equal(after.datasheetUrl, "/v1/catalogue/products/brick/datasheet");

  const second = await app.request(
    "/v1/catalogue/admin/products/brick/datasheet",
    { method: "PUT", headers: { "content-type": "application/pdf", authorization: `Bearer ${token}` }, body: pdf },
    env,
  );
  assert.equal(second.status, 201);
  assert.equal(store.has(uploaded.datasheetKey), false);

  const bad = await app.request(
    "/v1/catalogue/admin/products/brick/datasheet",
    { method: "PUT", headers: { "content-type": "text/plain", authorization: `Bearer ${token}` }, body: "no" },
    env,
  );
  assert.equal(bad.status, 415);
});

test("only a verified buyer can review and a manager moderates before publication", async () => {
  const env = makeEnv();
  const customer = await customerToken();
  const manager = await staffToken("manager");
  const agent = await staffToken("agent");
  const { order } = await createOrder(env, customer);
  const detail = (await (
    await app.request(`/v1/orders/${order.orderRef}`, { headers: { authorization: `Bearer ${customer}` } }, env)
  ).json()) as { lines: { product_id: string | null }[]; reviews: unknown[] };
  const productId = detail.lines.find((line) => line.product_id)?.product_id;
  assert.ok(productId);
  assert.deepEqual(detail.reviews, []);

  const early = await app.request(
    `/v1/orders/${order.orderRef}/reviews`,
    json({ productId, rating: 5, body: "Strong bricks and a careful delivery team" }, customer),
    env,
  );
  assert.equal(early.status, 409);

  await env.DB.prepare("UPDATE orders SET state='delivered' WHERE id=?").bind(order.id).run();
  const submitted = await app.request(
    `/v1/orders/${order.orderRef}/reviews`,
    json({ productId, rating: 5, title: "Good value", body: "Strong bricks and a careful delivery team" }, customer),
    env,
  );
  assert.equal(submitted.status, 201);
  const review = (await submitted.json()) as { id: string; status: string };
  assert.equal(review.status, "pending");

  const duplicate = await app.request(
    `/v1/orders/${order.orderRef}/reviews`,
    json({ productId, rating: 4, body: "Trying to review the same product twice" }, customer),
    env,
  );
  assert.equal(duplicate.status, 409);

  const publicBefore = (await (await app.request(`/v1/catalogue/products/${productId}/reviews`, {}, env)).json()) as {
    items: unknown[];
    count: number;
  };
  assert.equal(publicBefore.count, 0);

  assert.equal((await app.request("/v1/admin/reviews", { headers: { authorization: `Bearer ${agent}` } }, env)).status, 403);
  const queue = (await (
    await app.request("/v1/admin/reviews?status=pending", { headers: { authorization: `Bearer ${manager}` } }, env)
  ).json()) as { items: { id: string; product_name: string; rating: number }[] };
  assert.equal(queue.items[0]?.id, review.id);
  assert.equal(queue.items[0]?.rating, 5);
  assert.ok(queue.items[0]?.product_name);

  const approved = await app.request(`/v1/admin/reviews/${review.id}/moderate`, json({ decision: "approve" }, manager), env);
  assert.equal(approved.status, 200);
  assert.equal((await app.request(`/v1/admin/reviews/${review.id}/moderate`, json({ decision: "reject" }, manager), env)).status, 409);

  const publicAfter = (await (await app.request(`/v1/catalogue/products/${productId}/reviews`, {}, env)).json()) as {
    items: { rating: number; title: string | null; body: string }[];
    average: number;
    count: number;
  };
  assert.equal(publicAfter.count, 1);
  assert.equal(publicAfter.average, 5);
  assert.equal(publicAfter.items[0]?.title, "Good value");
  assert.equal(publicAfter.items[0]?.body, "Strong bricks and a careful delivery team");

  const product = (await (await app.request(`/v1/catalogue/products/${productId}`, {}, env)).json()) as {
    ratingAverage: number;
    ratingCount: number;
    reviews: { rating: number }[];
  };
  assert.equal(product.ratingAverage, 5);
  assert.equal(product.ratingCount, 1);
  assert.equal(product.reviews.length, 1);

  const withReview = (await (
    await app.request(`/v1/orders/${order.orderRef}`, { headers: { authorization: `Bearer ${customer}` } }, env)
  ).json()) as { reviews: { status: string; rating: number }[] };
  assert.equal(withReview.reviews[0]?.status, "approved");
  assert.equal(withReview.reviews[0]?.rating, 5);
});

test("a delivered customer requests a return and a manager moves it to refund", async () => {
  const env = makeEnv();
  const customer = await customerToken();
  const manager = await staffToken("manager");
  const agent = await staffToken("agent");
  const { order } = await createOrder(env, customer);
  const detail = (await (
    await app.request(`/v1/orders/${order.orderRef}`, { headers: { authorization: `Bearer ${customer}` } }, env)
  ).json()) as { lines: { product_id: string | null; quantity: number; unit_price_cents: number }[]; returns: unknown[] };
  const line = detail.lines.find((item) => item.product_id);
  assert.ok(line?.product_id);
  assert.deepEqual(detail.returns, []);

  const early = await app.request(
    `/v1/orders/${order.orderRef}/returns`,
    json({ kind: "return", reason: "damaged", items: [{ productId: line.product_id, quantity: 1 }] }, customer),
    env,
  );
  assert.equal(early.status, 409);

  await env.DB.prepare("UPDATE orders SET state='delivered' WHERE id=?").bind(order.id).run();
  const tooMany = await app.request(
    `/v1/orders/${order.orderRef}/returns`,
    json({ kind: "return", reason: "damaged", items: [{ productId: line.product_id, quantity: line.quantity + 1 }] }, customer),
    env,
  );
  assert.equal(tooMany.status, 400);

  const requested = await app.request(
    `/v1/orders/${order.orderRef}/returns`,
    json(
      {
        kind: "return",
        reason: "damaged",
        detail: "Two bags were torn in transit",
        items: [{ productId: line.product_id, quantity: 1 }],
      },
      customer,
    ),
    env,
  );
  assert.equal(requested.status, 201);
  const request = (await requested.json()) as { id: string; reference: string; status: string; refundMethod: string; refundCents: number };
  assert.match(request.reference, /^RET-2026-/);
  assert.equal(request.status, "requested");
  assert.equal(request.refundMethod, "original_card");
  assert.equal(request.refundCents, line.unit_price_cents);

  const duplicate = await app.request(
    `/v1/orders/${order.orderRef}/returns`,
    json({ kind: "return", reason: "damaged", items: [{ productId: line.product_id, quantity: 1 }] }, customer),
    env,
  );
  assert.equal(duplicate.status, 409);

  const withReturn = (await (
    await app.request(`/v1/orders/${order.orderRef}`, { headers: { authorization: `Bearer ${customer}` } }, env)
  ).json()) as { returns: { reference: string; status: string; items: { product_id: string }[] }[] };
  assert.equal(withReturn.returns[0]?.reference, request.reference);
  assert.equal(withReturn.returns[0]?.items[0]?.product_id, line.product_id);

  assert.equal((await app.request("/v1/admin/returns", { headers: { authorization: `Bearer ${agent}` } }, env)).status, 403);
  const queue = (await (
    await app.request("/v1/admin/returns?status=requested", { headers: { authorization: `Bearer ${manager}` } }, env)
  ).json()) as { items: { id: string; reference: string; item_count: number }[] };
  assert.equal(queue.items[0]?.id, request.id);
  assert.equal(queue.items[0]?.item_count, 1);

  const approved = await app.request(
    `/v1/admin/returns/${request.id}/transition`,
    json({ status: "approved", note: "Collection booked" }, manager),
    env,
  );
  assert.equal(approved.status, 200);
  const tooSoon = await app.request(
    `/v1/admin/returns/${request.id}/transition`,
    json({ status: "refunded", refundMethod: "eft" }, manager),
    env,
  );
  assert.equal(tooSoon.status, 409);
  const received = await app.request(`/v1/admin/returns/${request.id}/transition`, json({ status: "received" }, manager), env);
  assert.equal(received.status, 200);
  const refunded = await app.request(
    `/v1/admin/returns/${request.id}/transition`,
    json({ status: "refunded", refundMethod: "eft", refundCents: line.unit_price_cents }, manager),
    env,
  );
  assert.equal(refunded.status, 200);
  const after = (await (
    await app.request(`/v1/orders/${order.orderRef}`, { headers: { authorization: `Bearer ${customer}` } }, env)
  ).json()) as {
    returns: { status: string; refund_method: string; refund_cents: number; resolution_note: string | null }[];
    notifications: { title: string }[];
  };
  assert.equal(after.returns[0]?.status, "refunded");
  assert.equal(after.returns[0]?.refund_method, "eft");
  assert.equal(after.returns[0]?.refund_cents, line.unit_price_cents);
  assert.ok(after.notifications.some((entry) => entry.title.includes("refunded")));
  assert.equal((await app.request(`/v1/admin/returns/${request.id}/transition`, json({ status: "cancelled" }, manager), env)).status, 409);
});

test("sponsored cards stay hidden until a manager moderates them", async () => {
  const env = makeEnv();
  const manager = await staffToken("manager");
  const agent = await staffToken("agent");
  const publicList = await app.request("/v1/catalogue/sponsored?placement=home", {}, env);
  assert.deepEqual(((await publicList.json()) as { items: unknown[] }).items, []);

  const insecure = await app.request(
    "/v1/admin/sponsored-cards",
    json({ title: "Roofing special", body: "Ten percent off selected roof sheets this month.", targetUrl: "http://example.com" }, manager),
    env,
  );
  assert.equal(insecure.status, 400);

  const submitted = await app.request(
    "/v1/admin/sponsored-cards",
    json(
      {
        title: "Roofing special",
        body: "Ten percent off selected roof sheets this month.",
        targetUrl: "https://aggregated.besbpo.co.za/roofing",
        placement: "home",
        productId: "ibr",
      },
      manager,
    ),
    env,
  );
  assert.equal(submitted.status, 201);
  const card = (await submitted.json()) as { id: string; status: string };
  assert.equal(card.status, "pending");
  assert.equal(
    (
      await app.request(
        "/v1/admin/sponsored-cards",
        json({ title: "Agent card", body: "Agents cannot submit paid cards.", targetUrl: "https://example.com" }, agent),
        env,
      )
    ).status,
    403,
  );

  const queue = (await (
    await app.request("/v1/admin/sponsored-cards?status=pending", { headers: { authorization: `Bearer ${manager}` } }, env)
  ).json()) as { items: { id: string; reference: string }[] };
  assert.equal(queue.items[0]?.id, card.id);
  assert.match(queue.items[0]?.reference ?? "", /^SPN-2026-/);

  assert.equal(
    (await app.request(`/v1/admin/sponsored-cards/${card.id}/moderate`, json({ decision: "approve" }, manager), env)).status,
    200,
  );
  const visible = (await (await app.request("/v1/catalogue/sponsored?placement=home", {}, env)).json()) as {
    items: { title: string; product_name: string; target_url: string }[];
  };
  assert.equal(visible.items[0]?.title, "Roofing special");
  assert.equal(visible.items[0]?.product_name, "IBR roof sheet 0.5 mm x 6 m");
  assert.equal(visible.items[0]?.target_url, "https://aggregated.besbpo.co.za/roofing");

  assert.equal((await app.request(`/v1/admin/sponsored-cards/${card.id}/moderate`, json({ decision: "pause" }, manager), env)).status, 200);
  assert.deepEqual(
    ((await (await app.request("/v1/catalogue/sponsored?placement=home", {}, env)).json()) as { items: unknown[] }).items,
    [],
  );
  assert.equal(
    (await app.request(`/v1/admin/sponsored-cards/${card.id}/moderate`, json({ decision: "resume" }, manager), env)).status,
    200,
  );
  assert.equal(
    ((await (await app.request("/v1/catalogue/sponsored?placement=home", {}, env)).json()) as { items: unknown[] }).items.length,
    1,
  );
  assert.equal(
    (await app.request(`/v1/admin/sponsored-cards/${card.id}/moderate`, json({ decision: "reject" }, manager), env)).status,
    409,
  );
});

test("sponsored cards respect scheduling and reject unknown suppliers", async () => {
  const env = makeEnv();
  const manager = await staffToken("manager");
  const future = await app.request(
    "/v1/admin/sponsored-cards",
    json(
      {
        title: "Spring roof event",
        body: "Book a roof inspection before the spring rains arrive.",
        targetUrl: "https://aggregated.besbpo.co.za/roofing",
        startsAt: "2030-01-01T00:00:00.000Z",
      },
      manager,
    ),
    env,
  );
  assert.equal(future.status, 201);
  const futureCard = (await future.json()) as { id: string };
  assert.equal(
    (await app.request(`/v1/admin/sponsored-cards/${futureCard.id}/moderate`, json({ decision: "approve" }, manager), env)).status,
    200,
  );
  assert.deepEqual(
    ((await (await app.request("/v1/catalogue/sponsored?placement=home", {}, env)).json()) as { items: unknown[] }).items,
    [],
  );

  const badRange = await app.request(
    "/v1/admin/sponsored-cards",
    json(
      {
        title: "Bad dates",
        body: "The end date is before the start date.",
        targetUrl: "https://aggregated.besbpo.co.za/roofing",
        startsAt: "2030-02-01T00:00:00.000Z",
        endsAt: "2030-01-01T00:00:00.000Z",
      },
      manager,
    ),
    env,
  );
  assert.equal(badRange.status, 400);

  const unknownSupplier = await app.request(
    "/v1/admin/sponsored-cards",
    json(
      {
        title: "Unknown supplier",
        body: "A card must point at a supplier that exists.",
        targetUrl: "https://aggregated.besbpo.co.za/roofing",
        supplierId: "sup_missing",
      },
      manager,
    ),
    env,
  );
  assert.equal(unknownSupplier.status, 404);
});

test("delivery partner follows the basket and customers can report a delivery issue", async () => {
  const env = makeEnv();
  const customer = await customerToken();
  const manager = await staffToken("manager");

  const fleet = await createOrder(env, customer);
  const fleetDetail = (await (
    await app.request(`/v1/orders/${fleet.order.orderRef}`, { headers: { authorization: `Bearer ${customer}` } }, env)
  ).json()) as { order: { deliveryPartner: string }; issues: unknown[] };
  assert.equal(fleetDetail.order.deliveryPartner, "besbpo_fleet");
  assert.deepEqual(fleetDetail.issues, []);

  const early = await app.request(
    `/v1/orders/${fleet.order.orderRef}/issues`,
    json({ kind: "delayed", description: "The delivery has not arrived yet" }, customer),
    env,
  );
  assert.equal(early.status, 409);

  await env.DB.prepare("UPDATE orders SET state='in_delivery' WHERE id=?").bind(fleet.order.id).run();
  const reported = await app.request(
    `/v1/orders/${fleet.order.orderRef}/issues`,
    json({ kind: "damaged", description: "Two bags were torn and bricks are missing" }, customer),
    env,
  );
  assert.equal(reported.status, 201);
  const issue = (await reported.json()) as { id: string; status: string };

  const withIssue = (await (
    await app.request(`/v1/orders/${fleet.order.orderRef}`, { headers: { authorization: `Bearer ${customer}` } }, env)
  ).json()) as { issues: { id: string; status: string }[] };
  assert.equal(withIssue.issues[0]?.id, issue.id);
  assert.equal(withIssue.issues[0]?.status, "open");

  const acknowledged = await app.request(
    `/v1/admin/orders/${fleet.order.id}/issues/${issue.id}`,
    json({ status: "acknowledged" }, manager),
    env,
  );
  assert.equal(acknowledged.status, 200);
  const resolved = await app.request(
    `/v1/admin/orders/${fleet.order.id}/issues/${issue.id}`,
    json({ status: "resolved", remedy: "Replacement bricks dispatched for Thursday" }, manager),
    env,
  );
  assert.equal(resolved.status, 200);
  const closed = (await (
    await app.request(`/v1/orders/${fleet.order.orderRef}`, { headers: { authorization: `Bearer ${customer}` } }, env)
  ).json()) as { issues: { status: string; remedy: string | null }[]; notifications: { title: string }[] };
  assert.equal(closed.issues[0]?.status, "resolved");
  assert.equal(closed.issues[0]?.remedy, "Replacement bricks dispatched for Thursday");
  assert.ok(closed.notifications.some((entry) => entry.title.includes("resolved")));

  await env.DB.prepare("UPDATE products SET pargo_eligible=1, heavy=0 WHERE id='g_bforce'").run();
  const pargo = await createOrder(env, customer, [{ productId: "g_bforce", quantity: 200, labourInLoan: false }]);
  const pargoDetail = (await (
    await app.request(`/v1/orders/${pargo.order.orderRef}`, { headers: { authorization: `Bearer ${customer}` } }, env)
  ).json()) as { order: { deliveryPartner: string } };
  assert.equal(pargoDetail.order.deliveryPartner, "pargo");
});

test("guest order lookup needs the matching contact and never returns basket details", async () => {
  const env = makeEnv();
  const customer = await customerToken();
  const { order } = await createOrder(env, customer);

  const missing = await app.request("/v1/orders/lookup", json({ ref: order.orderRef, contact: "wrong@example.com" }, undefined), env);
  assert.equal(missing.status, 404);

  const found = await app.request("/v1/orders/lookup", json({ ref: order.orderRef, contact: "customer@example.com" }), env);
  assert.equal(found.status, 200);
  const body = (await found.json()) as {
    order: { orderRef: string; state: string; totalCents?: number };
    timeline: unknown[];
    lines?: unknown[];
  };
  assert.equal(body.order.orderRef, order.orderRef);
  assert.equal(body.order.state, "quoted");
  assert.equal(body.order.totalCents, undefined);
  assert.equal(body.lines, undefined);
  assert.ok(Array.isArray(body.timeline));
});

test("cart reminders need explicit consent, send once and can be unsubscribed", async () => {
  const env = makeEnv();
  const lines = [{ productId: "ibr", quantity: 2, labourInLoan: true }];

  const noConsent = await app.request("/v1/cart/reminders", json({ email: "shopper@example.com", lines, consent: false }), env);
  assert.equal(noConsent.status, 400);

  const unknownProduct = await app.request(
    "/v1/cart/reminders",
    json({ email: "shopper@example.com", lines: [{ productId: "missing", quantity: 1 }], consent: true }),
    env,
  );
  assert.equal(unknownProduct.status, 400);

  const created = await app.request("/v1/cart/reminders", json({ email: "shopper@example.com", lines, consent: true, locale: "af" }), env);
  assert.equal(created.status, 202);
  const reminder = (await created.json()) as { id: string; remindAt: string; consentVersion: string };
  assert.equal(reminder.consentVersion, "2026-12-18");
  assert.ok(Date.parse(reminder.remindAt) > Date.now());

  const notDue = await runCartReminders(env);
  assert.equal(notDue.sent, 0);

  await env.DB.prepare("UPDATE cart_reminders SET remind_at=? WHERE id=?").bind("2026-01-01T00:00:00.000Z", reminder.id).run();
  const first = await runCartReminders(env);
  assert.equal(first.sent, 1);
  const row = await env.DB.prepare("SELECT status, attempts, unsubscribe_token FROM cart_reminders WHERE id=?")
    .bind(reminder.id)
    .first<{ status: string; attempts: number; unsubscribe_token: string }>();
  assert.equal(row?.status, "sent");
  assert.equal(row?.attempts, 1);

  const outbox = await env.DB.prepare("SELECT template, status FROM email_outbox WHERE to_email=? ORDER BY created_at DESC LIMIT 1")
    .bind("shopper@example.com")
    .first<{ template: string; status: string }>();
  assert.equal(outbox?.template, "cart_reminder");

  const again = await runCartReminders(env);
  assert.equal(again.sent, 0);

  const second = await app.request("/v1/cart/reminders", json({ email: "shopper@example.com", lines, consent: true }), env);
  assert.equal(second.status, 202);
  const secondId = ((await second.json()) as { id: string }).id;
  const token = (
    await env.DB.prepare("SELECT unsubscribe_token FROM cart_reminders WHERE id=?").bind(secondId).first<{
      unsubscribe_token: string;
    }>()
  )?.unsubscribe_token;
  assert.ok(token);
  const unsubscribed = await app.request("/v1/cart/reminders/unsubscribe", json({ token }), env);
  assert.equal(unsubscribed.status, 200);
  const stopped = await env.DB.prepare("SELECT status FROM cart_reminders WHERE id=?").bind(secondId).first<{ status: string }>();
  assert.equal(stopped?.status, "unsubscribed");
});

test("loyalty earns once on delivery and redeems points into a closed-loop voucher", async () => {
  const env = makeEnv();
  const token = await customerToken();
  const manager = await staffToken("manager");
  const first = await app.request("/v1/loyalty", { headers: { authorization: `Bearer ${token}` } }, env);
  assert.equal(first.status, 200);
  const account = (await first.json()) as { pointsBalance: number; referralCode: string };
  assert.equal(account.pointsBalance, 0);
  assert.match(account.referralCode, /^AA-[A-Z2-9]{6}$/);

  const quoteResponse = await app.request(
    "/v1/quotes",
    json({ lines: [{ productId: "tile", quantity: 200, labourInLoan: true }] }, token),
    env,
  );
  assert.equal(quoteResponse.status, 201);
  const quote = (await quoteResponse.json()) as { id: string; breakdown: { totalCents: number } };
  const created = await app.request(
    "/v1/orders",
    json(
      {
        quoteId: quote.id,
        address: { line1: "1 Loyalty Road", town: "Durban", province: "KZN" },
        customer: { email: "customer@example.com", name: "Test Customer" },
      },
      token,
    ),
    env,
  );
  assert.equal(created.status, 201);
  const order = (await created.json()) as { id: string; orderRef: string };
  await fundOrder(env, token, order.orderRef);
  for (const to of ["funds_received", "suppliers_ordered", "in_delivery", "delivered"]) {
    const moved = await app.request(`/v1/orders/${order.id}/transition`, json({ to }, manager), env);
    assert.equal(moved.status, 200, `transition to ${to}`);
  }

  await awardLoyaltyForDeliveredOrder(env.DB, order.id);
  const after = (await (await app.request("/v1/loyalty", { headers: { authorization: `Bearer ${token}` } }, env)).json()) as {
    pointsBalance: number;
    entries: { kind: string; points: number }[];
  };
  assert.ok(after.pointsBalance >= 100);
  assert.equal(after.entries.filter((entry) => entry.kind === "earn").length, 1);

  const redeem = await app.request("/v1/loyalty/redeem", json({ points: 100 }, token), env);
  assert.equal(redeem.status, 201);
  const voucher = (await redeem.json()) as { id: string; code: string; valueCents: number; minSpendCents: number };
  assert.equal(voucher.valueCents, 5000);
  assert.equal(voucher.minSpendCents, 500000);

  const priced = await app.request("/v1/quotes", json({ lines: [{ productId: "tile", quantity: 200, labourInLoan: true }] }, token), env);
  const gross = (await priced.json()) as { breakdown: { totalCents: number } };
  const discounted = await app.request(
    "/v1/quotes",
    json({ lines: [{ productId: "tile", quantity: 200, labourInLoan: true }], voucherCode: voucher.code }, token),
    env,
  );
  assert.equal(discounted.status, 201);
  const net = (await discounted.json()) as { id: string; breakdown: { totalCents: number; discountCents: number } };
  assert.equal(net.breakdown.discountCents, 5000);
  assert.equal(net.breakdown.totalCents, gross.breakdown.totalCents - 5000);

  const used = await app.request(
    "/v1/orders",
    json(
      {
        quoteId: net.id,
        address: { line1: "2 Loyalty Road", town: "Durban", province: "KZN" },
        customer: { email: "customer@example.com", name: "Test Customer" },
      },
      token,
    ),
    env,
  );
  assert.equal(used.status, 201);
  const voucherRow = await env.DB.prepare("SELECT status, redeemed_order_id FROM vouchers WHERE id=?").bind(voucher.id).first<{
    status: string;
    redeemed_order_id: string;
  }>();
  assert.equal(voucherRow?.status, "redeemed");
  assert.ok(voucherRow?.redeemed_order_id);

  const secondUse = await app.request(
    "/v1/quotes",
    json({ lines: [{ productId: "tile", quantity: 200, labourInLoan: true }], voucherCode: voucher.code }, token),
    env,
  );
  assert.equal(secondUse.status, 400);
});

test("a customer referral pays both sides once after the first delivered order", async () => {
  const env = makeEnv();
  const referrerEmail = `referrer-${Date.now()}@example.com`;
  const buyerEmail = `buyer-${Date.now()}@example.com`;
  const referrer = await signSession(
    { sub: await customerIdForEmail(referrerEmail), role: "customer", email: referrerEmail, name: "Referrer" },
    SECRET,
  );
  const buyer = await signSession(
    { sub: await customerIdForEmail(buyerEmail), role: "customer", email: buyerEmail, name: "Buyer" },
    SECRET,
  );
  const manager = await staffToken("manager");
  const referral = (await (await app.request("/v1/loyalty", { headers: { authorization: `Bearer ${referrer}` } }, env)).json()) as {
    referralCode: string;
  };
  assert.ok(referral.referralCode);

  const quoteResponse = await app.request(
    "/v1/quotes",
    json({ lines: [{ productId: "tile", quantity: 200, labourInLoan: true }] }, buyer),
    env,
  );
  const quote = (await quoteResponse.json()) as { id: string };
  const created = await app.request(
    "/v1/orders",
    json(
      {
        quoteId: quote.id,
        address: { line1: "3 Referral Road", town: "Durban", province: "KZN" },
        customer: { email: buyerEmail, name: "Buyer" },
        referrerCode: referral.referralCode,
      },
      buyer,
    ),
    env,
  );
  assert.equal(created.status, 201);
  const order = (await created.json()) as { id: string; orderRef: string };
  await fundOrder(env, buyer, order.orderRef);
  for (const to of ["funds_received", "suppliers_ordered", "in_delivery", "delivered"]) {
    const moved = await app.request(`/v1/orders/${order.id}/transition`, json({ to }, manager), env);
    assert.equal(moved.status, 200);
  }

  const referrerSummary = (await (await app.request("/v1/loyalty", { headers: { authorization: `Bearer ${referrer}` } }, env)).json()) as {
    pointsBalance: number;
    entries: { kind: string; points: number }[];
  };
  const buyerSummary = (await (await app.request("/v1/loyalty", { headers: { authorization: `Bearer ${buyer}` } }, env)).json()) as {
    pointsBalance: number;
    entries: { kind: string; points: number }[];
  };
  assert.equal(referrerSummary.entries.filter((entry) => entry.kind === "referral" && entry.points === 500).length, 1);
  assert.equal(buyerSummary.entries.filter((entry) => entry.kind === "referral" && entry.points === 250).length, 1);

  await awardLoyaltyForDeliveredOrder(env.DB, order.id);
  const again = (await (await app.request("/v1/loyalty", { headers: { authorization: `Bearer ${referrer}` } }, env)).json()) as {
    entries: { kind: string }[];
  };
  assert.equal(again.entries.filter((entry) => entry.kind === "referral").length, 1);
});

test("case studies publish only with recorded owner consent and disappear when consent is withdrawn", async () => {
  const env = makeEnv();
  const mgmt = await staffToken("mgmt");
  const agent = await staffToken("agent");
  const created = await app.request(
    "/v1/admin/case-studies",
    json(
      {
        title: "Umgeni Road family kitchen",
        summary: "A full kitchen replacement delivered in four weeks without a cash deposit.",
        ownerName: "N. Dlamini",
        location: "Durban",
        challenge: "The old kitchen had failed plumbing and no usable storage.",
        solution: "One project plan, one supplier order and one delivery window.",
        outcome: "The family moved back into the kitchen in 26 days.",
        budgetCents: 18500000,
      },
      mgmt,
    ),
    env,
  );
  assert.equal(created.status, 201);
  const { id, slug } = (await created.json()) as { id: string; slug: string };

  const early = await app.request(
    `/v1/admin/case-studies/${id}/publish`,
    { method: "POST", headers: { authorization: `Bearer ${mgmt}` } },
    env,
  );
  assert.equal(early.status, 409);
  const noReference = await app.request(`/v1/admin/case-studies/${id}/consent`, json({ status: "granted" }, mgmt), env);
  assert.equal(noReference.status, 400);
  const consent = await app.request(
    `/v1/admin/case-studies/${id}/consent`,
    json({ status: "granted", reference: "CONSENT-2026-0042" }, mgmt),
    env,
  );
  assert.equal(consent.status, 200);
  const published = await app.request(
    `/v1/admin/case-studies/${id}/publish`,
    { method: "POST", headers: { authorization: `Bearer ${mgmt}` } },
    env,
  );
  assert.equal(published.status, 200);

  const publicList = await app.request("/v1/case-studies", {}, env);
  const publicItems = ((await publicList.json()) as { items: { slug: string; ownerName: string }[] }).items;
  assert.equal(
    publicItems.some((item) => item.slug === slug),
    true,
  );
  const detail = await app.request(`/v1/case-studies/${slug}`, {}, env);
  assert.equal(detail.status, 200);
  assert.equal(((await detail.json()) as { ownerName: string }).ownerName, "N. Dlamini");

  const forbidden = await app.request(
    `/v1/admin/case-studies/${id}/publish`,
    { method: "POST", headers: { authorization: `Bearer ${agent}` } },
    env,
  );
  assert.equal(forbidden.status, 403);
  const editPublished = await app.request(
    `/v1/admin/case-studies/${id}`,
    {
      method: "PATCH",
      headers: { "content-type": "application/json", authorization: `Bearer ${mgmt}` },
      body: JSON.stringify({ summary: "Changed after publication and long enough." }),
    },
    env,
  );
  assert.equal(editPublished.status, 409);

  const withdrawn = await app.request(`/v1/admin/case-studies/${id}/consent`, json({ status: "withdrawn" }, mgmt), env);
  assert.equal(withdrawn.status, 200);
  const after = await app.request("/v1/case-studies", {}, env);
  assert.equal(((await after.json()) as { items: unknown[] }).items.length, 0);
  const hidden = await app.request(`/v1/case-studies/${slug}`, {}, env);
  assert.equal(hidden.status, 404);
  const adminList = await app.request("/v1/admin/case-studies", { headers: { authorization: `Bearer ${mgmt}` } }, env);
  const row = ((await adminList.json()) as { items: { id: string; consent_status: string; status: string }[] }).items.find(
    (item) => item.id === id,
  );
  assert.equal(row?.consent_status, "withdrawn");
  assert.equal(row?.status, "draft");
});

test("management issues a campaign voucher and customers can spend it above its minimum", async () => {
  const env = makeEnv();
  const token = await customerToken();
  const manager = await staffToken("manager");
  const mgmt = await staffToken("mgmt");
  await app.request("/v1/loyalty", { headers: { authorization: `Bearer ${token}` } }, env);
  const forbidden = await app.request(
    "/v1/admin/loyalty/vouchers",
    json({ email: "customer@example.com", valueCents: 10000, minSpendCents: 100000, expiresAt: "2027-12-31T00:00:00.000Z" }, manager),
    env,
  );
  assert.equal(forbidden.status, 403);
  const issued = await app.request(
    "/v1/admin/loyalty/vouchers",
    json({ email: "customer@example.com", valueCents: 10000, minSpendCents: 40_000_000, expiresAt: "2027-12-31T00:00:00.000Z" }, mgmt),
    env,
  );
  assert.equal(issued.status, 201);
  const voucher = (await issued.json()) as { code: string; valueCents: number };
  assert.equal(voucher.valueCents, 10000);
  const list = await app.request("/v1/admin/loyalty", { headers: { authorization: `Bearer ${manager}` } }, env);
  assert.equal(list.status, 200);
  assert.ok(((await list.json()) as { vouchers: { code: string }[] }).vouchers.some((item) => item.code === voucher.code));

  const tooSmall = await app.request(
    "/v1/quotes",
    json({ lines: [{ productId: "tile", quantity: 200, labourInLoan: true }], voucherCode: voucher.code }, token),
    env,
  );
  assert.equal(tooSmall.status, 400);
});

test("legal pages publish only reviewed versions and keep the public page on the last published copy", async () => {
  const env = makeEnv();
  const mgmt = await staffToken("mgmt");
  const agent = await staffToken("agent");

  const list = await app.request("/v1/legal", {}, env);
  assert.equal(list.status, 200);
  assert.equal(((await list.json()) as { items: unknown[] }).items.length, 15);

  const original = (await (await app.request("/v1/legal/terms-and-conditions", {}, env)).json()) as {
    version: number;
    intro: string;
    sections: { heading: string }[];
  };
  assert.equal(original.version, 1);
  assert.ok(original.sections.length > 0);

  const forbidden = await app.request(
    "/v1/admin/legal/terms-and-conditions",
    { ...json({ title: "Terms", intro: "Draft", sections: [{ heading: "One", body: ["Text"] }] }, agent), method: "PUT" },
    env,
  );
  assert.equal(forbidden.status, 403);

  const saved = await app.request(
    "/v1/admin/legal/terms-and-conditions",
    {
      ...json(
        {
          title: "Terms and conditions",
          intro: "Draft revision for attorney review.",
          sections: [{ heading: "1. Test clause", body: ["This is the revised text."] }],
          note: "Reviewer asked for shorter clauses.",
        },
        mgmt,
      ),
      method: "PUT",
    },
    env,
  );
  assert.equal(saved.status, 201);
  const draft = (await saved.json()) as { version: number };
  assert.equal(draft.version, 2);

  const publicDraft = (await (await app.request("/v1/legal/terms-and-conditions", {}, env)).json()) as {
    version: number;
    intro: string;
  };
  assert.equal(publicDraft.version, 1);
  assert.equal(publicDraft.intro, original.intro);

  const noReview = await app.request("/v1/admin/legal/terms-and-conditions/publish", json({ version: 2, reviewReference: "" }, mgmt), env);
  assert.equal(noReview.status, 400);

  const published = await app.request(
    "/v1/admin/legal/terms-and-conditions/publish",
    json({ version: 2, reviewReference: "Attorney A, 2026-12-21, matter 42" }, mgmt),
    env,
  );
  assert.equal(published.status, 200);

  const publicPublished = (await (await app.request("/v1/legal/terms-and-conditions", {}, env)).json()) as {
    version: number;
    intro: string;
    sections: { heading: string }[];
  };
  assert.equal(publicPublished.version, 2);
  assert.equal(publicPublished.intro, "Draft revision for attorney review.");
  assert.equal(publicPublished.sections[0]?.heading, "1. Test clause");

  const again = await app.request(
    "/v1/admin/legal/terms-and-conditions/publish",
    json({ version: 2, reviewReference: "Attorney A, 2026-12-21" }, mgmt),
    env,
  );
  assert.equal(again.status, 409);

  const admin = await app.request("/v1/admin/legal/terms-and-conditions", { headers: { authorization: `Bearer ${mgmt}` } }, env);
  const detail = (await admin.json()) as { versions: { version: number; reviewReference: string | null }[] };
  assert.equal(detail.versions[0]?.version, 2);
  assert.equal(detail.versions[0]?.reviewReference, "Attorney A, 2026-12-21, matter 42");

  const auditRow = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM audit_log WHERE action='legal.version_published' AND entity_id='terms-and-conditions'",
  ).first<{ n: number }>();
  assert.equal(Number(auditRow?.n), 1);
});

test("support tickets are reference-tracked, complaint-prioritised and staff transitions are audited", async () => {
  const env = makeEnv();
  const manager = await staffToken("manager");
  const agent = await staffToken("agent");

  const created = await app.request(
    "/v1/support/tickets",
    json({
      fullName: "Nomsa Dlamini",
      email: "Nomsa@Example.com",
      subject: "Short delivery and damaged bag",
      message: "Two bags arrived torn and the order is three days late.",
      category: "complaint",
      orderReference: "CS-2026-0042",
      complaint: true,
    }),
    env,
  );
  assert.equal(created.status, 201);
  const ticket = (await created.json()) as { reference: string; state: string };
  assert.match(ticket.reference, /^SUP-\d{8}-[A-F0-9]{6}$/);
  assert.equal(ticket.state, "open");

  const wrongEmail = await app.request(
    "/v1/support/tickets/lookup",
    json({ reference: ticket.reference, email: "other@example.com" }),
    env,
  );
  assert.equal(wrongEmail.status, 404);

  const lookup = await app.request(
    "/v1/support/tickets/lookup",
    json({ reference: ticket.reference.toLowerCase(), email: "nomsa@example.com" }),
    env,
  );
  assert.equal(lookup.status, 200);
  const detail = (await lookup.json()) as {
    complaint: boolean;
    priority: string;
    orderReference: string;
    messages: { authorKind: string; body: string }[];
  };
  assert.equal(detail.complaint, true);
  assert.equal(detail.priority, "high");
  assert.equal(detail.orderReference, "CS-2026-0042");
  assert.equal(detail.messages.length, 1);
  assert.equal(detail.messages[0]?.authorKind, "customer");

  const reply = await app.request(
    `/v1/support/tickets/${ticket.reference}/reply`,
    json({ reference: ticket.reference, email: "nomsa@example.com", body: "The photos are attached to this reply." }),
    env,
  );
  assert.equal(reply.status, 201);

  const queue = await app.request("/v1/admin/support", { headers: { authorization: `Bearer ${agent}` } }, env);
  assert.equal(queue.status, 200);
  const items = ((await queue.json()) as { items: { reference: string; complaint: boolean }[] }).items;
  assert.equal(items.length, 1);
  assert.equal(items[0]?.reference, ticket.reference);
  assert.equal(items[0]?.complaint, true);

  const forbiddenState = await app.request(`/v1/admin/support/${ticket.reference}/state`, json({ state: "in_progress" }, agent), env);
  assert.equal(forbiddenState.status, 403);

  const staffReply = await app.request(
    `/v1/admin/support/${ticket.reference}/reply`,
    json({ body: "We have asked the supplier to replace both bags.", state: "in_progress" }, manager),
    env,
  );
  assert.equal(staffReply.status, 201);

  const assigned = await app.request(
    `/v1/admin/support/${ticket.reference}/assign`,
    json({ assignee: "Nomsa's queue owner" }, manager),
    env,
  );
  assert.equal(assigned.status, 200);

  const closed = await app.request(`/v1/admin/support/${ticket.reference}/state`, json({ state: "closed" }, manager), env);
  assert.equal(closed.status, 200);

  const closedReply = await app.request(
    `/v1/support/tickets/${ticket.reference}/reply`,
    json({ reference: ticket.reference, email: "nomsa@example.com", body: "One more thing." }),
    env,
  );
  assert.equal(closedReply.status, 409);

  const finalDetail = (await (
    await app.request(`/v1/admin/support/${ticket.reference}`, { headers: { authorization: `Bearer ${manager}` } }, env)
  ).json()) as { state: string; assignedTo: string; closedAt: string | null; messages: { authorKind: string }[] };
  assert.equal(finalDetail.state, "closed");
  assert.equal(finalDetail.assignedTo, "Nomsa's queue owner");
  assert.ok(finalDetail.closedAt);
  assert.ok(finalDetail.messages.some((message) => message.authorKind === "staff"));
  assert.ok(finalDetail.messages.filter((message) => message.authorKind === "system").length >= 2);

  const audit = await env.DB.prepare("SELECT action, COUNT(*) AS n FROM audit_log WHERE entity_id=? GROUP BY action ORDER BY action")
    .bind(ticket.reference)
    .all<{ action: string; n: number }>();
  const actions = audit.results.map((row) => row.action);
  assert.ok(actions.includes("support.replied"));
  assert.ok(actions.includes("support.assigned"));
  assert.ok(actions.includes("support.state_changed"));
});
