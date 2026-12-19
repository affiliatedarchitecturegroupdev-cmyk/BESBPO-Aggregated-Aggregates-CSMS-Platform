import { canMoveOrder, type OrderState } from "@csms/domain";
import { indicativeInstalmentCents, LOAN_TERMS } from "@csms/fee-engine";
import { assertLoanAmount, canTransition, LenderError, type LoanState, TERMINAL_STATES } from "@csms/lender-port";
import { errorEnvelope, offerAcceptSchema, parse } from "@csms/shared";
import type { Context } from "hono";
import { Hono } from "hono";
import { audit, newId, nowIso } from "../db.ts";
import type { AppBindings } from "../env.ts";
import { makeLender } from "../lender.ts";

interface OrderRow {
  id: string;
  order_ref: string;
  user_id: string;
  state: OrderState;
  total_cents: number;
}
interface LoanRow {
  id: string;
  order_id: string;
  lender_ref: string | null;
  loan_ref: string | null;
  state: LoanState;
  amount_cents: number;
  term_months: number | null;
  portal_url?: string | null;
  portal_expires_at?: string | null;
}

const loanOf = (db: D1Database, orderId: string) =>
  db
    .prepare(
      "SELECT id, order_id, lender_ref, loan_ref, state, amount_cents, term_months, portal_url, portal_expires_at FROM loans WHERE order_id=?",
    )
    .bind(orderId)
    .first<LoanRow>();

async function ensureLoan(db: D1Database, order: OrderRow): Promise<LoanRow> {
  const existing = await loanOf(db, order.id);
  if (existing) return existing;
  const id = newId("loan");
  const at = nowIso();
  await db
    .prepare("INSERT INTO loans (id, order_id, lender, state, amount_cents, created_at, updated_at) VALUES (?,?,?,?,?,?,?)")
    .bind(id, order.id, "mock", "draft", order.total_cents, at, at)
    .run();
  return { id, order_id: order.id, lender_ref: null, loan_ref: null, state: "draft", amount_cents: order.total_cents, term_months: null };
}

async function recordCall(db: D1Database, orderRefValue: string, method: string, idempotencyKey: string): Promise<void> {
  await db
    .prepare("INSERT OR IGNORE INTO lender_calls (id, order_ref, method, idempotency_key, status, created_at) VALUES (?,?,?,?,?,?)")
    .bind(newId("call"), orderRefValue, method, idempotencyKey, "sent", nowIso())
    .run();
}

async function moveOrder(db: D1Database, order: OrderRow, to: OrderState, actorId: string, actorRole: string): Promise<boolean> {
  if (order.state === to) return true;
  if (!canMoveOrder(order.state, to)) return false;
  const at = nowIso();
  await db.prepare("UPDATE orders SET state=?, updated_at=? WHERE id=?").bind(to, at, order.id).run();
  await audit(db, {
    actorId,
    actorRole,
    action: "order.transition",
    entity: "order",
    entityId: order.id,
    detail: { from: order.state, to },
  });
  order.state = to;
  return true;
}

type Ctx = Context<AppBindings>;

/** Load the order, prove ownership, and return the loan row. Customers may only touch their own order. */
async function load(c: Ctx): Promise<{ order: OrderRow; loan: LoanRow; actorId: string; actorRole: string } | Response> {
  const claims = c.get("claims");
  if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to continue", c.get("requestId")), 401);
  const order = await c.env.DB.prepare("SELECT id, order_ref, user_id, state, total_cents FROM orders WHERE id=? OR order_ref=?")
    .bind(c.req.param("orderId"), c.req.param("orderId"))
    .first<OrderRow>();
  if (!order) return c.json(errorEnvelope("not_found", "order not found", c.get("requestId")), 404);
  if (claims.role === "customer" && claims.sub !== order.user_id) {
    return c.json(errorEnvelope("forbidden", "not your order", c.get("requestId")), 403);
  }
  return { order, loan: await ensureLoan(c.env.DB, order), actorId: claims.sub, actorRole: claims.role };
}

