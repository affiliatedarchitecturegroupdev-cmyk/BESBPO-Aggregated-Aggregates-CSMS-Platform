import assert from "node:assert/strict";
import { test } from "node:test";
import { applyUplift, computeFees, DEFAULT_CONFIG } from "@csms/fee-engine";
import { signSession } from "@csms/shared/auth";
import type { Env } from "../src/env.ts";
import { app } from "../src/index.ts";
import { freshD1 } from "./d1-sqlite.ts";

const SECRET = "test-secret";

const makeEnv = (): Env => ({ DB: freshD1(), LENDER: "mock", SESSION_SECRET: SECRET, ENVIRONMENT: "test" });
const customerToken = () => signSession({ sub: "cust_1", role: "customer", email: "customer@example.com", name: "Test Customer" }, SECRET);
const staffToken = (role: "agent" | "manager" | "finance" | "mgmt" | "qs") =>
  signSession({ sub: `staff_${role}`, role, email: `${role}@example.com` }, SECRET);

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
  assert.ok(found.every((item) => item.name.toLowerCase().includes("tile")));

  const detail = await app.request("/v1/catalogue/products/brick", {}, env);
  assert.equal(detail.status, 200);
  const product = (await detail.json()) as { specs: unknown[]; related: unknown[]; basePriceCents: number };
  assert.ok(product.basePriceCents > 0);
  assert.ok(product.specs.length > 0);
  assert.ok(product.related.length > 0);

  assert.equal((await app.request("/v1/catalogue/products/nope", {}, env)).status, 404);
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
