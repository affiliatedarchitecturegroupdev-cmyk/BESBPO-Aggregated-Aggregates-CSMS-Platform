import { errorEnvelope } from "@csms/shared";
import { Hono } from "hono";
import { audit, newId, nowIso } from "../db.ts";
import type { AppBindings } from "../env.ts";
import { actor, requireAction } from "../middleware/auth.ts";
import { notify } from "../notifications.ts";

const clean = (value: unknown, max: number): string => (typeof value === "string" ? value.trim().slice(0, max) : "");
const transitions: Record<string, string[]> = {
  requested: ["approved", "rejected"],
  approved: ["received", "cancelled"],
  received: ["refunded", "exchanged"],
};
const statuses = ["requested", "approved", "rejected", "received", "refunded", "exchanged", "cancelled", "all"];

export const adminReturns = new Hono<AppBindings>()
  .use("/returns", requireAction("status"))
  .use("/returns/*", requireAction("status"))
  .get("/returns", async (c) => {
    const status = clean(c.req.query("status"), 12) || "requested";
    if (!statuses.includes(status)) return c.json(errorEnvelope("invalid_request", "unknown return status", c.get("requestId")), 400);
    const where = status === "all" ? "" : "WHERE r.status=?";
    const statement = c.env.DB.prepare(
      `SELECT r.id, r.reference, r.order_ref, r.kind, r.reason, r.detail, r.status, r.refund_method, r.refund_cents,
              r.resolution_note, r.requested_at, r.decided_at, r.received_at, r.completed_at, r.updated_at,
              (SELECT SUM(quantity) FROM order_return_lines WHERE return_id=r.id) AS item_count
       FROM order_returns r ${where}
       ORDER BY CASE r.status WHEN 'requested' THEN 0 WHEN 'approved' THEN 1 WHEN 'received' THEN 2 ELSE 3 END, r.requested_at ASC
       LIMIT 200`,
    );
    const rows =
      status === "all" ? await statement.all<Record<string, unknown>>() : await statement.bind(status).all<Record<string, unknown>>();
    return c.json({ items: rows.results });
  })
  .post("/returns/:id/transition", async (c) => {
    const body = (await c.req.json().catch(() => null)) as {
      status?: unknown;
      note?: unknown;
      refundMethod?: unknown;
      refundCents?: unknown;
    } | null;
    const status = clean(body?.status, 12);
    const note = clean(body?.note, 1000);
    const refundMethod = clean(body?.refundMethod, 20);
    const refundCents = body?.refundCents === undefined ? null : Number(body.refundCents);
    const row = await c.env.DB.prepare(
      "SELECT id, reference, user_id, order_ref, status, refund_method, refund_cents FROM order_returns WHERE id=?",
    )
      .bind(c.req.param("id"))
      .first<{
        id: string;
        reference: string;
        user_id: string;
        order_ref: string;
        status: string;
        refund_method: string | null;
        refund_cents: number;
      }>();
    if (!row) return c.json(errorEnvelope("not_found", "return not found", c.get("requestId")), 404);
    if (!(transitions[row.status] ?? []).includes(status)) {
      return c.json(errorEnvelope("conflict", `cannot move a ${row.status} return to ${status || "that status"}`, c.get("requestId")), 409);
    }
    if (status === "refunded") {
      if (!["original_card", "eft", "credit_note"].includes(refundMethod || row.refund_method || "")) {
        return c.json(errorEnvelope("invalid_request", "choose original_card, eft or credit_note", c.get("requestId")), 400);
      }
      if (refundCents !== null && (!Number.isInteger(refundCents) || refundCents < 0)) {
        return c.json(errorEnvelope("invalid_request", "refundCents must be a whole number of cents", c.get("requestId")), 400);
      }
    }
    const at = nowIso();
    const decided = ["approved", "rejected"].includes(status) ? at : null;
    const received = status === "received" ? at : null;
    const completed = ["refunded", "exchanged", "cancelled"].includes(status) ? at : null;
    await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE order_returns SET status=?, resolution_note=COALESCE(NULLIF(?, ''), resolution_note),
         refund_method=COALESCE(NULLIF(?, ''), refund_method), refund_cents=COALESCE(?, refund_cents),
         decided_at=COALESCE(?, decided_at), received_at=COALESCE(?, received_at), completed_at=COALESCE(?, completed_at), updated_at=?
         WHERE id=?`,
      ).bind(status, note, status === "refunded" ? refundMethod : "", refundCents, decided, received, completed, at, row.id),
      c.env.DB.prepare("INSERT INTO order_return_events (id, return_id, at, actor_role, status, note) VALUES (?,?,?,?,?,?)").bind(
        newId("revt"),
        row.id,
        at,
        actor(c).role ?? "staff",
        status,
        note || null,
      ),
    ]);
    await notify(c.env, {
      userId: row.user_id,
      kind: "order",
      title: `Return ${row.reference} ${status}`,
      body: note || `Your return is now ${status}. We will keep this order updated.`,
      href: `/orders/${row.order_ref}`,
    });
    const who = actor(c);
    await audit(c.env.DB, {
      actorId: who.id,
      actorRole: who.role,
      action: "return.transitioned",
      entity: "order_return",
      entityId: row.id,
      detail: { reference: row.reference, orderRef: row.order_ref, from: row.status, to: status, refundCents },
    });
    return c.json({ id: row.id, reference: row.reference, status, updatedAt: at });
  });
