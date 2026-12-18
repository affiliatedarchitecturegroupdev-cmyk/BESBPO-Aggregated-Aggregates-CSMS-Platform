import { can, canMoveOrder, estimateUnwind, type OrderState } from "@csms/domain";
import { DEFAULT_CONFIG } from "@csms/fee-engine";
import { errorEnvelope, orderCreateSchema, parse, transitionSchema, unwindInputSchema } from "@csms/shared";
import { Hono } from "hono";
import { audit, newId, nowIso, orderRef, upsertUser } from "../db.ts";
import type { AppBindings } from "../env.ts";

interface OrderRow {
  id: string;
  order_ref: string;
  quote_id: string;
  user_id: string;
  state: OrderState;
  total_cents: number;
  delivery_address_id: string | null;
  referrer_code: string | null;
  delivery_method: string;
  created_at: string;
  updated_at: string;
}

const findOrder = async (db: D1Database, idOrRef: string): Promise<OrderRow | null> =>
  db.prepare("SELECT * FROM orders WHERE id=? OR order_ref=?").bind(idOrRef, idOrRef).first<OrderRow>();

const owns = (claims: { sub: string; role: string } | undefined, order: OrderRow): boolean =>
  Boolean(claims && (claims.role !== "customer" || claims.sub === order.user_id));