export const loans = new Hono<AppBindings>()
  .post("/:orderId/start", async (c) => {
    const ctx = await load(c);
    if (ctx instanceof Response) return ctx;
    const { order, loan, actorId, actorRole } = ctx;
    if (loan.state !== "draft") {
      return c.json({ lenderRef: loan.lender_ref, state: loan.state });
    }
    assertLoanAmount(order.total_cents, order.total_cents);
    const lender = makeLender(c.env);
    const key = `${order.order_ref}:createIntent`;
    const { lenderRef } = await lender.createIntent({ orderRef: order.order_ref, idempotencyKey: key, customerConsent: true });
    await recordCall(c.env.DB, order.order_ref, "createIntent", key);
    const at = nowIso();
    await c.env.DB.prepare("UPDATE loans SET state=?, lender_ref=?, next_poll_at=?, updated_at=? WHERE id=?")
      .bind("intent_created", lenderRef, new Date(Date.now() + 10_000).toISOString(), at, loan.id)
      .run();
    await moveOrder(c.env.DB, order, "credit_pending", actorId, actorRole);
    await audit(c.env.DB, {
      actorId,
      actorRole,
      action: "loan.intent_created",
      entity: "loan",
      entityId: loan.id,
      detail: { orderRef: order.order_ref },
    });
    return c.json({ lenderRef, state: "intent_created" });
  })
  .post("/:orderId/portal-link", async (c) => {
    const ctx = await load(c);
    if (ctx instanceof Response) return ctx;
    const { order, loan, actorId, actorRole } = ctx;
    if (loan.portal_url) {
      return c.json({
        portalUrl: loan.portal_url,
        lenderRef: loan.lender_ref,
        state: loan.state,
        expiresAt: loan.portal_expires_at ?? undefined,
      });
    }
    if (loan.state !== "draft" && loan.state !== "intent_created") {
      return c.json(errorEnvelope("conflict", `a portal link is not available from ${loan.state}`, c.get("requestId")), 409);
    }
    assertLoanAmount(order.total_cents, order.total_cents);
    const lender = makeLender(c.env);
    if (!lender.createPortalLink) {
      return c.json(errorEnvelope("conflict", "this lender does not support portal links", c.get("requestId")), 409);
    }
    const key = `${order.order_ref}:portalLink`;
    const returnUrl = `${c.env.PUBLIC_WEB_URL ?? new URL(c.req.url).origin}/checkout/decision/pending?order=${encodeURIComponent(order.order_ref)}`;
    const link = await lender.createPortalLink({
      orderRef: order.order_ref,
      idempotencyKey: key,
      amountCents: order.total_cents,
      customerConsent: true,
      returnUrl,
    });
    await recordCall(c.env.DB, order.order_ref, "createPortalLink", key);
    const at = nowIso();
    await c.env.DB.prepare(
      "UPDATE loans SET state=?, lender_ref=?, portal_url=?, portal_expires_at=?, next_poll_at=?, updated_at=? WHERE id=?",
    )
      .bind(
        "intent_created",
        link.lenderRef,
        link.portalUrl,
        link.expiresAt ?? null,
        new Date(Date.now() + 10_000).toISOString(),
        at,
        loan.id,
      )
      .run();
    await moveOrder(c.env.DB, order, "credit_pending", actorId, actorRole);
    await audit(c.env.DB, {
      actorId,
      actorRole,
      action: "loan.portal_link_created",
      entity: "loan",
      entityId: loan.id,
      detail: { orderRef: order.order_ref },
    });
    return c.json({ portalUrl: link.portalUrl, lenderRef: link.lenderRef, expiresAt: link.expiresAt, state: "intent_created" });
  })
  .get("/:orderId/bank-status", async (c) => {
    const ctx = await load(c);
    if (ctx instanceof Response) return ctx;
    const { order, loan } = ctx;
    if (!loan.lender_ref) return c.json(errorEnvelope("conflict", "start the loan first", c.get("requestId")), 409);
    const lender = makeLender(c.env);
    const key = `${order.order_ref}:bankStatus`;
    const status = await lender.getBankStatus({ orderRef: order.order_ref, idempotencyKey: key, lenderRef: loan.lender_ref });
    await recordCall(c.env.DB, order.order_ref, "getBankStatus", key);
    if (status.isBlocked) {
      if (canTransition(loan.state, "declined")) {
        await c.env.DB.prepare("UPDATE loans SET state=?, updated_at=? WHERE id=?").bind("declined", nowIso(), loan.id).run();
        loan.state = "declined";
      }
      await moveOrder(c.env.DB, order, "credit_declined", ctx.actorId, ctx.actorRole);
    } else if (status.hasRecord && status.mobileMatch && canTransition(loan.state, "bank_checked")) {
      await c.env.DB.prepare("UPDATE loans SET state=?, updated_at=? WHERE id=?").bind("bank_checked", nowIso(), loan.id).run();
      loan.state = "bank_checked";
    }
    return c.json({ ...status, loanState: loan.state });
  })
  .get("/:orderId/offers", async (c) => {
    const ctx = await load(c);
    if (ctx instanceof Response) return ctx;
    const { order, loan } = ctx;
    if (!loan.lender_ref) return c.json(errorEnvelope("conflict", "start the loan first", c.get("requestId")), 409);
    if (TERMINAL_STATES.includes(loan.state)) {
      const code = loan.state === "declined" ? "credit_declined" : "conflict";
      return c.json(errorEnvelope(code, "this loan is closed", c.get("requestId")), 409);
    }
    if (loan.state === "draft" || loan.state === "intent_created") {
      return c.json(errorEnvelope("conflict", "the bank check is not complete", c.get("requestId")), 409);
    }
    const lender = makeLender(c.env);
    const key = `${order.order_ref}:offers`;
    let offers: Awaited<ReturnType<typeof lender.getOffers>>;
    try {
      offers = await lender.getOffers({
        orderRef: order.order_ref,
        idempotencyKey: key,
        lenderRef: loan.lender_ref,
        amountCents: order.total_cents,
      });
    } catch (error) {
      if (error instanceof LenderError && error.type === "declined") {
        if (canTransition(loan.state, "declined")) {
          await c.env.DB.prepare("UPDATE loans SET state=?, updated_at=? WHERE id=?").bind("declined", nowIso(), loan.id).run();
          loan.state = "declined";
        }
        await moveOrder(c.env.DB, order, "credit_declined", ctx.actorId, ctx.actorRole);
      }
      throw error;
    }
    await recordCall(c.env.DB, order.order_ref, "getOffers", key);
    if (offers.length === 0) return c.json(errorEnvelope("conflict", "no offers available", c.get("requestId")), 409);

    const first = offers[0] as (typeof offers)[number];
    let annualRatePercent = 0;
    try {
      const detail = await lender.getOfferDetail({
        orderRef: order.order_ref,
        idempotencyKey: `${order.order_ref}:offerDetail:${first.offerId}:12`,
        offerId: first.offerId,
        amountCents: order.total_cents,
        termMonths: 12,
      });
      annualRatePercent = detail.annualRatePercent;
    } catch (error) {
      if (!(error instanceof LenderError)) throw error;
    }
    if (loan.state === "bank_checked" && canTransition(loan.state, "offers_ready")) {
      await c.env.DB.prepare("UPDATE loans SET state=?, updated_at=? WHERE id=?").bind("offers_ready", nowIso(), loan.id).run();
      loan.state = "offers_ready";
    }
    return c.json({
      offers,
      terms: LOAN_TERMS.map((months) => ({
        months,
        instalmentCents: indicativeInstalmentCents(order.total_cents, annualRatePercent, months),
      })),
      amountCents: order.total_cents,
      indicativeRatePercent: annualRatePercent,
      note: "Indicative instalments for display only. The lender offer is the truth.",
    });
  })
  .get("/:orderId/offer-detail", async (c) => {
    const ctx = await load(c);
    if (ctx instanceof Response) return ctx;
    const { order, loan } = ctx;
    if (!loan.lender_ref) return c.json(errorEnvelope("conflict", "start the loan first", c.get("requestId")), 409);
    const term = Number(c.req.query("term") ?? 48);
    if (!Number.isInteger(term) || term < 6 || term > 72) {
      return c.json(errorEnvelope("invalid_request", "term must be 6 to 72 months", c.get("requestId")), 400);
    }
    const lender = makeLender(c.env);
    const detail = await lender.getOfferDetail({
      orderRef: order.order_ref,
      idempotencyKey: `${order.order_ref}:offerDetail:${c.req.query("offerId") ?? "default"}:${term}`,
      offerId: c.req.query("offerId") ?? "MOCK-UNSECURED",
      amountCents: order.total_cents,
      termMonths: term,
    });
    return c.json(detail);
  })
  .post("/:orderId/accept", async (c) => {
    const parsed = parse(offerAcceptSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const ctx = await load(c);
    if (ctx instanceof Response) return ctx;
    const { order, loan, actorId, actorRole } = ctx;
    if (!loan.lender_ref) return c.json(errorEnvelope("conflict", "start the loan first", c.get("requestId")), 409);
    if (TERMINAL_STATES.includes(loan.state)) {
      const code = loan.state === "declined" ? "credit_declined" : "conflict";
      return c.json(errorEnvelope(code, "this loan is closed", c.get("requestId")), 409);
    }

    // Never retry accept blindly: if we may already have accepted, ask the lender first (rule 4).
    if (loan.state === "accepted" || loan.state === "loan_created" || loan.state === "funds_received") {
      const lender = makeLender(c.env);
      const status = await lender.getLoanStatus({
        orderRef: order.order_ref,
        idempotencyKey: `${order.order_ref}:status:preaccept`,
        lenderRef: loan.lender_ref,
      });
      return c.json({ loanRef: loan.loan_ref, state: status.state, idempotent: true });
    }

    const lender = makeLender(c.env);
    const key = `${order.order_ref}:accept:${parsed.value.offerId}:${parsed.value.termMonths}`;
    let loanRef: string;
    try {
      const result = await lender.acceptOffer({
        orderRef: order.order_ref,
        idempotencyKey: key,
        lenderRef: loan.lender_ref,
        offerId: parsed.value.offerId,
        termMonths: parsed.value.termMonths,
        insuranceAccepted: parsed.value.insuranceAccepted,
      });
      loanRef = result.loanRef;
    } catch (error) {
      if (!(error instanceof LenderError) || !error.retryable) throw error;
      const status = await lender.getLoanStatus({
        orderRef: order.order_ref,
        idempotencyKey: `${order.order_ref}:status:after-timeout`,
        lenderRef: loan.lender_ref,
      });
      if (status.state !== "loan_created") throw error;
      loanRef = loan.loan_ref ?? `LOAN-${loan.lender_ref}`;
    }
    await recordCall(c.env.DB, order.order_ref, "acceptOffer", key);
    const at = nowIso();
    await c.env.DB.prepare(
      "UPDATE loans SET state=?, loan_ref=?, term_months=?, insurance_accepted=?, next_poll_at=?, updated_at=? WHERE id=?",
    )
      .bind("loan_created", loanRef, parsed.value.termMonths, parsed.value.insuranceAccepted ? 1 : 0, null, at, loan.id)
      .run();
    await moveOrder(c.env.DB, order, "credit_approved", actorId, actorRole);
    await audit(c.env.DB, {
      actorId,
      actorRole,
      action: "loan.accepted",
      entity: "loan",
      entityId: loan.id,
      detail: { orderRef: order.order_ref, termMonths: parsed.value.termMonths },
    });
    return c.json({ loanRef, state: "loan_created" });
  })
  .get("/:orderId/status", async (c) => {
    const ctx = await load(c);
    if (ctx instanceof Response) return ctx;
    const { order, loan } = ctx;
    if (!loan.lender_ref) return c.json({ state: loan.state, loanRef: loan.loan_ref });
    const lender = makeLender(c.env);
    const status = await lender.getLoanStatus({
      orderRef: order.order_ref,
      idempotencyKey: `${order.order_ref}:status`,
      lenderRef: loan.lender_ref,
    });
    if (status.state !== loan.state && canTransition(loan.state, status.state)) {
      await c.env.DB.prepare("UPDATE loans SET state=?, updated_at=?, last_polled_at=? WHERE id=?")
        .bind(status.state, nowIso(), nowIso(), loan.id)
        .run();
      loan.state = status.state;
    }
    return c.json({ state: status.state, loanRef: loan.loan_ref, termMonths: loan.term_months, amountCents: loan.amount_cents });
  });
