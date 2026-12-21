import { can, canMoveOrder, estimateUnwind, type OrderState } from "@csms/domain";
import { DEFAULT_CONFIG } from "@csms/fee-engine";
import { errorEnvelope, orderCreateSchema, parse, transitionSchema, unwindStartSchema } from "@csms/shared";
import { localeFromLanguage } from "@csms/shared/emails";
import { Hono } from "hono";
import { createEarningForDeliveredOrder } from "../creators.ts";
import { audit, newId, nowIso, orderRef, upsertUser } from "../db.ts";
import { queueEmail } from "../email.ts";
import type { AppBindings } from "../env.ts";
import { buildCashInvoicePdf, type InvoiceLine } from "../invoice.ts";
import { awardLoyaltyForDeliveredOrder, findActiveVoucher } from "../loyalty.ts";
import { requireCustomer } from "../middleware/auth.ts";
import { notify, queueWhatsApp } from "../notifications.ts";
import { readUnwindPolicy } from "../unwind.ts";

export interface OrderRow {
  id: string;
  order_ref: string;
  quote_id: string;
  user_id: string;
  state: OrderState;
  total_cents: number;
  delivery_address_id: string | null;
  referrer_code: string | null;
  delivery_method: string;
  delivery_partner: string | null;
  created_at: string;
  updated_at: string;
}

const returnRef = (now = new Date()): string => {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  const suffix = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
  return `RET-${now.getUTCFullYear()}-${suffix}`;
};

const findOrder = async (db: D1Database, idOrRef: string): Promise<OrderRow | null> =>
  db.prepare("SELECT * FROM orders WHERE id=? OR order_ref=?").bind(idOrRef, idOrRef).first<OrderRow>();

const owns = (claims: { sub: string; role: string } | undefined, order: OrderRow): boolean =>
  Boolean(claims && (claims.role !== "customer" || claims.sub === order.user_id));

interface CashInvoiceRow {
  id: string;
  invoice_number: string;
  status: string;
  subtotal_cents: number;
  vat_cents: number;
  total_cents: number;
  issued_at: string;
  due_at: string;
}

const invoiceNumber = (ref: string): string => `CASH-${ref.replace(/^AA-/, "")}`;

export async function invoiceFor(db: D1Database, orderId: string): Promise<CashInvoiceRow | null> {
  return db
    .prepare(
      "SELECT id, invoice_number, status, subtotal_cents, vat_cents, total_cents, issued_at, due_at FROM cash_invoices WHERE order_id=?",
    )
    .bind(orderId)
    .first<CashInvoiceRow>();
}

async function ensureCashInvoice(db: D1Database, order: OrderRow, actorId: string): Promise<CashInvoiceRow> {
  const existing = await invoiceFor(db, order.id);
  if (existing) return existing;
  const quote = await db
    .prepare(
      "SELECT materials_cents, labour_cents, surcharge_cents, consultation_fee_cents, orchestration_fee_cents, total_cents FROM quotes WHERE id=?",
    )
    .bind(order.quote_id)
    .first<{
      materials_cents: number;
      labour_cents: number;
      surcharge_cents: number;
      consultation_fee_cents: number;
      orchestration_fee_cents: number;
      total_cents: number;
    }>();
  if (!quote) throw new Error("quote missing for order");
  const vatCents = Math.round((quote.total_cents * 15) / 115);
  const id = newId("cashinv");
  const issuedAt = nowIso();
  const dueAt = new Date(Date.now() + 7 * 86_400_000).toISOString();
  const row: CashInvoiceRow = {
    id,
    invoice_number: invoiceNumber(order.order_ref),
    status: "issued",
    subtotal_cents: quote.total_cents - vatCents,
    vat_cents: vatCents,
    total_cents: quote.total_cents,
    issued_at: issuedAt,
    due_at: dueAt,
  };
  await db
    .prepare(
      "INSERT INTO cash_invoices (id, order_id, invoice_number, status, subtotal_cents, vat_cents, total_cents, issued_at, due_at, created_by) VALUES (?,?,?,?,?,?,?,?,?,?)",
    )
    .bind(
      row.id,
      order.id,
      row.invoice_number,
      row.status,
      row.subtotal_cents,
      row.vat_cents,
      row.total_cents,
      row.issued_at,
      row.due_at,
      actorId,
    )
    .run();
  await audit(db, {
    actorId,
    actorRole: "customer",
    action: "cash_invoice.issued",
    entity: "cash_invoice",
    entityId: row.id,
    detail: { orderRef: order.order_ref, totalCents: row.total_cents },
  });
  return row;
}

