import {
  addBusinessHours,
  canApprovePayment,
  canMoveOrder,
  estimateUnwind,
  getTemplate,
  type OrderState,
  planTemplate,
  type Role,
  templateDefinitions,
} from "@csms/domain";
import { formatRand } from "@csms/fee-engine";
import { canTransition, type LoanState } from "@csms/lender-port";
import {
  errorEnvelope,
  fundsReceivedSchema,
  parse,
  settingsWriteSchema,
  supplierPaymentApproveSchema,
  supplierPaymentPrepareSchema,
  unwindCompleteSchema,
  unwindStartSchema,
} from "@csms/shared";
import { Hono } from "hono";
import { audit, newId, nowIso, readSetting, upsertUser, writeSetting } from "../db.ts";
import { queueEmail } from "../email.ts";
import type { AppBindings } from "../env.ts";
import { buildCashInvoicePdf } from "../invoice.ts";
import { actor, requireAction, requireManagement, requireStaff } from "../middleware/auth.ts";
import { notify, queueWhatsApp } from "../notifications.ts";
import { parseBuilderInput, planWithStore, readStored, type StoredTemplate } from "../templates.ts";
import { readUnwindPolicy } from "../unwind.ts";
import { invoiceData, invoiceFor, type OrderRow } from "./orders.ts";

