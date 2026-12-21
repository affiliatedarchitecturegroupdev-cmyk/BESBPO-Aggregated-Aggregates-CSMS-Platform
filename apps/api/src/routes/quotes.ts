import { PRICE_LOCK_DAYS } from "@csms/domain";
import { errorEnvelope, parse, priceRequestSchema, quoteCreateSchema } from "@csms/shared";
import { localeFromLanguage } from "@csms/shared/emails";
import { Hono } from "hono";
import { newId, nowIso, upsertUser } from "../db.ts";
import { queueEmail } from "../email.ts";
import type { AppBindings } from "../env.ts";
import { findActiveVoucher } from "../loyalty.ts";
import { priceLines } from "../pricing.ts";

export const quotes = new Hono<AppBindings>()
  .post("/price", async (c) => {
    const parsed = parse(priceRequestSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    try {
      const priced = await priceLines(c.env.DB, parsed.value.lines, {
        ...(parsed.value.upliftPercent !== undefined ? { upliftPercent: parsed.value.upliftPercent } : {}),
        ...(parsed.value.surchargeMode ? { surchargeMode: parsed.value.surchargeMode } : {}),
      });
      return c.json(priced);
    } catch (error) {
      if (error instanceof Error && error.name === "UnknownProduct") {
        return c.json(errorEnvelope("invalid_request", error.message, c.get("requestId")), 400);
      }
      throw error;
    }
  })
  .post("/", async (c) => {
    const parsed = parse(quoteCreateSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const claims = c.get("claims");
    let priced: Awaited<ReturnType<typeof priceLines>>;
    try {
      priced = await priceLines(c.env.DB, parsed.value.lines);
    } catch (error) {
      if (error instanceof Error && error.name === "UnknownProduct") {
        return c.json(errorEnvelope("invalid_request", error.message, c.get("requestId")), 400);
      }
      throw error;
    }
    if (claims)
      await upsertUser(c.env.DB, {
        id: claims.sub,
        ...(claims.email ? { email: claims.email } : {}),
        ...(claims.name ? { name: claims.name } : {}),
      });
    const b = priced.breakdown;
    let voucher: Awaited<ReturnType<typeof findActiveVoucher>> = null;
    if (parsed.value.voucherCode) {
      if (claims?.role !== "customer") {
        return c.json(errorEnvelope("invalid_request", "sign in to use a voucher", c.get("requestId")), 400);
      }
      voucher = await findActiveVoucher(c.env.DB, claims.sub, parsed.value.voucherCode);
      if (!voucher) return c.json(errorEnvelope("invalid_request", "voucher is not available", c.get("requestId")), 400);
      if (b.totalCents < voucher.min_spend_cents) {
        return c.json(errorEnvelope("invalid_request", "the basket is below the voucher minimum spend", c.get("requestId")), 400);
      }
    }
    const discountCents = voucher ? Math.min(Number(voucher.value_cents), b.totalCents) : 0;
    const totalCents = b.totalCents - discountCents;
    const id = newId("quo");
    const createdAt = nowIso();
    const expiresAt = new Date(Date.now() + PRICE_LOCK_DAYS * 86_400_000).toISOString();
    const statements = [
      c.env.DB.prepare(
        `INSERT INTO quotes (id, user_id, status, labour_mode, materials_cents, labour_cents, surcharge_cents, consultation_fee_cents,
         orchestration_fee_cents, total_cents, fee_config_json, locked_at, expires_at, created_at, discount_cents, voucher_code)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      ).bind(
        id,
        claims?.sub ?? null,
        "open",
        parsed.value.labourMode ?? "inside_loan",
        b.materialsCents,
        b.labourCents,
        b.surchargeCents,
        b.consultationFeeCents,
        b.orchestrationFeeCents,
        totalCents,
        JSON.stringify({ surchargeMode: "flat", upliftPercent: 8 }),
        createdAt,
        expiresAt,
        createdAt,
        discountCents,
        voucher?.code ?? null,
      ),
      ...priced.lines.map((line) =>
        c.env.DB.prepare(
          `INSERT INTO quote_lines (id, quote_id, product_id, description, quantity, unit_price_cents, line_cents, tier, labour_in_loan)
           VALUES (?,?,?,?,?,?,?,?,?)`,
        ).bind(
          newId("ql"),
          id,
          line.productId,
          line.name,
          line.quantity,
          line.unitPriceCents,
          line.lineCents,
          null,
          line.labourInLoan ? 1 : 0,
        ),
      ),
    ];
    await c.env.DB.batch(statements);
    if (claims?.email) {
      await queueEmail(c.env, {
        to: claims.email,
        template: "quote_ready",
        locale: localeFromLanguage(c.req.header("accept-language")),
        data: {
          name: claims.name ?? claims.email.split("@")[0],
          quoteRef: id.slice(-8).toUpperCase(),
          totalCents,
          url: `${c.env.PUBLIC_WEB_URL ?? new URL(c.req.url).origin}/checkout?quote=${id}`,
        },
      }).catch(() => undefined);
    }
    return c.json(
      {
        id,
        status: "open",
        labourMode: parsed.value.labourMode ?? "inside_loan",
        lines: priced.lines,
        breakdown: { ...b, discountCents, totalCents },
        voucher: voucher ? { code: voucher.code, valueCents: discountCents, minSpendCents: voucher.min_spend_cents } : null,
        lockedAt: createdAt,
        expiresAt,
        createdAt,
      },
      201,
    );
  })
  .get("/:id", async (c) => {
    const id = c.req.param("id");
    const quote = await c.env.DB.prepare("SELECT * FROM quotes WHERE id=?").bind(id).first<Record<string, unknown>>();
    if (!quote) return c.json(errorEnvelope("not_found", "quote not found", c.get("requestId")), 404);
    const lines = await c.env.DB.prepare("SELECT * FROM quote_lines WHERE quote_id=? ORDER BY id").bind(id).all<Record<string, unknown>>();
    return c.json({ quote, lines: lines.results });
  });