export async function invoiceData(db: D1Database, order: OrderRow, invoice: CashInvoiceRow) {
  const [user, quote, lines] = await Promise.all([
    db.prepare("SELECT full_name, email FROM users WHERE id=?").bind(order.user_id).first<{ full_name: string | null; email: string }>(),
    db
      .prepare(
        "SELECT materials_cents, labour_cents, surcharge_cents, consultation_fee_cents, orchestration_fee_cents FROM quotes WHERE id=?",
      )
      .bind(order.quote_id)
      .first<{
        materials_cents: number;
        labour_cents: number;
        surcharge_cents: number;
        consultation_fee_cents: number;
        orchestration_fee_cents: number;
      }>(),
    db
      .prepare("SELECT description, quantity, unit_price_cents, line_cents FROM quote_lines WHERE quote_id=? ORDER BY id")
      .bind(order.quote_id)
      .all<{ description: string; quantity: number; unit_price_cents: number; line_cents: number }>(),
  ]);
  const invoiceLines: InvoiceLine[] = lines.results.map((line) => ({
    description: line.description,
    quantity: line.quantity,
    unitPriceCents: line.unit_price_cents,
    lineCents: line.line_cents,
  }));
  if (quote?.labour_cents) {
    invoiceLines.push({
      description: "Labour estimate (35%)",
      quantity: 1,
      unitPriceCents: quote.labour_cents,
      lineCents: quote.labour_cents,
    });
  }
  if (quote?.surcharge_cents) {
    invoiceLines.push({
      description: "Facilitation surcharge",
      quantity: 1,
      unitPriceCents: quote.surcharge_cents,
      lineCents: quote.surcharge_cents,
    });
  }
  if (quote?.consultation_fee_cents) {
    invoiceLines.push({
      description: "Consultation fee",
      quantity: 1,
      unitPriceCents: quote.consultation_fee_cents,
      lineCents: quote.consultation_fee_cents,
    });
  }
  if (quote?.orchestration_fee_cents) {
    invoiceLines.push({
      description: "Orchestration fee",
      quantity: 1,
      unitPriceCents: quote.orchestration_fee_cents,
      lineCents: quote.orchestration_fee_cents,
    });
  }
  return {
    invoiceNumber: invoice.invoice_number,
    orderRef: order.order_ref,
    issuedAt: invoice.issued_at,
    dueAt: invoice.due_at,
    customerName: user?.full_name ?? "Customer",
    customerEmail: user?.email ?? "",
    subtotalCents: invoice.subtotal_cents,
    vatCents: invoice.vat_cents,
    totalCents: invoice.total_cents,
    lines: invoiceLines,
  };
}

const canSeeOrder = (c: { get: (key: "claims") => { sub: string; role: string } | undefined }, order: OrderRow): boolean => {
  const claims = c.get("claims");
  return Boolean(claims && owns(claims, order));
};