export const admin = new Hono<AppBindings>()
  .use("*", requireStaff)
  .get("/applications", requireAction("view"), async (c) => {
    const rows = await c.env.DB.prepare(
      `SELECT o.id, o.order_ref, o.state, o.total_cents, o.created_at, u.email, u.full_name, l.state AS loan_state
       FROM orders o JOIN users u ON u.id=o.user_id LEFT JOIN loans l ON l.order_id=o.id
       WHERE o.state IN ('credit_pending','credit_approved') ORDER BY o.created_at ASC LIMIT 100`,
    ).all<Record<string, unknown>>();
    return c.json({ items: rows.results });
  })
  .get("/orders", requireAction("view"), async (c) => {
    const state = c.req.query("state");
    const q = c.req.query("q");
    const where = ["1=1"];
    const args: string[] = [];
    if (state) {
      where.push("o.state=?");
      args.push(state);
    }
    if (q) {
      where.push("(o.order_ref LIKE ? OR u.email LIKE ?)");
      args.push(`%${q}%`, `%${q}%`);
    }
    const rows = await c.env.DB.prepare(
      `SELECT o.id, o.order_ref, o.state, o.total_cents, o.created_at, o.updated_at, u.email, u.full_name, l.state AS loan_state
       FROM orders o JOIN users u ON u.id=o.user_id LEFT JOIN loans l ON l.order_id=o.id
       WHERE ${where.join(" AND ")} ORDER BY o.created_at DESC LIMIT 100`,
    )
      .bind(...args)
      .all<Record<string, unknown>>();
    return c.json({ items: rows.results });
  })
  .get("/orders/:id", requireAction("view"), async (c) => {
    const id = c.req.param("id");
    const order = await c.env.DB.prepare(
      "SELECT o.*, u.email, u.full_name, u.mobile FROM orders o JOIN users u ON u.id=o.user_id WHERE o.id=? OR o.order_ref=?",
    )
      .bind(id, id)
      .first<Record<string, unknown>>();
    if (!order) return c.json(errorEnvelope("not_found", "order not found", c.get("requestId")), 404);
    const orderId = String(order.id);
    const [lines, loan, auditRows, payments, supplierOrders, issues, unwind] = await Promise.all([
      c.env.DB.prepare("SELECT * FROM quote_lines WHERE quote_id=? ORDER BY id")
        .bind(String(order.quote_id))
        .all<Record<string, unknown>>(),
      c.env.DB.prepare("SELECT * FROM loans WHERE order_id=?").bind(orderId).first<Record<string, unknown>>(),
      c.env.DB.prepare("SELECT at, actor_role, action, detail_json FROM audit_log WHERE entity='order' AND entity_id=? ORDER BY at ASC")
        .bind(orderId)
        .all<Record<string, unknown>>(),
      c.env.DB.prepare(
        `SELECT sp.id, sp.amount_cents, sp.prepared_by, sp.approved_by, sp.paid_at, sp.due_by, so.id AS supplier_order_id, s.legal_name
         FROM supplier_payments sp JOIN supplier_orders so ON so.id=sp.supplier_order_id JOIN suppliers s ON s.id=so.supplier_id
         WHERE so.order_id=? ORDER BY sp.due_by`,
      )
        .bind(orderId)
        .all<Record<string, unknown>>(),
      c.env.DB.prepare(
        `SELECT so.id, so.supplier_id, so.state, so.amount_cents, so.channel, so.sent_at, so.confirm_due_at,
                so.confirmed_at, so.decline_reason, s.legal_name
         FROM supplier_orders so JOIN suppliers s ON s.id=so.supplier_id
         WHERE so.order_id=? ORDER BY so.confirm_due_at ASC`,
      )
        .bind(orderId)
        .all<Record<string, unknown>>(),
      c.env.DB.prepare("SELECT * FROM delivery_issues WHERE order_id=? ORDER BY created_at DESC")
        .bind(orderId)
        .all<Record<string, unknown>>(),
      c.env.DB.prepare("SELECT * FROM order_unwinds WHERE order_id=?").bind(orderId).first<Record<string, unknown>>(),
    ]);
    return c.json({
      order,
      lines: lines.results,
      loan,
      timeline: auditRows.results,
      payments: payments.results,
      supplierOrders: supplierOrders.results,
      issues: issues.results,
      unwind,
      unwindPolicy: await readUnwindPolicy(c.env.DB),
    });
  })
  .post("/orders/:id/issues/:issueId", requireAction("status"), async (c) => {
    const body = (await c.req.json().catch(() => null)) as { status?: unknown; remedy?: unknown } | null;
    const status = body?.status === "acknowledged" || body?.status === "resolved" ? body.status : null;
    const remedy = typeof body?.remedy === "string" ? body.remedy.trim().slice(0, 500) : "";
    if (!status || (status === "resolved" && remedy.length < 5)) {
      return c.json(errorEnvelope("invalid_request", "choose acknowledged or resolved; resolved needs a remedy", c.get("requestId")), 400);
    }
    const issue = await c.env.DB.prepare(
      `SELECT di.id, di.order_id, di.user_id, di.status, o.order_ref
       FROM delivery_issues di JOIN orders o ON o.id=di.order_id
       WHERE di.id=? AND (o.id=? OR o.order_ref=?)`,
    )
      .bind(c.req.param("issueId"), c.req.param("id"), c.req.param("id"))
      .first<{ id: string; order_id: string; user_id: string; status: string; order_ref: string }>();
    if (!issue) return c.json(errorEnvelope("not_found", "delivery issue not found", c.get("requestId")), 404);
    const at = nowIso();
    const who = actor(c);
    await c.env.DB.prepare(
      "UPDATE delivery_issues SET status=?, remedy=COALESCE(NULLIF(?, ''), remedy), updated_at=?, resolved_at=?, resolved_by=? WHERE id=?",
    )
      .bind(status, remedy, at, status === "resolved" ? at : null, status === "resolved" ? who.id : null, issue.id)
      .run();
    await notify(c.env, {
      userId: issue.user_id,
      kind: "order",
      title:
        status === "resolved" ? `Delivery issue resolved for ${issue.order_ref}` : `Delivery issue acknowledged for ${issue.order_ref}`,
      body: remedy || "We are working on this with the supplier and delivery partner. You do not need to call them.",
      href: `/orders/${issue.order_ref}`,
    });
    await audit(c.env.DB, {
      actorId: who.id,
      actorRole: who.role,
      action: `order.delivery_issue_${status}`,
      entity: "order",
      entityId: issue.order_id,
      detail: { issueId: issue.id, remedy: remedy || undefined },
    });
    return c.json({ id: issue.id, status, remedy: remedy || null, updatedAt: at });
  })
  .post("/orders/:id/unwind", requireAction("status"), async (c) => {
    const parsed = parse(unwindStartSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const order = await c.env.DB.prepare("SELECT id, order_ref, state, total_cents, user_id FROM orders WHERE id=? OR order_ref=?")
      .bind(c.req.param("id"), c.req.param("id"))
      .first<{ id: string; order_ref: string; state: OrderState; total_cents: number; user_id: string }>();
    if (!order) return c.json(errorEnvelope("not_found", "order not found", c.get("requestId")), 404);
    if (!canMoveOrder(order.state, "unwinding")) {
      return c.json(errorEnvelope("conflict", `order cannot unwind from ${order.state}`, c.get("requestId")), 409);
    }
    const existing = await c.env.DB.prepare("SELECT id FROM order_unwinds WHERE order_id=?").bind(order.id).first<{ id: string }>();
    if (existing) return c.json(errorEnvelope("conflict", "an unwind is already recorded for this order", c.get("requestId")), 409);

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
    const id = newId("uw");
    const at = nowIso();
    const who = actor(c);
    const statements = [
      c.env.DB.prepare(
        `INSERT INTO order_unwinds (
          id, order_id, status, materials_paid_to_suppliers_cents, unspent_funds_cents,
          returnable_share_percent, handling_fee_percent, resale_recovery_percent, cancellation_penalty_cents,
          refunded_cents, resale_cents, recovered_cents, lost_cents, send_to_lender_cents,
          customer_owes_company_cents, supplier_notes, created_by, created_at, updated_at
        ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      ).bind(
        id,
        order.id,
        "in_progress",
        parsed.value.materialsPaidToSuppliersCents,
        parsed.value.unspentFundsCents,
        parsed.value.returnableSharePercent,
        parsed.value.handlingFeePercent,
        parsed.value.resaleRecoveryPercent,
        policy.penaltyCents,
        estimate.refundedCents,
        estimate.resaleCents,
        estimate.recoveredCents,
        estimate.lostCents,
        estimate.sendToLenderCents,
        estimate.customerOwesCompanyCents,
        parsed.value.supplierNotes ?? null,
        who.id ?? "unknown",
        at,
        at,
      ),
      c.env.DB.prepare("UPDATE orders SET state=?, updated_at=? WHERE id=?").bind("unwinding", at, order.id),
    ];
    const loan = await c.env.DB.prepare("SELECT id, state FROM loans WHERE order_id=?").bind(order.id).first<{
      id: string;
      state: LoanState;
    }>();
    if (loan && canTransition(loan.state, "unwinding")) {
      statements.push(c.env.DB.prepare("UPDATE loans SET state=?, updated_at=? WHERE id=?").bind("unwinding", at, loan.id));
    }
    await c.env.DB.batch(statements);
    await notify(c.env, {
      userId: order.user_id,
      kind: "order",
      title: `Cancellation started for ${order.order_ref}`,
      body: `We are handling the suppliers and Nedbank. You do not need to call them. We will confirm what is returned to Nedbank and anything owing to AA.`,
      href: `/orders/${order.order_ref}`,
    });
    await audit(c.env.DB, {
      actorId: who.id,
      actorRole: who.role,
      action: "order.unwind_started",
      entity: "order",
      entityId: order.id,
      detail: { unwindId: id, sendToLenderCents: estimate.sendToLenderCents, customerOwesCompanyCents: estimate.customerOwesCompanyCents },
    });
    return c.json({ id, status: "in_progress", estimate, policy }, 201);
  })
  .post("/orders/:id/unwind/complete", requireAction("status"), async (c) => {
    const parsed = parse(unwindCompleteSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const row = await c.env.DB.prepare(
      `SELECT uw.*, o.order_ref, o.user_id FROM order_unwinds uw JOIN orders o ON o.id=uw.order_id
       WHERE o.id=? OR o.order_ref=?`,
    )
      .bind(c.req.param("id"), c.req.param("id"))
      .first<{
        id: string;
        order_id: string;
        order_ref: string;
        user_id: string;
        status: string;
        recovered_cents: number;
        unspent_funds_cents: number;
        cancellation_penalty_cents: number;
      }>();
    if (!row) return c.json(errorEnvelope("not_found", "unwind not found", c.get("requestId")), 404);
    if (row.status === "completed") {
      return c.json(errorEnvelope("conflict", "this unwind is already complete", c.get("requestId")), 409);
    }
    const actualRecovery = parsed.value.actualSupplierRecoveryCents ?? Number(row.recovered_cents);
    const pool = Number(row.unspent_funds_cents) + actualRecovery - Number(row.cancellation_penalty_cents);
    const actualSendToLender = Math.max(0, pool);
    const actualCustomerOwes = Math.max(0, -pool);
    const at = nowIso();
    const who = actor(c);
    const statements = [
      c.env.DB.prepare(
        `UPDATE order_unwinds SET status='completed', actual_supplier_recovery_cents=?, actual_send_to_lender_cents=?,
         actual_customer_owes_company_cents=?, lender_refund_ref=?,
         supplier_notes=CASE WHEN ? IS NULL THEN supplier_notes WHEN supplier_notes IS NULL THEN ? ELSE supplier_notes || char(10) || ? END,
         completed_by=?, completed_at=?, updated_at=? WHERE id=?`,
      ).bind(
        actualRecovery,
        actualSendToLender,
        actualCustomerOwes,
        parsed.value.lenderRefundRef,
        parsed.value.notes ?? null,
        parsed.value.notes ?? null,
        parsed.value.notes ?? null,
        who.id ?? "unknown",
        at,
        at,
        row.id,
      ),
      c.env.DB.prepare("UPDATE orders SET state='closed', updated_at=? WHERE id=?").bind(at, row.order_id),
    ];
    const loan = await c.env.DB.prepare("SELECT id, state FROM loans WHERE order_id=?").bind(row.order_id).first<{
      id: string;
      state: LoanState;
    }>();
    if (loan && canTransition(loan.state, "closed")) {
      statements.push(c.env.DB.prepare("UPDATE loans SET state='closed', updated_at=? WHERE id=?").bind(at, loan.id));
    }
    await c.env.DB.batch(statements);
    await notify(c.env, {
      userId: row.user_id,
      kind: "order",
      title: `Cancellation complete for ${row.order_ref}`,
      body: `${formatRand(actualSendToLender)} was sent to Nedbank. ${actualCustomerOwes > 0 ? `${formatRand(actualCustomerOwes)} remains owing to AA.` : "Nothing is owing to AA."}`,
      href: `/orders/${row.order_ref}`,
    });
    await audit(c.env.DB, {
      actorId: who.id,
      actorRole: who.role,
      action: "order.unwind_completed",
      entity: "order",
      entityId: row.order_id,
      detail: {
        unwindId: row.id,
        actualSupplierRecoveryCents: actualRecovery,
        actualSendToLenderCents: actualSendToLender,
        actualCustomerOwesCompanyCents: actualCustomerOwes,
        lenderRefundRef: parsed.value.lenderRefundRef,
      },
    });
    return c.json({
      id: row.id,
      status: "completed",
      actualSupplierRecoveryCents: actualRecovery,
      actualSendToLenderCents: actualSendToLender,
      actualCustomerOwesCompanyCents: actualCustomerOwes,
    });
  })
  .post("/orders/:id/funds-received", requireAction("status"), async (c) => {
    const parsed = parse(fundsReceivedSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const claims = c.get("claims");
    const who = actor(c);
    const role = claims?.role as Role;
    // Decision D12: only sales managers and management record funds received.
    if (!claims || (role !== "manager" && role !== "mgmt")) {
      return c.json(errorEnvelope("forbidden", "only a sales manager or management may record funds received", c.get("requestId")), 403);
    }
    const order = await c.env.DB.prepare("SELECT id, order_ref, state, total_cents FROM orders WHERE id=? OR order_ref=?")
      .bind(c.req.param("id"), c.req.param("id"))
      .first<{ id: string; order_ref: string; state: OrderState; total_cents: number }>();
    if (!order) return c.json(errorEnvelope("not_found", "order not found", c.get("requestId")), 404);
    if (order.state !== "credit_approved") {
      return c.json(
        errorEnvelope("conflict", `funds can only be recorded after credit approval (order is ${order.state})`, c.get("requestId")),
        409,
      );
    }
    if (parsed.value.amountCents !== order.total_cents) {
      return c.json(errorEnvelope("conflict", "amount must match the order total to the cent", c.get("requestId")), 409);
    }
    const at = nowIso();
    await upsertUser(c.env.DB, { id: who.id ?? "unknown", ...(claims.email ? { email: claims.email } : {}), role });
    const statements = [
      c.env.DB.prepare(
        "INSERT INTO funds_receipts (id, order_id, amount_cents, recorded_by, bank_reference, received_at) VALUES (?,?,?,?,?,?)",
      ).bind(newId("fund"), order.id, parsed.value.amountCents, who.id, parsed.value.bankReference, at),
      c.env.DB.prepare("UPDATE orders SET state=?, updated_at=? WHERE id=?").bind("funds_received", at, order.id),
    ];
    const fundedLoan = await c.env.DB.prepare("SELECT id, state FROM loans WHERE order_id=?").bind(order.id).first<{
      id: string;
      state: LoanState;
    }>();
    if (fundedLoan && canTransition(fundedLoan.state, "funds_received")) {
      statements.push(c.env.DB.prepare("UPDATE loans SET state='funds_received', updated_at=? WHERE id=?").bind(at, fundedLoan.id));
    }
    await c.env.DB.batch(statements);
    await audit(c.env.DB, {
      actorId: who.id,
      actorRole: who.role,
      action: "order.funds_received",
      entity: "order",
      entityId: order.id,
      detail: { orderRef: order.order_ref, amountCents: parsed.value.amountCents, bankReference: parsed.value.bankReference },
    });
    return c.json({ ok: true, state: "funds_received", receivedAt: at });
  })
  .post("/orders/:id/supplier-orders", requireAction("status"), async (c) => {
    const body = (await c.req.json().catch(() => null)) as { supplierId?: string; amountCents?: number } | null;
    if (!body?.supplierId || !Number.isInteger(body.amountCents) || (body.amountCents ?? 0) <= 0) {
      return c.json(errorEnvelope("invalid_request", "supplierId and a positive amountCents are required", c.get("requestId")), 400);
    }
    const amountCents = body.amountCents as number;
    const order = await c.env.DB.prepare("SELECT id, order_ref, state FROM orders WHERE id=? OR order_ref=?")
      .bind(c.req.param("id"), c.req.param("id"))
      .first<{ id: string; order_ref: string; state: OrderState }>();
    if (!order) return c.json(errorEnvelope("not_found", "order not found", c.get("requestId")), 404);
    if (order.state !== "funds_received" && order.state !== "suppliers_ordered") {
      return c.json(
        errorEnvelope("conflict", `supplier orders need funds received first (order is ${order.state})`, c.get("requestId")),
        409,
      );
    }
    const supplier = await c.env.DB.prepare("SELECT id, status, legal_name, order_channel, order_contact FROM suppliers WHERE id=?")
      .bind(body.supplierId)
      .first<{ id: string; status: string; legal_name: string; order_channel: string | null; order_contact: string | null }>();
    if (!supplier) return c.json(errorEnvelope("not_found", "supplier not found", c.get("requestId")), 404);
    if (supplier.status !== "active") return c.json(errorEnvelope("conflict", "supplier is not active", c.get("requestId")), 409);
    const id = newId("so");
    const who = actor(c);
    const at = nowIso();
    const channel = supplier.order_channel === "email" || supplier.order_channel === "whatsapp" ? supplier.order_channel : "portal";
    const dueAt = new Date(addBusinessHours(Date.now(), 4)).toISOString();
    const dueLabel = new Intl.DateTimeFormat("en-ZA", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Africa/Johannesburg",
    }).format(new Date(dueAt));
    let sentAt: string | null = null;
    if (channel === "email" && supplier.order_contact) {
      await queueEmail(c.env, {
        to: supplier.order_contact,
        template: "supplier_order_request",
        data: { name: supplier.legal_name, supplier: supplier.legal_name, orderRef: order.order_ref, amountCents, dueAt: dueLabel },
      });
      sentAt = at;
    } else if (channel === "whatsapp" && supplier.order_contact) {
      await queueWhatsApp(c.env, {
        to: supplier.order_contact,
        template: "supplier_order_request",
        locale: "en",
        parameters: [supplier.legal_name, order.order_ref, formatRand(amountCents), dueLabel],
      });
      sentAt = at;
    }
    await c.env.DB.prepare(
      "INSERT INTO supplier_orders (id, order_id, supplier_id, state, amount_cents, channel, contact, sent_at, confirm_due_at) VALUES (?,?,?,?,?,?,?,?,?)",
    )
      .bind(id, order.id, supplier.id, "placed", amountCents, channel, supplier.order_contact, sentAt, dueAt)
      .run();
    if (order.state === "funds_received" && canMoveOrder(order.state, "suppliers_ordered")) {
      await c.env.DB.prepare("UPDATE orders SET state=?, updated_at=? WHERE id=?").bind("suppliers_ordered", nowIso(), order.id).run();
      await audit(c.env.DB, {
        actorId: who.id,
        actorRole: who.role,
        action: "order.transition",
        entity: "order",
        entityId: order.id,
        detail: { from: order.state, to: "suppliers_ordered" },
      });
    }
    await audit(c.env.DB, {
      actorId: who.id,
      actorRole: who.role,
      action: "supplier_order.placed",
      entity: "supplier_order",
      entityId: id,
      detail: { orderRef: order.order_ref, supplierId: supplier.id, amountCents, channel, confirmDueAt: dueAt },
    });
    return c.json({ id, state: "placed", amountCents, channel, sentAt, confirmDueAt: dueAt }, 201);
  })
  .post("/supplier-orders/:id/confirm", requireAction("status"), async (c) => {
    const row = await c.env.DB.prepare(
      `SELECT so.id, so.state, so.order_id, o.order_ref, o.user_id, s.legal_name
       FROM supplier_orders so JOIN orders o ON o.id=so.order_id JOIN suppliers s ON s.id=so.supplier_id
       WHERE so.id=?`,
    )
      .bind(c.req.param("id"))
      .first<{ id: string; state: string; order_id: string; order_ref: string; user_id: string; legal_name: string }>();
    if (!row) return c.json(errorEnvelope("not_found", "supplier order not found", c.get("requestId")), 404);
    if (row.state !== "placed")
      return c.json(errorEnvelope("conflict", "only a placed supplier order can be confirmed", c.get("requestId")), 409);
    const at = nowIso();
    const who = actor(c);
    await c.env.DB.prepare("UPDATE supplier_orders SET state='confirmed', confirmed_at=? WHERE id=?").bind(at, row.id).run();
    await notify(c.env, {
      userId: row.user_id,
      kind: "order",
      title: `Supplier confirmed order ${row.order_ref}`,
      body: `${row.legal_name} confirmed stock. We will update you when the delivery is on its way.`,
      href: `/orders/${row.order_ref}`,
    });
    await audit(c.env.DB, {
      actorId: who.id,
      actorRole: who.role,
      action: "supplier_order.confirmed",
      entity: "supplier_order",
      entityId: row.id,
      detail: { orderRef: row.order_ref, supplier: row.legal_name },
    });
    return c.json({ id: row.id, state: "confirmed", confirmedAt: at });
  })
  .post("/supplier-orders/:id/decline", requireAction("status"), async (c) => {
    const body = (await c.req.json().catch(() => null)) as { reason?: unknown } | null;
    const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 500) : "";
    if (reason.length < 5)
      return c.json(errorEnvelope("invalid_request", "a reason of at least 5 characters is required", c.get("requestId")), 400);
    const row = await c.env.DB.prepare(
      `SELECT so.id, so.state, so.order_id, o.order_ref, o.user_id, s.legal_name
       FROM supplier_orders so JOIN orders o ON o.id=so.order_id JOIN suppliers s ON s.id=so.supplier_id
       WHERE so.id=?`,
    )
      .bind(c.req.param("id"))
      .first<{ id: string; state: string; order_id: string; order_ref: string; user_id: string; legal_name: string }>();
    if (!row) return c.json(errorEnvelope("not_found", "supplier order not found", c.get("requestId")), 404);
    if (row.state !== "placed")
      return c.json(errorEnvelope("conflict", "only a placed supplier order can be declined", c.get("requestId")), 409);
    const at = nowIso();
    const who = actor(c);
    await c.env.DB.prepare("UPDATE supplier_orders SET state='failed', decline_reason=? WHERE id=?").bind(reason, row.id).run();
    await notify(c.env, {
      userId: row.user_id,
      kind: "order",
      title: `Supplier could not confirm order ${row.order_ref}`,
      body: "We are finding an alternative supplier. You do not need to call the supplier.",
      href: `/orders/${row.order_ref}`,
    });
    await audit(c.env.DB, {
      actorId: who.id,
      actorRole: who.role,
      action: "supplier_order.declined",
      entity: "supplier_order",
      entityId: row.id,
      detail: { orderRef: row.order_ref, supplier: row.legal_name, reason },
    });
    return c.json({ id: row.id, state: "failed", declinedAt: at });
  })
  .get("/supplier-payments", requireAction("view"), async (c) => {
    const rows = await c.env.DB.prepare(
      `SELECT sp.id, sp.amount_cents, sp.prepared_by, sp.approved_by, sp.due_by, sp.paid_at, so.order_id, o.order_ref, s.legal_name
       FROM supplier_payments sp JOIN supplier_orders so ON so.id=sp.supplier_order_id
       JOIN orders o ON o.id=so.order_id JOIN suppliers s ON s.id=so.supplier_id
       ORDER BY sp.due_by ASC LIMIT 100`,
    ).all<Record<string, unknown>>();
    return c.json({ items: rows.results });
  })
  .post("/supplier-payments", async (c) => {
    const claims = c.get("claims");
    const who = actor(c);
    const role = claims?.role as Role;
    if (!claims || (role !== "finance" && role !== "mgmt")) {
      return c.json(errorEnvelope("forbidden", "finance or management prepares supplier payments", c.get("requestId")), 403);
    }
    const parsed = parse(supplierPaymentPrepareSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const dueBy = new Date(parsed.value.dueBy);
    if (Number.isNaN(dueBy.getTime())) return c.json(errorEnvelope("invalid_request", "dueBy must be a date", c.get("requestId")), 400);
    // Decision D07: suppliers are paid within 24 hours of funds received.
    if (dueBy.getTime() > Date.now() + 24 * 3_600_000) {
      return c.json(errorEnvelope("invalid_request", "due date must be within 24 hours", c.get("requestId")), 400);
    }
    const so = await c.env.DB.prepare("SELECT id, amount_cents FROM supplier_orders WHERE id=?")
      .bind(parsed.value.supplierOrderId)
      .first<{ id: string; amount_cents: number }>();
    if (!so) return c.json(errorEnvelope("not_found", "supplier order not found", c.get("requestId")), 404);
    if (parsed.value.amountCents !== so.amount_cents) {
      return c.json(errorEnvelope("conflict", "payment must equal the supplier order amount", c.get("requestId")), 409);
    }
    const id = newId("pay");
    await upsertUser(c.env.DB, { id: who.id ?? "unknown", ...(claims.email ? { email: claims.email } : {}), role });
    await c.env.DB.prepare("INSERT INTO supplier_payments (id, supplier_order_id, amount_cents, prepared_by, due_by) VALUES (?,?,?,?,?)")
      .bind(id, so.id, parsed.value.amountCents, who.id, dueBy.toISOString())
      .run();
    await audit(c.env.DB, {
      actorId: who.id,
      actorRole: who.role,
      action: "supplier_payment.prepared",
      entity: "supplier_payment",
      entityId: id,
      detail: { supplierOrderId: so.id, amountCents: parsed.value.amountCents },
    });
    return c.json({ id, state: "prepared" }, 201);
  })
  .post("/supplier-payments/:id/approve", async (c) => {
    const claims = c.get("claims");
    const who = actor(c);
    const role = claims?.role as Role;
    if (!claims) return c.json(errorEnvelope("unauthorised", "staff session required", c.get("requestId")), 401);
    const parsed = parse(supplierPaymentApproveSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const payment = await c.env.DB.prepare("SELECT id, prepared_by, approved_by, amount_cents FROM supplier_payments WHERE id=?")
      .bind(c.req.param("id"))
      .first<{ id: string; prepared_by: string; approved_by: string | null; amount_cents: number }>();
    if (!payment) return c.json(errorEnvelope("not_found", "payment not found", c.get("requestId")), 404);
    if (payment.approved_by) return c.json(errorEnvelope("conflict", "payment already approved", c.get("requestId")), 409);
    // Two-person rule: the approver must differ from the preparer.
    if (!canApprovePayment(role, who.id ?? "", payment.prepared_by)) {
      return c.json(errorEnvelope("forbidden", "a different manager must approve this payment", c.get("requestId")), 403);
    }
    await c.env.DB.prepare("UPDATE supplier_payments SET approved_by=? WHERE id=?").bind(who.id, payment.id).run();
    await audit(c.env.DB, {
      actorId: who.id,
      actorRole: who.role,
      action: "supplier_payment.approved",
      entity: "supplier_payment",
      entityId: payment.id,
      detail: { amountCents: payment.amount_cents },
    });
    return c.json({ ok: true, approvedBy: who.id });
  })
  .get("/cash-invoices", requireAction("view"), async (c) => {
    const rows = await c.env.DB.prepare(
      `SELECT ci.id, ci.invoice_number, ci.status, ci.total_cents, ci.issued_at, ci.due_at, o.id AS order_id, o.order_ref, u.email
       FROM cash_invoices ci JOIN orders o ON o.id=ci.order_id JOIN users u ON u.id=o.user_id
       ORDER BY ci.issued_at DESC LIMIT 100`,
    ).all<Record<string, unknown>>();
    return c.json({ items: rows.results });
  })
  .get("/orders/:id/cash-invoice.pdf", requireAction("invoice"), async (c) => {
    const order = await c.env.DB.prepare(
      "SELECT id, order_ref, quote_id, user_id, state, total_cents, delivery_address_id, referrer_code, delivery_method, created_at, updated_at FROM orders WHERE id=? OR order_ref=?",
    )
      .bind(c.req.param("id"), c.req.param("id"))
      .first<OrderRow>();
    if (!order) return c.json(errorEnvelope("not_found", "order not found", c.get("requestId")), 404);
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
  .get("/templates", requireAction("view"), async (c) => {
    const rows = await c.env.DB.prepare(
      "SELECT id, status, validated_by, validated_role, validated_at, definition_json FROM templates",
    ).all<{
      id: string;
      status: string;
      validated_by: string | null;
      validated_role: string | null;
      validated_at: string | null;
      definition_json: string;
    }>();
    const states = new Map(rows.results.map((row) => [row.id, row]));
    const items = templateDefinitions.map((definition) => {
      const state = states.get(definition.id);
      const stored = readStored(state?.definition_json);
      const plan = planWithStore(definition.id, {}, stored);
      return {
        id: definition.id,
        name: plan?.template.name ?? definition.name,
        description: plan?.template.description ?? definition.description,
        status: state?.status ?? "draft",
        validatedRole: state?.validated_role ?? null,
        validatedBy: state?.validated_by ?? null,
        validatedAt: state?.validated_at ?? null,
        inputs: plan?.template.inputs.map((input) => ({ ...input, value: plan.inputs[input.key] ?? input.value })) ?? [],
        lines: plan?.lines ?? [],
        completeness: plan?.completeness ?? null,
        note: stored.note ?? null,
        updatedAt: stored.updatedAt ?? null,
      };
    });
    return c.json({ items });
  })
  .get("/templates/:id", requireAction("view"), async (c) => {
    const id = c.req.param("id");
    const definition = getTemplate(id);
    if (!definition) return c.json(errorEnvelope("not_found", "template not found", c.get("requestId")), 404);
    const state = await c.env.DB.prepare(
      "SELECT status, validated_by, validated_role, validated_at, definition_json FROM templates WHERE id=?",
    )
      .bind(id)
      .first<{
        status: string;
        validated_by: string | null;
        validated_role: string | null;
        validated_at: string | null;
        definition_json: string;
      }>();
    const stored = readStored(state?.definition_json);
    const plan = planWithStore(id, {}, stored);
    return c.json({
      id,
      name: plan?.template.name ?? definition.name,
      description: plan?.template.description ?? definition.description,
      status: state?.status ?? "draft",
      validatedRole: state?.validated_role ?? null,
      validatedBy: state?.validated_by ?? null,
      validatedAt: state?.validated_at ?? null,
      inputs: plan?.template.inputs.map((input) => ({ ...input, value: plan.inputs[input.key] ?? input.value })) ?? [],
      lines: plan?.lines ?? [],
      completeness: plan?.completeness ?? null,
      note: stored.note ?? null,
      updatedAt: stored.updatedAt ?? null,
    });
  })
  .put("/templates/:id", requireAction("validate"), async (c) => {
    const id = c.req.param("id");
    const base = planTemplate(id);
    if (!base) return c.json(errorEnvelope("not_found", "template not found", c.get("requestId")), 404);
    const row = await c.env.DB.prepare(
      "SELECT status, validated_by, validated_role, validated_at, definition_json FROM templates WHERE id=?",
    )
      .bind(id)
      .first<{
        status: string;
        validated_by: string | null;
        validated_role: string | null;
        validated_at: string | null;
        definition_json: string;
      }>();
    const who = actor(c);
    if (row?.validated_role === "qs" && who.role === "mgmt") {
      return c.json(
        errorEnvelope("conflict", "QS validation takes precedence; ask a quantity surveyor to revise it", c.get("requestId")),
        409,
      );
    }
    const parsed = parseBuilderInput(base, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const existing = readStored(row?.definition_json);
    const merged: StoredTemplate = {
      ...existing,
      ...parsed.value,
      values: parsed.value.values ?? existing.values,
      lines: parsed.value.lines ?? existing.lines,
      updatedAt: nowIso(),
    };
    const name = merged.name ?? base.template.name;
    await c.env.DB.prepare(
      `INSERT INTO templates(id,name,status,definition_json) VALUES(?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET name=excluded.name,status='draft',validated_by=NULL,validated_role=NULL,validated_at=NULL,definition_json=excluded.definition_json`,
    )
      .bind(id, name, "draft", JSON.stringify(merged))
      .run();
    await audit(c.env.DB, {
      actorId: who.id,
      actorRole: who.role,
      action: "template.draft_saved",
      entity: "template",
      entityId: id,
      detail: { note: merged.note ?? null, values: merged.values ?? {}, lines: merged.lines ?? [] },
    });
    return c.json({ ok: true, status: "draft", plan: planWithStore(id, {}, merged) });
  })
  .post("/templates/:id/validate", requireAction("validate"), async (c) => {
    const id = c.req.param("id");
    if (!getTemplate(id)) return c.json(errorEnvelope("not_found", "template not found", c.get("requestId")), 404);
    const row = await c.env.DB.prepare(
      "SELECT status, validated_by, validated_role, validated_at, definition_json FROM templates WHERE id=?",
    )
      .bind(id)
      .first<{
        status: string;
        validated_by: string | null;
        validated_role: string | null;
        validated_at: string | null;
        definition_json: string;
      }>();
    const who = actor(c);
    if (!who.id || (who.role !== "qs" && who.role !== "mgmt")) {
      return c.json(errorEnvelope("forbidden", "only a quantity surveyor or management may validate a template", c.get("requestId")), 403);
    }
    if (who.role === "mgmt" && row?.validated_role === "qs") {
      return c.json(errorEnvelope("conflict", "QS validation takes precedence; management cannot overwrite it", c.get("requestId")), 409);
    }
    const body = (await c.req.json().catch(() => ({}))) as { note?: unknown };
    const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";
    const at = nowIso();
    const definition = readStored(row?.definition_json);
    const nextDefinition = note ? { ...definition, note, updatedAt: at } : definition;
    await c.env.DB.prepare(
      `INSERT INTO templates(id,name,status,validated_by,validated_role,validated_at,definition_json) VALUES(?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET status=excluded.status,validated_by=excluded.validated_by,validated_role=excluded.validated_role,validated_at=excluded.validated_at,definition_json=excluded.definition_json`,
    )
      .bind(id, definition.name ?? getTemplate(id)?.name ?? id, "validated", who.id, who.role, at, JSON.stringify(nextDefinition))
      .run();
    await audit(c.env.DB, {
      actorId: who.id,
      actorRole: who.role,
      action: "template.validated",
      entity: "template",
      entityId: id,
      detail: { validatedRole: who.role, note: note || null },
    });
    return c.json({ ok: true, status: "validated", validatedRole: who.role, validatedAt: at });
  })
  .post("/templates/:id/retire", requireManagement, async (c) => {
    const id = c.req.param("id");
    if (!getTemplate(id)) return c.json(errorEnvelope("not_found", "template not found", c.get("requestId")), 404);
    const who = actor(c);
    await c.env.DB.prepare("UPDATE templates SET status='retired' WHERE id=?").bind(id).run();
    await audit(c.env.DB, {
      actorId: who.id,
      actorRole: who.role,
      action: "template.retired",
      entity: "template",
      entityId: id,
    });
    return c.json({ ok: true, status: "retired" });
  })
  .get("/reports", requireAction("view"), async (c) => {
    const [states, loans, funds, payments, apps] = await Promise.all([
      c.env.DB.prepare(
        "SELECT state, COUNT(*) AS n, COALESCE(SUM(total_cents),0) AS total_cents FROM orders GROUP BY state ORDER BY state",
      ).all<Record<string, unknown>>(),
      c.env.DB.prepare("SELECT state, COUNT(*) AS n FROM loans GROUP BY state ORDER BY state").all<Record<string, unknown>>(),
      c.env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(amount_cents),0) AS total_cents FROM funds_receipts").first<
        Record<string, unknown>
      >(),
      c.env.DB.prepare("SELECT COUNT(*) AS pending FROM supplier_payments WHERE approved_by IS NULL").first<Record<string, unknown>>(),
      c.env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE state IN ('credit_pending','credit_approved')").first<
        Record<string, unknown>
      >(),
    ]);
    return c.json({
      ordersByState: states.results,
      loansByState: loans.results,
      fundsReceived: funds,
      supplierPaymentsAwaitingApproval: payments?.pending ?? 0,
      openApplications: apps?.n ?? 0,
      generatedAt: nowIso(),
    });
  })
  .get("/audit", requireAction("view"), async (c) => {
    const limit = Math.min(Number(c.req.query("limit") ?? 100) || 100, 500);
    const rows = await c.env.DB.prepare(
      "SELECT at, actor_role, action, entity, entity_id, detail_json FROM audit_log ORDER BY at DESC LIMIT ?",
    )
      .bind(limit)
      .all<Record<string, unknown>>();
    return c.json({ items: rows.results });
  })
  .get("/settings", requireAction("view"), async (c) => {
    const rows = await c.env.DB.prepare("SELECT key, value_json, updated_by, updated_at FROM settings ORDER BY key").all<
      Record<string, unknown>
    >();
    return c.json({ items: rows.results });
  })
  .put("/settings", requireManagement, async (c) => {
    const parsed = parse(settingsWriteSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const who = actor(c);
    await writeSetting(c.env.DB, parsed.value.key, parsed.value.value, who.id ?? "unknown");
    await audit(c.env.DB, {
      actorId: who.id,
      actorRole: who.role,
      action: "setting.updated",
      entity: "setting",
      entityId: parsed.value.key,
      detail: { key: parsed.value.key },
    });
    return c.json({ ok: true, key: parsed.value.key, value: await readSetting(c.env.DB, parsed.value.key) });
  });
