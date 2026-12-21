import { errorEnvelope } from "@csms/shared";
import { Hono } from "hono";
import { audit, newId, nowIso } from "../db.ts";
import type { AppBindings } from "../env.ts";
import { actor, requireAction } from "../middleware/auth.ts";

const clean = (value: unknown, max: number): string => (typeof value === "string" ? value.trim().slice(0, max) : "");
const statuses = ["pending", "approved", "rejected", "paused", "all"];
const placements = ["home", "search", "product"];
const transitions: Record<string, string[]> = {
  pending: ["approved", "rejected"],
  approved: ["paused"],
  paused: ["approved"],
};
const sponsoredRef = (now = new Date()): string => {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  const suffix = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
  return `SPN-${now.getUTCFullYear()}-${suffix}`;
};

export const adminSponsored = new Hono<AppBindings>()
  .use("/sponsored-cards", requireAction("view"))
  .use("/sponsored-cards/*", requireAction("moderate"))
  .get("/sponsored-cards", async (c) => {
    const status = clean(c.req.query("status"), 12) || "pending";
    if (!statuses.includes(status))
      return c.json(errorEnvelope("invalid_request", "unknown sponsored card status", c.get("requestId")), 400);
    const where = status === "all" ? "" : "WHERE s.status=?";
    const statement = c.env.DB.prepare(
      `SELECT s.id, s.reference, s.supplier_id, s.product_id, s.title, s.body, s.target_url, s.placement, s.status,
              s.moderation_note, s.submitted_by, s.reviewed_by, s.reviewed_at, s.starts_at, s.ends_at, s.created_at, s.updated_at,
              p.name AS product_name, sup.legal_name AS supplier_name
       FROM sponsored_cards s
       LEFT JOIN products p ON p.id=s.product_id
       LEFT JOIN suppliers sup ON sup.id=s.supplier_id
       ${where}
       ORDER BY CASE s.status WHEN 'pending' THEN 0 ELSE 1 END, s.created_at ASC
       LIMIT 200`,
    );
    const rows =
      status === "all" ? await statement.all<Record<string, unknown>>() : await statement.bind(status).all<Record<string, unknown>>();
    return c.json({ items: rows.results });
  })
  .post("/sponsored-cards", requireAction("ads"), async (c) => {
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    const title = clean(body?.title, 120);
    const copy = clean(body?.body, 500);
    const targetUrl = clean(body?.targetUrl, 500);
    const placement = clean(body?.placement, 20) || "home";
    const supplierId = clean(body?.supplierId, 80) || null;
    const productId = clean(body?.productId, 80) || null;
    const startsAt = clean(body?.startsAt, 40) || null;
    const endsAt = clean(body?.endsAt, 40) || null;
    if (title.length < 3 || copy.length < 10) {
      return c.json(errorEnvelope("invalid_request", "title and body are required", c.get("requestId")), 400);
    }
    if (!placements.includes(placement)) return c.json(errorEnvelope("invalid_request", "unknown placement", c.get("requestId")), 400);
    let url: URL;
    try {
      url = new URL(targetUrl);
    } catch {
      return c.json(errorEnvelope("invalid_request", "targetUrl must be a full URL", c.get("requestId")), 400);
    }
    if (url.protocol !== "https:") return c.json(errorEnvelope("invalid_request", "targetUrl must use https", c.get("requestId")), 400);
    if (productId) {
      const product = await c.env.DB.prepare("SELECT id FROM products WHERE id=? AND active=1").bind(productId).first<{ id: string }>();
      if (!product) return c.json(errorEnvelope("invalid_request", "product not found", c.get("requestId")), 404);
    }
    if (supplierId) {
      const supplier = await c.env.DB.prepare("SELECT id FROM suppliers WHERE id=?").bind(supplierId).first<{ id: string }>();
      if (!supplier) return c.json(errorEnvelope("invalid_request", "supplier not found", c.get("requestId")), 404);
    }
    const startMs = startsAt ? Date.parse(startsAt) : Number.NaN;
    const endMs = endsAt ? Date.parse(endsAt) : Number.NaN;
    if ((startsAt && Number.isNaN(startMs)) || (endsAt && Number.isNaN(endMs))) {
      return c.json(errorEnvelope("invalid_request", "startsAt and endsAt must be ISO dates", c.get("requestId")), 400);
    }
    if (startsAt && endsAt && endMs <= startMs) {
      return c.json(errorEnvelope("invalid_request", "endsAt must be after startsAt", c.get("requestId")), 400);
    }
    const id = newId("spn");
    const at = nowIso();
    const who = actor(c);
    await c.env.DB.prepare(
      `INSERT INTO sponsored_cards (id, reference, supplier_id, product_id, title, body, target_url, placement, status, submitted_by, starts_at, ends_at, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,'pending',?,?,?,?,?)`,
    )
      .bind(id, sponsoredRef(), supplierId, productId, title, copy, url.toString(), placement, who.id, startsAt, endsAt, at, at)
      .run();
    await audit(c.env.DB, {
      actorId: who.id,
      actorRole: who.role,
      action: "sponsored_card.submitted",
      entity: "sponsored_card",
      entityId: id,
      detail: { placement, productId, targetUrl: url.toString() },
    });
    return c.json({ id, status: "pending", placement }, 201);
  })
  .post("/sponsored-cards/:id/moderate", async (c) => {
    const body = (await c.req.json().catch(() => null)) as { decision?: unknown; note?: unknown } | null;
    const decision = clean(body?.decision, 20);
    const note = clean(body?.note, 500);
    const next =
      decision === "approve"
        ? "approved"
        : decision === "reject"
          ? "rejected"
          : decision === "pause"
            ? "paused"
            : decision === "resume"
              ? "approved"
              : "";
    const row = await c.env.DB.prepare("SELECT id, reference, status FROM sponsored_cards WHERE id=?")
      .bind(c.req.param("id"))
      .first<{ id: string; reference: string; status: string }>();
    if (!row) return c.json(errorEnvelope("not_found", "sponsored card not found", c.get("requestId")), 404);
    if (!next || !(transitions[row.status] ?? []).includes(next)) {
      return c.json(
        errorEnvelope("conflict", `cannot move a ${row.status} card to ${next || decision || "that state"}`, c.get("requestId")),
        409,
      );
    }
    const at = nowIso();
    const who = actor(c);
    await c.env.DB.prepare(
      `UPDATE sponsored_cards SET status=?, moderation_note=COALESCE(NULLIF(?, ''), moderation_note),
       reviewed_by=?, reviewed_at=?, updated_at=? WHERE id=?`,
    )
      .bind(next, note, who.id, at, at, row.id)
      .run();
    await audit(c.env.DB, {
      actorId: who.id,
      actorRole: who.role,
      action: "sponsored_card.moderated",
      entity: "sponsored_card",
      entityId: row.id,
      detail: { reference: row.reference, from: row.status, to: next },
    });
    return c.json({ id: row.id, reference: row.reference, status: next, updatedAt: at });
  });
