import { INDICATIVE_RATE_PERCENT, INDICATIVE_TERM_MONTHS } from "@csms/domain";
import { DEFAULT_CONFIG, indicativeInstalmentCents } from "@csms/fee-engine";
import { errorEnvelope } from "@csms/shared";
import { Hono } from "hono";
import { nowIso, upsertUser } from "../db.ts";
import type { AppBindings } from "../env.ts";
import { requireCustomer } from "../middleware/auth.ts";
import { priceLines } from "../pricing.ts";

interface WishlistRow {
  product_id: string;
  quantity: number;
}

const rowsFor = (db: D1Database, userId: string) =>
  db.prepare("SELECT product_id, quantity FROM wishlist_items WHERE user_id=? ORDER BY created_at DESC").bind(userId).all<WishlistRow>();

export const wishlist = new Hono<AppBindings>()
  .use("*", requireCustomer)
  .get("/", async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to see your wishlist", c.get("requestId")), 401);
    const rows = await rowsFor(c.env.DB, claims.sub);
    const priced = await priceLines(
      c.env.DB,
      rows.results.map((row) => ({ productId: row.product_id, quantity: row.quantity, labourInLoan: true })),
    );
    return c.json({
      items: priced.lines,
      breakdown: priced.breakdown,
      monthlyCents: indicativeInstalmentCents(priced.breakdown.totalCents, INDICATIVE_RATE_PERCENT, INDICATIVE_TERM_MONTHS),
      withinCreditRange:
        priced.breakdown.totalCents >= DEFAULT_CONFIG.minLoanCents && priced.breakdown.totalCents <= DEFAULT_CONFIG.maxLoanCents,
      disclaimer:
        "Theoretical check only. It is not an affordability assessment or a credit decision. Only Nedbank assesses affordability.",
    });
  })
  .post("/", async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to save your wishlist", c.get("requestId")), 401);
    const body = (await c.req.json().catch(() => null)) as { productId?: unknown; quantity?: unknown } | null;
    const productId = typeof body?.productId === "string" ? body.productId.slice(0, 80) : "";
    const quantity = Number.isInteger(body?.quantity) ? Math.min(Math.max(Number(body?.quantity), 1), 10_000) : 1;
    if (!productId) return c.json(errorEnvelope("invalid_request", "productId is required", c.get("requestId")), 400);
    const product = await c.env.DB.prepare("SELECT id FROM products WHERE id=? AND active=1").bind(productId).first<{ id: string }>();
    if (!product) return c.json(errorEnvelope("not_found", "product not found", c.get("requestId")), 404);
    await upsertUser(c.env.DB, {
      id: claims.sub,
      ...(claims.email ? { email: claims.email } : {}),
      ...(claims.name ? { name: claims.name } : {}),
    });
    await c.env.DB.prepare(
      `INSERT INTO wishlist_items (user_id, product_id, quantity, created_at) VALUES (?,?,?,?)
       ON CONFLICT(user_id, product_id) DO UPDATE SET quantity=excluded.quantity`,
    )
      .bind(claims.sub, product.id, quantity, nowIso())
      .run();
    return c.json({ productId: product.id, quantity }, 201);
  })
  .delete("/:productId", async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to change your wishlist", c.get("requestId")), 401);
    await c.env.DB.prepare("DELETE FROM wishlist_items WHERE user_id=? AND product_id=?").bind(claims.sub, c.req.param("productId")).run();
    return c.json({ ok: true });
  })
  .post("/check", async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to check your wishlist", c.get("requestId")), 401);
    const rows = await rowsFor(c.env.DB, claims.sub);
    if (rows.results.length === 0) {
      return c.json({
        items: [],
        breakdown: { totalCents: 0 },
        monthlyCents: 0,
        withinCreditRange: false,
        disclaimer: "Add at least one item to check the credit range.",
      });
    }
    const priced = await priceLines(
      c.env.DB,
      rows.results.map((row) => ({ productId: row.product_id, quantity: row.quantity, labourInLoan: true })),
    );
    return c.json({
      items: priced.lines,
      breakdown: priced.breakdown,
      monthlyCents: indicativeInstalmentCents(priced.breakdown.totalCents, INDICATIVE_RATE_PERCENT, INDICATIVE_TERM_MONTHS),
      withinCreditRange:
        priced.breakdown.totalCents >= DEFAULT_CONFIG.minLoanCents && priced.breakdown.totalCents <= DEFAULT_CONFIG.maxLoanCents,
      disclaimer:
        "Theoretical check only. It is not an affordability assessment or a credit decision. Only Nedbank assesses affordability.",
    });
  });
