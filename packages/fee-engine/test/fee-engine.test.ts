import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyUplift,
  computeFees,
  creatorCommissionCents,
  creatorRateBp,
  DEFAULT_CONFIG,
  formatRand,
  indicativeInstalmentCents,
} from "../src/index.ts";

test("required example: R38 600 materials, no labour => R42 921.30 (orchestration truncated)", () => {
  const r = computeFees([{ materialCents: 3_860_000, labourInLoan: false }]);
  assert.equal(r.surchargeCents, 308_800);
  assert.equal(r.consultationFeeCents, 59_900);
  assert.equal(r.subtotalCents, 4_228_700);
  assert.equal(r.orchestrationFeeCents, 63_430); // 634.305 truncated, not rounded
  assert.equal(r.totalCents, 4_292_130);
});
test("empty cart has no fees", () => {
  const r = computeFees([]);
  assert.equal(r.totalCents, 0);
  assert.equal(r.limit, "empty");
});
test("labour is 35% of materials where financed inside the loan", () => {
  const r = computeFees([
    { materialCents: 1_000_000, labourInLoan: true },
    { materialCents: 1_000_000, labourInLoan: false },
  ]);
  assert.equal(r.labourCents, 350_000);
});
test("flat mode: whole base at 3% once above R150 000", () => {
  const r = computeFees([{ materialCents: 20_000_000, labourInLoan: false }]);
  assert.equal(r.surchargeCents, 600_000);
});
test("tiered mode: 8% to R150 000 then 3%", () => {
  const r = computeFees([{ materialCents: 20_000_000, labourInLoan: false }], { ...DEFAULT_CONFIG, surchargeMode: "tiered" });
  assert.equal(r.surchargeCents, 1_200_000 + 150_000);
});
test("limit flags", () => {
  assert.equal(computeFees([{ materialCents: 100_000, labourInLoan: false }]).limit, "below_minimum");
  assert.equal(computeFees([{ materialCents: 40_000_000, labourInLoan: false }]).limit, "above_maximum");
  assert.equal(computeFees([{ materialCents: 5_000_000, labourInLoan: false }]).limit, "ok");
});
test("rejects fractional cents", () => {
  assert.throws(() => computeFees([{ materialCents: 10.5, labourInLoan: false }]));
});
test("uplift rounds half up", () => {
  assert.equal(applyUplift(18_900, 8), 20_412);
  assert.equal(applyUplift(59_900, 4), 62_296);
});
test("instalment and formatting", () => {
  assert.equal(indicativeInstalmentCents(1_200_000, 0, 12), 100_000);
  assert.ok(indicativeInstalmentCents(1_200_000, 14.75, 36) > 100_000 / 3);
  assert.equal(formatRand(4_292_130), "R42 921.30");
});

import { readFileSync } from "node:fs";

test("golden vectors generated from the prototype engine match to the cent", () => {
  const vectors = JSON.parse(readFileSync(new URL("./golden.json", import.meta.url), "utf8"));
  assert.ok(vectors.length >= 20);
  for (const v of vectors) {
    const lines = v.scenario.lineMaterialCents.map((m: number) => ({ materialCents: m, labourInLoan: v.scenario.labourInLoan }));
    const r = computeFees(lines, { ...DEFAULT_CONFIG, surchargeMode: v.scenario.surchargeMode });
    assert.equal(r.totalCents, v.expected.totalCents);
    assert.equal(v.diffCents, 0, "prototype and engine must agree");
  }
});

test("creator commission uses materials and services only", () => {
  assert.equal(creatorCommissionCents(10_000_000, 120), 120_000);
  assert.equal(creatorCommissionCents(3_860_000, 50), 19_300);
  assert.equal(creatorRateBp("voucher", 0), 80);
  assert.equal(creatorRateBp("cash", 9_999_999), 50);
  assert.equal(creatorRateBp("cash", 10_000_000), 80);
  assert.equal(creatorRateBp("cash", 50_000_000), 120);
});
