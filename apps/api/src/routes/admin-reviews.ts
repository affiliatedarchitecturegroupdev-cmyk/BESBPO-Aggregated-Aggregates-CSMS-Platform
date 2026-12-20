import { errorEnvelope } from "@csms/shared";
import { Hono } from "hono";
import { audit, nowIso } from "../db.ts";
import type { AppBindings } from "../env.ts";
import { actor, requireAction } from "../middleware/auth.ts";
import { notify } from "../notifications.ts";

const clean = (value: unknown, max: number): string => (typeof value === "string" ? value.trim().slice(0, max) : "");

export const adminReviews = new Hono<AppBindings>()
  .use("/reviews", requireAction("moderate"))
  .use("/reviews/*", requireAction("moderate"))
  .get("/reviews", async (c) => {
    const status = clean(c.req.query("status"), 12) || "pending";
    if (!["pending", "approved", "rejected", "all"].includes(status)) {
      return c.json(errorEnvelope("invalid_request", "status must be pending, approved, rejected or all", c.get("requestId")), 400);
    }
    const where = status === "all" ? "" : "WHERE r.status=?";
    const statement = c.env.DB.prepare(
      `SELECT r.id, r.product_id, p.name AS product_name, r.order_ref, r.rating, r.title, r.body, r.status,
              r.moderation_note, r.created_at, r.moderated_at
       FROM product_reviews r JOIN products p ON p.id=r.product_id ${where}
       ORDER BY CASE r.status WHEN 'pending' THEN 0 ELSE 1 END, r.created_at ASC LIMIT 200`,
    );
    const rows =
      status === "all" ? await statement.all<Record<string, unknown>>() : await statement.bind(status).all<Record<string, unknown>>();
    return c.json({ items: rows.results });
  })
  .post("/reviews/:id/moderate", async (c) => {
    const body = (await c.req.json().catch(() => null)) as { decision?: unknown; note?: unknown } | null;
    const decision = clean(body?.decision, 10);
    const note = clean(body?.note, 500);
    if (!["approve", "reject"].includes(decision)) {
      return c.json(errorEnvelope("invalid_request", "decision must be approve or reject", c.get("requestId")), 400);
    }
    const row = await c.env.DB.prepare("SELECT id, user_id, order_ref, product_id, status FROM product_reviews WHERE id=?")
      .bind(c.req.param("id"))
      .first<{ id: string; user_id: string; order_ref: string; product_id: string; status: string }>();
    if (!row) return c.json(errorEnvelope("not_found", "review not found", c.get("requestId")), 404);
    if (row.status !== "pending") return c.json(errorEnvelope("conflict", "review has already been moderated", c.get("requestId")), 409);
    const status = decision === "approve" ? "approved" : "rejected";
    const at = nowIso();
    const who = actor(c);
    await c.env.DB.prepare(
      "UPDATE product_reviews SET status=?, moderated_by=?, moderated_at=?, moderation_note=?, updated_at=? WHERE id=?",
    )
      .bind(status, who.id, at, note || null, at, row.id)
      .run();
    await notify(c.env, {
      userId: row.user_id,
      kind: "order",
      title: status === "approved" ? `Review published for ${row.order_ref}` : `Review not published for ${row.order_ref}`,
      body:
        status === "approved"
          ? "Your review now appears on the product page without your name."
          : `A moderator did not publish this review.${note ? ` ${note}` : ""}`,
      href: `/orders/${row.order_ref}`,
    });
    await audit(c.env.DB, {
      actorId: who.id,
      actorRole: who.role,
      action: "review.moderated",
      entity: "product_review",
      entityId: row.id,
      detail: { decision, productId: row.product_id, orderRef: row.order_ref },
    });
    return c.json({ id: row.id, status, moderatedAt: at });
  });
