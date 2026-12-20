import assert from "node:assert/strict";
import { test } from "node:test";
import { renderWhatsApp, renderWhatsAppBody, WHATSAPP_TEMPLATES } from "../src/notifications.ts";

test("WhatsApp templates render in three languages", () => {
  const samples: Record<string, string[]> = {
    order_update: ["Thandi", "AA-1", "in delivery"],
    supplier_order_request: ["Thandi", "AA-1", "R1 000,00", "today 12:00"],
    payment_reminder: ["Thandi", "R1 200.00", "AA-1", "2026-12-31"],
    creator_payout: ["Thandi", "R500.00", "2026-11", "EFT-1"],
  };
  for (const template of WHATSAPP_TEMPLATES) {
    for (const locale of ["en", "zu", "af"] as const) {
      const message = renderWhatsApp(template, locale, samples[template] ?? []);
      assert.equal(message.template, template);
      assert.equal(message.language.code, locale);
      assert.ok(message.body.includes("{{1}}"));
      const body = renderWhatsAppBody(template, locale, samples[template] ?? []);
      assert.ok(body.includes("Thandi"), `${template}/${locale}`);
      assert.ok(!body.includes("{{"), `${template}/${locale}`);
    }
  }
});

test("WhatsApp templates reject the wrong number of parameters", () => {
  assert.throws(() => renderWhatsApp("order_update", "en", ["Thandi"]), /needs 3 parameters/);
});