export const orders = new Hono<AppBindings>()
  .post("/", async (c) => {
    const parsed = parse(orderCreateSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const claims = c.get("claims");
    if (claims?.role !== "customer") {
      return c.json(errorEnvelope("unauthorised", "sign in to place an order", c.get("requestId")), 401);
    }
    const body = parsed.value;
    const quote = await c.env.DB.prepare(
      "SELECT id, user_id, status, total_cents, discount_cents, voucher_code, expires_at FROM quotes WHERE id=?",
    )
      .bind(body.quoteId)
      .first<{
        id: string;
        user_id: string | null;
        status: string;
        total_cents: number;
        discount_cents: number;
        voucher_code: string | null;
        expires_at: string | null;
      }>();
    if (!quote) return c.json(errorEnvelope("not_found", "quote not found", c.get("requestId")), 404);
    if (quote.user_id && quote.user_id !== claims.sub) {
      return c.json(errorEnvelope("forbidden", "not your quote", c.get("requestId")), 403);
    }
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
    const basket = await c.env.DB.prepare(
      `SELECT COUNT(*) AS lines, SUM(CASE WHEN p.heavy=0 AND p.pargo_eligible=1 THEN 0 ELSE 1 END) AS manual
       FROM quote_lines ql JOIN products p ON p.id=ql.product_id WHERE ql.quote_id=?`,
    )
      .bind(quote.id)
      .first<{ lines: number; manual: number | null }>();
    const deliveryPartner =
      body.deliveryMethod === "collect" ? "collection" : basket && basket.lines > 0 && !basket.manual ? "pargo" : "besbpo_fleet";
    let claimedVoucherId: string | null = null;
    if (quote.voucher_code) {
      const voucher = await findActiveVoucher(c.env.DB, claims.sub, quote.voucher_code);
      if (!voucher || quote.total_cents + quote.discount_cents < voucher.min_spend_cents) {
        return c.json(errorEnvelope("conflict", "voucher is no longer available", c.get("requestId")), 409);
      }
      const claimed = await c.env.DB.prepare("UPDATE vouchers SET status='redeemed', redeemed_at=? WHERE id=? AND status='active'")
        .bind(at, voucher.id)
        .run();
      if (Number(claimed.meta.changes ?? 0) === 0) {
        return c.json(errorEnvelope("conflict", "voucher is no longer available", c.get("requestId")), 409);
      }
      claimedVoucherId = voucher.id;
    }
    try {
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
          `INSERT INTO orders (id, order_ref, quote_id, user_id, state, total_cents, delivery_address_id, referrer_code, delivery_method, delivery_partner, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        ).bind(
          id,
          ref,
          quote.id,
          claims.sub,
          "quoted",
          quote.total_cents,
          addressId,
          body.referrerCode ?? null,
          body.deliveryMethod,
          deliveryPartner,
          at,
          at,
        ),
        c.env.DB.prepare("UPDATE quotes SET status=? WHERE id=?").bind("ordered", quote.id),
        c.env.DB.prepare("UPDATE vouchers SET redeemed_order_id=? WHERE upper(code)=?").bind(id, quote.voucher_code),
      ]);
    } catch (error) {
      if (claimedVoucherId) {
        await c.env.DB.prepare(
          "UPDATE vouchers SET status='active', redeemed_order_id=NULL, redeemed_at=NULL WHERE id=? AND status='redeemed'",
        )
          .bind(claimedVoucherId)
          .run();
      }
      throw error;
    }
    await audit(c.env.DB, {
      actorId: claims.sub,
      actorRole: "customer",
      action: "order.created",
      entity: "order",
      entityId: id,
      detail: { orderRef: ref, quoteId: quote.id, totalCents: quote.total_cents },
    });
    await notify(c.env, {
      userId: claims.sub,
      kind: "order",
      title: "Order confirmed",
      body: `Order ${ref} is in for R${(quote.total_cents / 100).toFixed(2)}.`,
      href: `/orders/${ref}`,
    });
    if (claims.email) {
      await queueEmail(c.env, {
        to: claims.email,
        template: "order_confirmation",
        locale: localeFromLanguage(c.req.header("accept-language")),
        data: {
          name: claims.name ?? claims.email.split("@")[0],
          orderRef: ref,
          totalCents: quote.total_cents,
          url: `${c.env.PUBLIC_WEB_URL ?? new URL(c.req.url).origin}/orders/${ref}`,
        },
      }).catch(() => undefined);
    }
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
    const [lines, loan, timeline, notifications, issues, unwind, reviews, returns, returnLines] = await Promise.all([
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
      c.env.DB.prepare(
        "SELECT kind, title, body, created_at FROM notifications WHERE user_id=? AND href=? ORDER BY created_at ASC LIMIT 40",
      )
        .bind(order.user_id, `/orders/${order.order_ref}`)
        .all<{ kind: string; title: string; body: string; created_at: string }>(),
      c.env.DB.prepare(
        "SELECT id, kind, description, status, remedy, created_at, updated_at, resolved_at FROM delivery_issues WHERE order_id=? ORDER BY created_at DESC",
      )
        .bind(order.id)
        .all<Record<string, unknown>>(),
      c.env.DB.prepare(
        `SELECT status, materials_paid_to_suppliers_cents, unspent_funds_cents, returnable_share_percent,
                handling_fee_percent, resale_recovery_percent, cancellation_penalty_cents, refunded_cents,
                resale_cents, recovered_cents, lost_cents, send_to_lender_cents, customer_owes_company_cents,
                actual_supplier_recovery_cents, actual_send_to_lender_cents, actual_customer_owes_company_cents,
                created_at, completed_at
         FROM order_unwinds WHERE order_id=?`,
      )
        .bind(order.id)
        .first<Record<string, unknown>>(),
      c.env.DB.prepare(
        "SELECT id, product_id, rating, title, body, status, moderation_note, created_at FROM product_reviews WHERE order_id=? ORDER BY created_at DESC",
      )
        .bind(order.id)
        .all<Record<string, unknown>>(),
      c.env.DB.prepare(
        `SELECT id, reference, kind, reason, detail, status, refund_method, refund_cents, resolution_note,
                requested_at, decided_at, received_at, completed_at, updated_at
         FROM order_returns WHERE order_id=? ORDER BY requested_at DESC`,
      )
        .bind(order.id)
        .all<Record<string, unknown>>(),
      c.env.DB.prepare(
        `SELECT l.id, l.return_id, l.product_id, l.description, l.quantity, l.unit_price_cents, l.line_cents
         FROM order_return_lines l JOIN order_returns r ON r.id=l.return_id WHERE r.order_id=? ORDER BY l.id`,
      )
        .bind(order.id)
        .all<Record<string, unknown>>(),
    ]);
    return c.json({
      order: {
        id: order.id,
        orderRef: order.order_ref,
        state: order.state,
        totalCents: order.total_cents,
        deliveryMethod: order.delivery_method,
        deliveryPartner: order.delivery_partner ?? (order.delivery_method === "collect" ? "collection" : "besbpo_fleet"),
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
      notifications: notifications.results,
      issues: issues.results,
      reviews: reviews.results,
      returns: returns.results.map((item) => ({
        ...item,
        items: returnLines.results.filter((line) => line.return_id === item.id),
      })),
      unwind,
    });
  })
  .post("/:ref/returns", requireCustomer, async (c) => {
    const order = await findOrder(c.env.DB, c.req.param("ref"));
    if (!order) return c.json(errorEnvelope("not_found", "order not found", c.get("requestId")), 404);
    if (order.user_id !== c.get("claims")?.sub) return c.json(errorEnvelope("forbidden", "not your order", c.get("requestId")), 403);
    if (!["delivered", "closed"].includes(order.state)) {
      return c.json(errorEnvelope("conflict", "returns open after delivery", c.get("requestId")), 409);
    }
    const body = (await c.req.json().catch(() => null)) as {
      kind?: unknown;
      reason?: unknown;
      detail?: unknown;
      items?: unknown;
      refundMethod?: unknown;
    } | null;
    const kind = body?.kind === "exchange" ? "exchange" : body?.kind === "return" ? "return" : null;
    const reasons = ["damaged", "wrong", "faulty", "not_needed", "other"];
    const reason = typeof body?.reason === "string" && reasons.includes(body.reason) ? body.reason : null;
    const detail = typeof body?.detail === "string" ? body.detail.trim().slice(0, 1000) : "";
    const refundMethod = body?.refundMethod === "eft" || body?.refundMethod === "credit_note" ? body.refundMethod : "original_card";
    if (!kind || !reason || (kind === "return" && detail.length < 10 && reason === "other")) {
      return c.json(
        errorEnvelope("invalid_request", "choose return or exchange, a reason and describe other reasons", c.get("requestId")),
        400,
      );
    }
    const requested = new Map<string, number>();
    for (const item of Array.isArray(body?.items) ? body.items : []) {
      const productId = typeof (item as { productId?: unknown })?.productId === "string" ? (item as { productId: string }).productId : "";
      const quantity = Number((item as { quantity?: unknown })?.quantity);
      if (!productId || !Number.isInteger(quantity) || quantity < 1) {
        return c.json(errorEnvelope("invalid_request", "each item needs a productId and a positive quantity", c.get("requestId")), 400);
      }
      requested.set(productId, (requested.get(productId) ?? 0) + quantity);
    }
    if (requested.size === 0) return c.json(errorEnvelope("invalid_request", "choose at least one item", c.get("requestId")), 400);
    const lines = await c.env.DB.prepare("SELECT product_id, description, quantity, unit_price_cents FROM quote_lines WHERE quote_id=?")
      .bind(order.quote_id)
      .all<{ product_id: string | null; description: string; quantity: number; unit_price_cents: number }>();
    const selected = [];
    for (const [productId, quantity] of requested) {
      const line = lines.results.find((item) => item.product_id === productId);
      if (!line) return c.json(errorEnvelope("forbidden", "an item is not on this order", c.get("requestId")), 403);
      if (quantity > line.quantity) {
        return c.json(
          errorEnvelope("invalid_request", `you can return at most ${line.quantity} of ${line.description}`, c.get("requestId")),
          400,
        );
      }
      selected.push({ productId, description: line.description, quantity, unitPriceCents: line.unit_price_cents });
    }
    const active = await c.env.DB.prepare(
      `SELECT DISTINCT l.product_id FROM order_return_lines l JOIN order_returns r ON r.id=l.return_id
       WHERE r.order_id=? AND r.status IN ('requested','approved','received')`,
    )
      .bind(order.id)
      .all<{ product_id: string | null }>();
    if (active.results.some((item) => item.product_id && requested.has(item.product_id))) {
      return c.json(errorEnvelope("conflict", "an item is already in an open return", c.get("requestId")), 409);
    }
    const id = newId("ret");
    const reference = returnRef();
    const at = nowIso();
    const refundCents = kind === "return" ? selected.reduce((total, item) => total + item.unitPriceCents * item.quantity, 0) : 0;
    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO order_returns (id, reference, order_id, user_id, order_ref, kind, reason, detail, status, refund_method, refund_cents, requested_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,'requested',?,?,?,?)`,
      ).bind(
        id,
        reference,
        order.id,
        order.user_id,
        order.order_ref,
        kind,
        reason,
        detail || null,
        kind === "return" ? refundMethod : null,
        refundCents,
        at,
        at,
      ),
      ...selected.map((item) =>
        c.env.DB.prepare(
          "INSERT INTO order_return_lines (id, return_id, product_id, description, quantity, unit_price_cents, line_cents) VALUES (?,?,?,?,?,?,?)",
        ).bind(newId("rln"), id, item.productId, item.description, item.quantity, item.unitPriceCents, item.unitPriceCents * item.quantity),
      ),
      c.env.DB.prepare("INSERT INTO order_return_events (id, return_id, at, actor_role, status, note) VALUES (?,?,?,?,?,?)").bind(
        newId("revt"),
        id,
        at,
        "customer",
        "requested",
        null,
      ),
    ]);
    await notify(c.env, {
      userId: order.user_id,
      kind: "order",
      title: `${kind === "exchange" ? "Exchange" : "Return"} requested for ${order.order_ref}`,
      body: `Reference ${reference}. We will check the request and update this order.`,
      href: `/orders/${order.order_ref}`,
    });
    await audit(c.env.DB, {
      actorId: order.user_id,
      actorRole: "customer",
      action: "return.requested",
      entity: "order_return",
      entityId: id,
      detail: { reference, orderRef: order.order_ref, kind, reason, items: selected.length, refundCents },
    });
    return c.json(
      { id, reference, kind, status: "requested", refundMethod: kind === "return" ? refundMethod : null, refundCents, requestedAt: at },
      201,
    );
  })
  .post("/:ref/reviews", requireCustomer, async (c) => {
    const order = await findOrder(c.env.DB, c.req.param("ref"));
    if (!order) return c.json(errorEnvelope("not_found", "order not found", c.get("requestId")), 404);
    if (order.user_id !== c.get("claims")?.sub) return c.json(errorEnvelope("forbidden", "not your order", c.get("requestId")), 403);
    if (!["delivered", "closed"].includes(order.state)) {
      return c.json(errorEnvelope("conflict", "reviews open after delivery", c.get("requestId")), 409);
    }
    const body = (await c.req.json().catch(() => null)) as {
      productId?: unknown;
      rating?: unknown;
      title?: unknown;
      body?: unknown;
    } | null;
    const productId = typeof body?.productId === "string" ? body.productId.trim().slice(0, 60) : "";
    const rating = Number(body?.rating);
    const title = typeof body?.title === "string" ? body.title.trim().slice(0, 120) : "";
    const text = typeof body?.body === "string" ? body.body.trim().slice(0, 2000) : "";
    if (!productId || !Number.isInteger(rating) || rating < 1 || rating > 5 || text.length < 10) {
      return c.json(
        errorEnvelope("invalid_request", "productId, a 1-5 rating and at least 10 characters are required", c.get("requestId")),
        400,
      );
    }
    const line = await c.env.DB.prepare(
      "SELECT ql.product_id FROM quote_lines ql JOIN orders o ON o.quote_id=ql.quote_id WHERE o.id=? AND ql.product_id=? LIMIT 1",
    )
      .bind(order.id, productId)
      .first<{ product_id: string }>();
    if (!line) return c.json(errorEnvelope("forbidden", "this product is not on the order", c.get("requestId")), 403);
    const id = newId("rev");
    const at = nowIso();
    try {
      await c.env.DB.prepare(
        "INSERT INTO product_reviews (id, product_id, user_id, order_id, order_ref, rating, title, body, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,'pending',?,?)",
      )
        .bind(id, productId, order.user_id, order.id, order.order_ref, rating, title || null, text, at, at)
        .run();
    } catch {
      return c.json(errorEnvelope("conflict", "you have already reviewed this product on this order", c.get("requestId")), 409);
    }
    await notify(c.env, {
      userId: order.user_id,
      kind: "order",
      title: `Review received for ${order.order_ref}`,
      body: "A moderator checks reviews before they appear. We will not publish your name.",
      href: `/orders/${order.order_ref}`,
    });
    await audit(c.env.DB, {
      actorId: order.user_id,
      actorRole: "customer",
      action: "review.submitted",
      entity: "product_review",
      entityId: id,
      detail: { orderRef: order.order_ref, productId, rating },
    });
    return c.json({ id, productId, rating, status: "pending", createdAt: at }, 201);
  })
  .post("/:ref/issues", requireCustomer, async (c) => {
    const order = await findOrder(c.env.DB, c.req.param("ref"));
    if (!order) return c.json(errorEnvelope("not_found", "order not found", c.get("requestId")), 404);
    if (order.user_id !== c.get("claims")?.sub) return c.json(errorEnvelope("forbidden", "not your order", c.get("requestId")), 403);
    if (!["in_delivery", "delivered", "closed"].includes(order.state)) {
      return c.json(errorEnvelope("conflict", "delivery issues can be reported after dispatch", c.get("requestId")), 409);
    }
    const body = (await c.req.json().catch(() => null)) as { kind?: unknown; description?: unknown } | null;
    const kinds = ["missing", "damaged", "delayed", "wrong"];
    const kind = typeof body?.kind === "string" && kinds.includes(body.kind) ? body.kind : null;
    const description = typeof body?.description === "string" ? body.description.trim().slice(0, 1000) : "";
    if (!kind || description.length < 10) {
      return c.json(
        errorEnvelope("invalid_request", "choose an issue type and describe it in at least 10 characters", c.get("requestId")),
        400,
      );
    }
    const id = newId("dis");
    const at = nowIso();
    await c.env.DB.prepare(
      "INSERT INTO delivery_issues (id, order_id, user_id, kind, description, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)",
    )
      .bind(id, order.id, order.user_id, kind, description, "open", at, at)
      .run();
    await notify(c.env, {
      userId: order.user_id,
      kind: "order",
      title: `Delivery issue logged for ${order.order_ref}`,
      body: "We have contacted the supplier and the delivery partner. You do not need to call them. We will update this order.",
      href: `/orders/${order.order_ref}`,
    });
    await audit(c.env.DB, {
      actorId: order.user_id,
      actorRole: "customer",
      action: "order.delivery_issue_reported",
      entity: "order",
      entityId: order.id,
      detail: { issueId: id, kind },
    });
    return c.json({ id, kind, status: "open", createdAt: at }, 201);
  })
  .post("/:ref/cash-invoice", async (c) => {
    const order = await findOrder(c.env.DB, c.req.param("ref"));
    if (!order) return c.json(errorEnvelope("not_found", "order not found", c.get("requestId")), 404);
    if (!canSeeOrder(c, order)) return c.json(errorEnvelope("forbidden", "not your order", c.get("requestId")), 403);
    if (order.state !== "credit_declined") {
      return c.json(errorEnvelope("conflict", "a cash invoice is available after a credit decline", c.get("requestId")), 409);
    }
    const invoice = await ensureCashInvoice(c.env.DB, order, c.get("claims")?.sub ?? "unknown");
    const customer = await c.env.DB.prepare("SELECT email, full_name, mobile FROM users WHERE id=?")
      .bind(order.user_id)
      .first<{ email: string; full_name: string | null; mobile: string | null }>();
    await notify(c.env, {
      userId: order.user_id,
      kind: "payment",
      title: "Payment due soon",
      body: `R${(invoice.total_cents / 100).toFixed(2)} for order ${order.order_ref} is due on ${invoice.due_at.slice(0, 10)}.`,
      href: `/orders/${order.order_ref}`,
    }).catch(() => undefined);
    const locale = localeFromLanguage(c.req.header("accept-language"));
    const name = customer?.full_name ?? customer?.email.split("@")[0] ?? "customer";
    if (customer?.email) {
      await queueEmail(c.env, {
        to: customer.email,
        template: "payment_reminder",
        locale,
        data: {
          name,
          orderRef: order.order_ref,
          amountCents: invoice.total_cents,
          dueDate: invoice.due_at.slice(0, 10),
          url: `${c.env.PUBLIC_WEB_URL ?? new URL(c.req.url).origin}/orders/${order.order_ref}`,
        },
      }).catch(() => undefined);
    }
    if (customer?.mobile) {
      await queueWhatsApp(c.env, {
        to: customer.mobile,
        template: "payment_reminder",
        locale,
        parameters: [name, `R${(invoice.total_cents / 100).toFixed(2)}`, order.order_ref, invoice.due_at.slice(0, 10)],
      }).catch(() => undefined);
    }
    return c.json(
      {
        id: invoice.id,
        invoiceNumber: invoice.invoice_number,
        status: invoice.status,
        subtotalCents: invoice.subtotal_cents,
        vatCents: invoice.vat_cents,
        totalCents: invoice.total_cents,
        issuedAt: invoice.issued_at,
        dueAt: invoice.due_at,
      },
      201,
    );
  })
  .get("/:ref/cash-invoice", async (c) => {
    const order = await findOrder(c.env.DB, c.req.param("ref"));
    if (!order) return c.json(errorEnvelope("not_found", "order not found", c.get("requestId")), 404);
    if (!canSeeOrder(c, order)) return c.json(errorEnvelope("forbidden", "not your order", c.get("requestId")), 403);
    const invoice = await invoiceFor(c.env.DB, order.id);
    if (!invoice) return c.json(errorEnvelope("not_found", "cash invoice not issued", c.get("requestId")), 404);
    return c.json({
      id: invoice.id,
      invoiceNumber: invoice.invoice_number,
      status: invoice.status,
      subtotalCents: invoice.subtotal_cents,
      vatCents: invoice.vat_cents,
      totalCents: invoice.total_cents,
      issuedAt: invoice.issued_at,
      dueAt: invoice.due_at,
    });
  })
  .get("/:ref/cash-invoice.pdf", async (c) => {
    const order = await findOrder(c.env.DB, c.req.param("ref"));
    if (!order) return c.json(errorEnvelope("not_found", "order not found", c.get("requestId")), 404);
    if (!canSeeOrder(c, order)) return c.json(errorEnvelope("forbidden", "not your order", c.get("requestId")), 403);
    const invoice = await invoiceFor(c.env.DB, order.id);
    if (!invoice) return c.json(errorEnvelope("not_found", "cash invoice not issued", c.get("requestId")), 404);
    const pdf = buildCashInvoicePdf(await invoiceData(c.env.DB, order, invoice));
    return new Response(pdf.buffer as ArrayBuffer, {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="${invoice.invoice_number}.pdf"`,
        "cache-control": "private, no-store",
      },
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
    if (to === "delivered") {
      await createEarningForDeliveredOrder(c.env.DB, order.id);
      await awardLoyaltyForDeliveredOrder(c.env.DB, order.id);
    }
    const orderEmail = {
      credit_approved: "credit_approved",
      credit_declined: "credit_declined",
      funds_received: "funds_received",
      in_delivery: "order_in_delivery",
      delivered: "order_delivered",
      cancelled: "order_cancelled",
    } as const;
    const template = orderEmail[to as keyof typeof orderEmail];
    if (template) {
      const customer = await c.env.DB.prepare("SELECT email, full_name FROM users WHERE id=?")
        .bind(order.user_id)
        .first<{ email: string; full_name: string | null }>();
      if (customer?.email) {
        await queueEmail(c.env, {
          to: customer.email,
          template,
          locale: localeFromLanguage(c.req.header("accept-language")),
          data: {
            name: customer.full_name ?? customer.email.split("@")[0],
            orderRef: order.order_ref,
            reason: "affordability",
            url: `${c.env.PUBLIC_WEB_URL ?? new URL(c.req.url).origin}/orders/${order.order_ref}`,
          },
        }).catch(() => undefined);
      }
    }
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
    const parsed = parse(unwindStartSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const order = await findOrder(c.env.DB, c.req.param("ref"));
    if (!order) return c.json(errorEnvelope("not_found", "order not found", c.get("requestId")), 404);
    const policy = await readUnwindPolicy(c.env.DB);
    if (parsed.value.handlingFeePercent < policy.handlingMinPercent || parsed.value.handlingFeePercent > policy.handlingMaxPercent) {
      return c.json(
        errorEnvelope(
          "invalid_request",
          `handling fee must be between ${policy.handlingMinPercent}% and ${policy.handlingMaxPercent}%`,
          c.get("requestId"),
        ),
        400,
      );
    }
    if (parsed.value.resaleRecoveryPercent > policy.resaleMaxPercent) {
      return c.json(errorEnvelope("invalid_request", `resale recovery cannot exceed ${policy.resaleMaxPercent}%`, c.get("requestId")), 400);
    }
    const estimate = estimateUnwind({
      materialsPaidToSuppliersCents: parsed.value.materialsPaidToSuppliersCents,
      unspentFundsCents: parsed.value.unspentFundsCents,
      returnableSharePercent: parsed.value.returnableSharePercent,
      handlingFeePercent: parsed.value.handlingFeePercent,
      resaleRecoveryPercent: parsed.value.resaleRecoveryPercent,
      cancellationPenaltyCents: policy.penaltyCents,
    });
    return c.json({
      orderRef: order.order_ref,
      estimate,
      policy,
      note: "Estimate only. Supplier handling, resale recovery and the cancellation penalty are confirmed at unwind time.",
      legal: "DRAFT: legal review",
    });
  });
