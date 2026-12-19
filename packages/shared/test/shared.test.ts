import assert from "node:assert/strict";
import { test } from "node:test";
import { bearerToken, customerIdForEmail, signSession, verifySession } from "../src/auth.ts";
import {
  ERROR_CODE_VALUES,
  ERROR_CODES,
  errorEnvelope,
  errorEnvelopeSchema,
  LOAN_STATE_VALUES,
  LOAN_STATES,
  ORDER_STATE_VALUES,
  ORDER_STATES,
  orderCreateSchema,
  parse,
  priceRequestSchema,
  ROLES,
  STAFF_ROLE_VALUES,
} from "../src/index.ts";

test("price request accepts a valid cart and rejects a fractional quantity", () => {
  const ok = parse(priceRequestSchema, { lines: [{ productId: "tile", quantity: 2, labourInLoan: true }] });
  assert.equal(ok.ok, true);
  const bad = parse(priceRequestSchema, { lines: [{ productId: "tile", quantity: 1.5, labourInLoan: true }] });
  assert.equal(bad.ok, false);
});

test("order create requires a real email and a town", () => {
  const base = { quoteId: "q1", address: { line1: "12 Main Road", town: "Durban", province: "KZN" } };
  assert.equal(parse(orderCreateSchema, { ...base, customer: { email: "a@b.co.za" } }).ok, true);
  assert.equal(parse(orderCreateSchema, { ...base, customer: { email: "not-an-email" } }).ok, false);
  assert.equal(parse(orderCreateSchema, { quoteId: "q1", address: { line1: "12 Main Road", town: "", province: "KZN" } }).ok, false);
});

test("error envelope keeps the stable code", () => {
  assert.deepEqual(errorEnvelope("conflict", "no", "ref-1"), { error: { code: "conflict", message: "no", reference: "ref-1" } });
});

test("session token round-trips and is bound to the secret", async () => {
  const token = await signSession({ sub: "cust-1", role: "customer", email: "a@b.co.za" }, "secret-one", 60);
  const good = await verifySession(token, "secret-one");
  assert.equal(good.ok, true);
  if (good.ok) assert.equal(good.claims.email, "a@b.co.za");
  assert.deepEqual(await verifySession(token, "secret-two"), { ok: false, reason: "bad_signature" });
  assert.equal(bearerToken("Bearer abc.def.ghi"), "abc.def.ghi");
  assert.equal(bearerToken("Basic x"), null);
});

test("customer ids are stable across sign-ins and normalised email case", async () => {
  assert.equal(await customerIdForEmail("Person@Example.com"), await customerIdForEmail(" person@example.com "));
  assert.notEqual(await customerIdForEmail("a@example.com"), await customerIdForEmail("b@example.com"));
});

test("expired session is rejected", async () => {
  const token = await signSession({ sub: "cust-1", role: "customer" }, "secret", -1);
  assert.deepEqual(await verifySession(token, "secret"), { ok: false, reason: "expired" });
});

test("generated enums match the API contract", () => {
  assert.deepEqual(ERROR_CODES, [...ERROR_CODE_VALUES]);
  assert.deepEqual(ORDER_STATES, [...ORDER_STATE_VALUES]);
  assert.deepEqual(LOAN_STATES, [...LOAN_STATE_VALUES]);
  assert.deepEqual(ROLES, [...STAFF_ROLE_VALUES]);
});

test("generated order schema defaults delivery and rejects a bad email", () => {
  const base = {
    quoteId: "q_1",
    address: { line1: "12 Main Road", town: "Durban", province: "KZN" },
  };
  const accepted = orderCreateSchema.safeParse(base);
  assert.equal(accepted.success, true);
  if (accepted.success) assert.equal(accepted.data.deliveryMethod, "delivery");

  const rejected = orderCreateSchema.safeParse({ ...base, customer: { email: "not-an-email" } });
  assert.equal(rejected.success, false);
});

test("generated error envelope only accepts contract error codes", () => {
  assert.equal(errorEnvelopeSchema.safeParse({ error: { code: "conflict" } }).success, true);
  assert.equal(errorEnvelopeSchema.safeParse({ error: { code: "teapot" } }).success, false);
});
