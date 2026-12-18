import assert from "node:assert/strict";
import { test } from "node:test";
import { assertLoanAmount, canTransition, LenderError, MockLender, pollingDelaysMs, TERMINAL_STATES, TRANSITIONS } from "../src/index.ts";

test("happy path transitions are legal", () => {
  const path = ["draft", "intent_created", "bank_checked", "offers_ready", "accepted", "loan_created", "funds_received", "closed"] as const;
  for (let i = 0; i < path.length - 1; i++) assert.ok(canTransition(path[i], path[i + 1]), `${path[i]} -> ${path[i + 1]}`);
});
test("terminal states never move", () => {
  for (const t of TERMINAL_STATES) for (const to of Object.keys(TRANSITIONS)) assert.equal(canTransition(t, to as never), false);
});
test("skipping states is illegal; failed is always reachable from non-terminal", () => {
  assert.equal(canTransition("draft", "accepted"), false);
  assert.equal(canTransition("offers_ready", "failed"), true);
});
test("amount guard", () => {
  assert.doesNotThrow(() => assertLoanAmount(4_292_130, 4_292_130));
  assert.throws(() => assertLoanAmount(4_292_130, 4_292_129), LenderError);
  assert.throws(() => assertLoanAmount(2_000_000, 2_000_000), LenderError);
  assert.throws(() => assertLoanAmount(40_000_001, 40_000_001), LenderError);
});
test("polling schedule shape", () => {
  const d = pollingDelaysMs();
  assert.equal(
    d.slice(0, 12).every((x) => x === 10_000),
    true,
  );
  assert.equal(d.reduce((a, b) => a + b, 0) >= 48 * 3_600_000, true);
});
test("mock: idempotent accept, and timeout-after-accept still shows loan_created on status check", async () => {
  const m = new MockLender("approve");
  const c = { orderRef: "O1", idempotencyKey: "O1:accept", lenderRef: "MOCK-O1", offerId: "x", termMonths: 36, insuranceAccepted: false };
  assert.deepEqual(await m.acceptOffer(c), await m.acceptOffer(c));
  const t = new MockLender("timeout_after_accept");
  await assert.rejects(
    () => t.acceptOffer(c),
    (e: LenderError) => e.type === "lender_unavailable" && e.retryable,
  );
  assert.equal((await t.getLoanStatus({ orderRef: "O1", idempotencyKey: "k", lenderRef: "MOCK-O1" })).state, "loan_created");
});
