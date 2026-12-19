import assert from "node:assert/strict";
import { test } from "node:test";
import { planTemplate, templateDefinitions } from "../src/completeness.ts";

const quantity = (id: string, productId: string): number => {
  const plan = planTemplate(id);
  assert.ok(plan, `${id} should exist`);
  return plan.lines.find((line) => line.productId === productId)?.quantity ?? 0;
};

test("seven completeness templates reproduce the prototype quantities", () => {
  assert.equal(templateDefinitions.length, 7);
  assert.equal(quantity("roof", "ibr"), 40);
  assert.equal(quantity("roof", "timber"), 50);
  assert.equal(quantity("roof", "screws"), 7);
  assert.equal(quantity("roof", "insul"), 12);
  assert.equal(quantity("paving", "paver"), 42);
  assert.equal(quantity("paving", "edging"), 26);
  assert.equal(quantity("wall", "brick"), 5900);
  assert.equal(quantity("wall", "cement"), 37);
  assert.equal(quantity("bath", "tile"), 6);
  assert.equal(quantity("kit", "cab"), 4);
  assert.equal(quantity("solar", "mount"), 2);
  assert.equal(quantity("ext", "brick"), 2200);
  assert.equal(quantity("ext", "ibr"), 7);
});

test("every template separates Essential, Recommended and Optional lines", () => {
  for (const definition of templateDefinitions) {
    const plan = planTemplate(definition.id);
    assert.ok(plan);
    const tiers = new Set(plan.lines.map((line) => line.tier));
    assert.ok(tiers.has("essential"), `${definition.id} needs an Essential line`);
    assert.ok(tiers.has("recommended"), `${definition.id} needs a Recommended line`);
    assert.ok(tiers.has("optional"), `${definition.id} needs an Optional line`);
    assert.equal(plan.completeness.percent, 100);
    assert.equal(plan.completeness.essential.selected, plan.completeness.essential.total);
    assert.equal(plan.completeness.recommended.selected, plan.completeness.recommended.total);
    assert.equal(plan.completeness.optional.selected, 0);
  }
});

test("template inputs are clamped to their safe range", () => {
  const plan = planTemplate("roof", { n: 100000 });
  assert.ok(plan);
  assert.equal(plan.inputs.n, 500);
  assert.equal(plan.lines[0]?.quantity, 500);
});
