import assert from "node:assert/strict";
import { test } from "node:test";
import { addWorkingDays, openSecret, payoutDueDate, sealSecret } from "../src/payout.ts";

test("sealed bank details round-trip and need the same secret", async () => {
  const sealed = await sealSecret("1234567890", "payout-secret");
  assert.notEqual(sealed.sealed, "1234567890");
  assert.equal(await openSecret(sealed.sealed, sealed.iv, "payout-secret"), "1234567890");
  await assert.rejects(openSecret(sealed.sealed, sealed.iv, "other-secret"));
});

test("working days skip weekends and fixed South African holidays", () => {
  assert.equal(addWorkingDays("2026-12-18", 1), "2026-12-21");
  assert.equal(addWorkingDays("2026-12-24", 1), "2026-12-28");
  assert.equal(payoutDueDate("2026-12-31"), addWorkingDays("2026-12-31", 21));
});