export const orders = new Hono<AppBindings>()
  .post("/", async (c) => {
    const parsed = parse(orderCreateSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const claims = c.get("claims");
    if (claims?.role !== "customer") {
      return c.json(errorEnvelope("unauthorised", "sign in to place an order", c.get("requestId")), 401);
    }
    const body = parsed.value;
    const quote = await c.env.DB.prepare("SELECT id, status, total_cents, expires_at FROM quotes WHERE id=?")
      .bind(body.quoteId)
      .first<{ id: string; status: string; total_cents: number; expires_at: string | null }>();
    if (!quote) return c.json(errorEnvelope("not_found", "quote not found", c.get("requestId")), 404);
    if (quote.status === "ordered") return c.json(errorEnvelope("conflict", "quote already ordered", c.get("requestId")), 409);
    if (quote.status === "expired" || (quote.expires_at && quote.expires_at < nowIso())) {
      return c.json(errorEnvelope("conflict", "quote expired", c.get("requestId")), 409);
    }
    if (quote.total_cents < DEFAULT_CONFIG.minLoanCents || quote.total_cents > DEFAULT_CONFIG.maxLoanCents) {
      return c.json(errorEnvelope("invalid_request", "financed total must be between R30 000 and R400 000", c.get("requestId")), 400);
    }

    await upsertUser(c.env.DB, {
      id: claims.sub,
      ...(claims.email ? { email: claims.email } : {}),
      ...(claims.name ? { name: claims.name } : {}),
      ...(body.customer?.mobile ? { mobile: body.customer.mobile } : {}),
    });

    const id = newId("ord");
    const ref = orderRef();
    const at = nowIso();
    const addressId = newId("adr");
    const { address } = body;
    await c.env.DB.batch([
      c.env.DB.prepare(
        "INSERT INTO addresses (id, user_id, label, line1, suburb, town, province, postal_code) VALUES (?,?,?,?,?,?,?,?)",
      ).bind(
        addressId,
        claims.sub,
        "delivery",
        address.line1,
        address.suburb ?? null,
        address.town,
        address.province,
        address.postalCode ?? null,
      ),
      c.env.DB.prepare(
        `INSERT INTO orders (id, order_ref, quote_id, user_id, state, total_cents, delivery_address_id, referrer_code, delivery_method, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      ).bind(id, ref, quote.id, claims.sub, "quoted", quote.total_cents, addressId, body.referrerCode ?? null, body.deliveryMethod, at, at),
      c.env.DB.prepare("UPDATE quotes SET status=? WHERE id=?").bind("ordered", quote.id),
    ]);
    await audit(c.env.DB, {
      actorId: claims.sub,
      actorRole: "customer",
      action: "order.created",
      entity: "order",
      entityId: id,
      detail: { orderRef: ref, quoteId: quote.id, totalCents: quote.total_cents },
    });
    return c.json({ id, orderRef: ref, state: "quoted", totalCents: quote.total_cents, createdAt: at }, 201);
  })
  .get("/", async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to see orders", c.get("requestId")), 401);
    const rows = await c.env.DB.prepare(
      `SELECT id, order_ref, state, total_cents, created_at, updated_at FROM orders WHERE user_id=? ORDER BY created_at DESC LIMIT 50`,
    )
      .bind(claims.sub)
      .all<{ id: string; order_ref: string; state: string; total_cents: number; created_at: string; updated_at: string }>();
    return c.json({
      items: rows.results.map((r) => ({
        id: r.id,
        orderRef: r.order_ref,
        state: r.state,
        totalCents: r.total_cents,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    });
  })
  .get("/:ref", async (c) => {
    const order = await findOrder(c.env.DB, c.req.param("ref"));
    const claims = c.get("claims");
    if (!order) return c.json(errorEnvelope("not_found", "order not found", c.get("requestId")), 404);
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to see this order", c.get("requestId")), 401);
    if (!owns(claims, order)) return c.json(errorEnvelope("forbidden", "not your order", c.get("requestId")), 403);
    const [lines, loan, timeline] = await Promise.all([
      c.env.DB.prepare("SELECT * FROM quote_lines WHERE quote_id=? ORDER BY id").bind(order.quote_id).all<Record<string, unknown>>(),
      c.env.DB.prepare(
        "SELECT state, lender_ref, loan_ref, amount_cents, term_months, insurance_accepted, updated_at FROM loans WHERE order_id=?",
      )
        .bind(order.id)
        .first<Record<string, unknown>>(),
      c.env.DB.prepare(
        `SELECT at, actor_role, action, detail_json FROM audit_log WHERE entity='order' AND entity_id=? ORDER BY at ASC LIMIT 60`,
      )
        .bind(order.id)
        .all<{ at: string; actor_role: string; action: string; detail_json: string | null }>(),
    ]);
    return c.json({
      order: {
        id: order.id,
        orderRef: order.order_ref,
        state: order.state,
        totalCents: order.total_cents,
        deliveryMethod: order.delivery_method,
        createdAt: order.created_at,
        updatedAt: order.updated_at,
      },
      lines: lines.results,
      loan,
      timeline: timeline.results.map((t) => ({
        at: t.at,
        actorRole: t.actor_role,
        action: t.action,
        detail: t.detail_json ? JSON.parse(t.detail_json) : null,
      })),
    });
  })
  .post("/:id/transition", async (c) => {
    const parsed = parse(transitionSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const order = await findOrder(c.env.DB, c.req.param("id"));
    const claims = c.get("claims");
    if (!order) return c.json(errorEnvelope("not_found", "order not found", c.get("requestId")), 404);
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to change an order", c.get("requestId")), 401);

    const to = parsed.value.to;
    if (claims.role === "customer" && claims.sub !== order.user_id) {
      return c.json(errorEnvelope("forbidden", "not your order", c.get("requestId")), 403);
    }
    if (!canMoveOrder(order.state, to)) {
      return c.json(errorEnvelope("conflict", `cannot move ${order.state} to ${to}`, c.get("requestId")), 409);
    }
    if (claims.role === "customer") {
      if (to !== "cancelled") return c.json(errorEnvelope("forbidden", "customers may only cancel", c.get("requestId")), 403);
    } else if (!can(claims.role, "status")) {
      return c.json(errorEnvelope("forbidden", "role cannot change order state", c.get("requestId")), 403);
    }
    const at = nowIso();
    await c.env.DB.prepare("UPDATE orders SET state=?, updated_at=? WHERE id=?").bind(to, at, order.id).run();
    await audit(c.env.DB, {
      actorId: claims.sub,
      actorRole: claims.role,
      action: "order.transition",
      entity: "order",
      entityId: order.id,
      detail: { from: order.state, to },
    });
    return c.json({ ok: true, state: to, updatedAt: at });
  })
  .post("/:ref/cancel-estimate", async (c) => {
    const parsed = parse(unwindInputSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const order = await findOrder(c.env.DB, c.req.param("ref"));
    if (!order) return c.json(errorEnvelope("not_found", "order not found", c.get("requestId")), 404);
    return c.json({
      orderRef: order.order_ref,
      estimate: estimateUnwind(parsed.value),
      policy: "DRAFT: legal review",
      note: "Estimate only. Supplier handling, resale recovery and the cancellation penalty are confirmed at unwind time.",
    });
  });
