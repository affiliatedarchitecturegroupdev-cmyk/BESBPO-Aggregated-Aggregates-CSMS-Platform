import assert from "node:assert/strict";
import { test } from "node:test";
import { EMAIL_TEMPLATE_KEYS, localeFromLanguage, renderEmail } from "../src/emails.ts";

const locales = ["en", "zu", "af"] as const;

test("all 18 transactional templates render in three languages", () => {
  assert.equal(EMAIL_TEMPLATE_KEYS.length, 18);
  for (const key of EMAIL_TEMPLATE_KEYS) {
    for (const locale of locales) {
      const rendered = renderEmail(key, locale, {
        name: "Thandi",
        url: "https://credit.example.test/next",
        orderRef: "AA-1",
        quoteRef: "Q-1",
        totalCents: 120000,
        amountCents: 5000,
        dueDate: "2026-12-31",
        handle: "thandi",
        supplier: "Sample Supplier",
        period: "2026-11",
        reference: "EFT-1",
        outcome: "approved",
        note: "Looks good.",
        reason: "affordability",
        expiresMinutes: 15,
        itemCount: 2,
        unsubscribeUrl: "https://credit.example.test/unsubscribe?token=t",
      });
      assert.ok(rendered.subject.length > 3, `${key}/${locale} subject`);
      assert.ok(rendered.html.includes("Aggregated Aggregates"), `${key}/${locale} html`);
      assert.ok(rendered.text.includes("Thandi"), `${key}/${locale} text`);
    }
  }
});

test("email HTML escapes customer data", () => {
  const rendered = renderEmail("welcome", "en", { name: '<script>alert("x")</script>', url: "https://example.test" });
  assert.ok(!rendered.html.includes("<script>alert"));
  assert.ok(rendered.html.includes("&lt;script&gt;"));
});

test("locale detection falls back to English", () => {
  assert.equal(localeFromLanguage("zu-ZA,en;q=0.8"), "zu");
  assert.equal(localeFromLanguage("af"), "af");
  assert.equal(localeFromLanguage("fr-FR"), "en");
  assert.equal(localeFromLanguage(null), "en");
});
