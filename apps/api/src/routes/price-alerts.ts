import { errorEnvelope } from "@csms/shared";
import { Hono } from "hono";
import { newId, nowIso, upsertUser } from "../db.ts";
import type { AppBindings } from "../env.ts";
import { requireCustomer } from "../middleware/auth.ts";

interface AlertRow {
  id: string;
  product_id: string;
  product_name: string;
  unit: string;
  base_price_cents: number;
  target_price_cents: number | null;
  status: "active" | "cancelled";
  created_at: string;
  last_notified_at: string | null;
}

const toDto = (row: AlertRow) => ({
  id: row.id,
  productId: row.product_id,
  productName: row.product_name,
  unit: row.unit,
  currentPriceCents: row.base_price_cents,
  targetPriceCents: row.target_price_cents,
  status: row.status,
  createdAt: row.created_at,
  lastNotifiedAt: row.last_notified_at,
});

const SELECT = `SELECT a.id, a.product_id, p.name AS product_name, p.unit, p.base_price_cents,
  a.target_price_cents, a.status, a.created_at, a.last_notified_at
  FROM price_alerts a JOIN products p ON p.id=a.product_id`;

export const priceAlerts = new Hono<AppBindings>()
  .use("*", requireCustomer)
  .get("/", async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to see price alerts", c.get("requestId")), 401);
    const rows = await c.env.DB.prepare(`${SELECT} WHERE a.user_id=? ORDER BY a.created_at DESC`).bind(claims.sub).all<AlertRow>();
    return c.json({ items: rows.results.map(toDto) });
  })
  .post("/", async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to set a price alert", c.get("requestId")), 401);
    const body = (await c.req.json().catch(() => null)) as { productId?: unknown; targetPriceCents?: unknown } | null;
    const productId = typeof body?.productId === "string" ? body.productId.slice(0, 80) : "";
    if (!productId) return c.json(errorEnvelope("invalid_request", "productId is required", c.get("requestId")), 400);
    const target =
      body?.targetPriceCents === undefined || body.targetPriceCents === null || body.targetPriceCents === ""
        ? null
        : Number(body.targetPriceCents);
    if (target !== null && (!Number.isInteger(target) || target < 0)) {
      return c.json(errorEnvelope("invalid_request", "targetPriceCents must be a whole number of cents", c.get("requestId")), 400);
    }
    const product = await c.env.DB.prepare("SELECT id FROM products WHERE id=? AND active=1").bind(productId).first<{ id: string }>();
    if (!product) return c.json(errorEnvelope("not_found", "product not found", c.get("requestId")), 404);
    await upsertUser(c.env.DB, {
      id: claims.sub,
      ...(claims.email ? { email: claims.email } : {}),
      ...(claims.name ? { name: claims.name } : {}),
    });
    const existing = await c.env.DB.prepare("SELECT id FROM price_alerts WHERE user_id=? AND product_id=? AND status='active'")
      .bind(claims.sub, product.id)
      .first<{ id: string }>();
    const id = existing?.id ?? newId("pal");
    if (existing) {
      await c.env.DB.prepare("UPDATE price_alerts SET target_price_cents=? WHERE id=?").bind(target, id).run();
    } else {
      await c.env.DB.prepare(
        "INSERT INTO price_alerts (id, user_id, product_id, target_price_cents, status, created_at) VALUES (?,?,?,?,'active',?)",
      )
        .bind(id, claims.sub, product.id, target, nowIso())
        .run();
    }
    const row = await c.env.DB.prepare(`${SELECT} WHERE a.id=?`).bind(id).first<AlertRow>();
    return c.json(row ? toDto(row) : { id, productId: product.id, targetPriceCents: target }, 201);
  })
  .delete("/:id", async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to cancel a price alert", c.get("requestId")), 401);
    const result = await c.env.DB.prepare("UPDATE price_alerts SET status='cancelled' WHERE id=? AND user_id=? AND status='active'")
      .bind(c.req.param("id"), claims.sub)
      .run();
    if (Number(result.meta.changes ?? 0) === 0) {
      return c.json(errorEnvelope("not_found", "price alert not found", c.get("requestId")), 404);
    }
    return c.json({ ok: true });
  });
