import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addBusinessHours,
  can,
  canApprovePayment,
  canMoveOrder,
  canRecordFunds,
  estimateUnwind,
  isQuoteLocked,
  ORDER_TRANSITIONS,
} from "../src/index.ts";

test("happy path", () => {
  const p = [
    "draft",
    "quoted",
    "credit_pending",
    "credit_approved",
    "funds_received",
    "suppliers_ordered",
    "in_delivery",
    "delivered",
    "closed",
  ] as const;
  for (let i = 0; i < p.length - 1; i++) assert.ok(canMoveOrder(p[i], p[i + 1]));
});
test("cannot skip credit approval or reopen terminal states", () => {
  assert.equal(canMoveOrder("quoted", "funds_received"), false);
  for (const t of ["closed", "cancelled", "credit_declined"] as const) assert.equal(ORDER_TRANSITIONS[t].length, 0);
});
test("only managers and management record funds; agents and finance cannot", () => {
  assert.equal(canRecordFunds("manager"), true);
  assert.equal(canRecordFunds("mgmt"), true);
  assert.equal(canRecordFunds("agent"), false);
  assert.equal(canRecordFunds("finance"), false);
});
test("two-person payment rule", () => {
  assert.equal(canApprovePayment("manager", "u1", "u1"), false);
  assert.equal(canApprovePayment("manager", "u2", "u1"), true);
  assert.equal(canApprovePayment("finance", "u2", "u1"), false);
  assert.equal(can("qs", "validate_final"), true);
  assert.equal(can("agent", "image"), true);
  assert.equal(can("finance", "image"), false);
});
test("price lock is 30 days", () => {
  const d = 86_400_000;
  assert.equal(isQuoteLocked(0, 30 * d), true);
  assert.equal(isQuoteLocked(0, 30 * d + 1), false);
});
test("unwind estimate: returnable 60% at 15% handling, non-returnable resold at 25%", () => {
  const r = estimateUnwind({
    materialsPaidToSuppliersCents: 10_000_000,
    unspentFundsCents: 500_000,
    returnableSharePercent: 60,
    handlingFeePercent: 15,
    resaleRecoveryPercent: 25,
    cancellationPenaltyCents: 150_000,
  });
  assert.equal(r.refundedCents, 5_100_000);
  assert.equal(r.resaleCents, 1_000_000);
  assert.equal(r.sendToLenderCents, 5_100_000 + 1_000_000 + 500_000 - 150_000);
  assert.equal(r.lostCents, 10_000_000 - 6_100_000);
});
test("unwind: shortfall means the customer owes the company", () => {
  const r = estimateUnwind({
    materialsPaidToSuppliersCents: 0,
    unspentFundsCents: 0,
    returnableSharePercent: 0,
    handlingFeePercent: 15,
    resaleRecoveryPercent: 0,
    cancellationPenaltyCents: 150_000,
  });
  assert.equal(r.sendToLenderCents, 0);
  assert.equal(r.customerOwesCompanyCents, 150_000);
});
test("four business hours skip the weekend", () => {
  const friday = Date.UTC(2026, 11, 18, 14, 0); // Friday 16:00 SAST
  assert.equal(addBusinessHours(friday, 4), Date.UTC(2026, 11, 21, 9, 0)); // Monday 11:00 SAST
});
test("business hours start at 08:00 and stop at 17:00", () => {
  const early = Date.UTC(2026, 11, 21, 4, 0); // Monday 06:00 SAST
  assert.equal(addBusinessHours(early, 1), Date.UTC(2026, 11, 21, 7, 0)); // Monday 09:00 SAST
  const late = Date.UTC(2026, 11, 21, 16, 0); // Monday 18:00 SAST
  assert.equal(addBusinessHours(late, 2), Date.UTC(2026, 11, 22, 8, 0)); // Tuesday 10:00 SAST
});
