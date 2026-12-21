import { errorEnvelope } from "@csms/shared";
import { type Context, Hono } from "hono";
import { newId, nowIso } from "../db.ts";
import type { AppBindings } from "../env.ts";

const CONSENT_VERSION = "2026-12-18";
const REMINDER_DELAY_MINUTES = 120;
const LOOKUP_WINDOW_MS = 15 * 60_000;
const LOOKUP_LIMIT = 10;

interface CartLine {
  productId: string;
  quantity: number;
  labourInLoan: boolean;
}

const attempts = new Map<string, { count: number; resetAt: number }>();

const clientKey = (c: Context<AppBindings>, ref: string): string =>
  `${c.req.header("cf-connecting-ip") ?? c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? "local"}:${ref}`;

const withinLookupLimit = (key: string): boolean => {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || entry.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + LOOKUP_WINDOW_MS });
    return true;
  }
  entry.count += 1;
  return entry.count <= LOOKUP_LIMIT;
};

const normaliseMobile = (value: string): string => value.replace(/\D/g, "").replace(/^27/, "0");

const token = (): string => {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
};

const cleanEmail = (value: unknown): string => (typeof value === "string" ? value.trim().toLowerCase().slice(0, 160) : "");

const cleanLines = (value: unknown): CartLine[] => {
  if (!Array.isArray(value)) return [];
  return value
    .filter((line): line is Record<string, unknown> => Boolean(line && typeof line === "object"))
    .map((line) => ({
      productId: typeof line.productId === "string" ? line.productId.trim().slice(0, 80) : "",
      quantity: Number.isInteger(line.quantity) ? Math.min(Math.max(Number(line.quantity), 1), 10_000) : 0,
      labourInLoan: Boolean(line.labourInLoan),
    }))
    .filter((line) => line.productId && line.quantity > 0)
    .slice(0, 40);
};

export const cart = new Hono<AppBindings>()
  .post("/cart/reminders", async (c) => {
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    const email = cleanEmail(body?.email);
    const lines = cleanLines(body?.lines);
    const consent = body?.consent === true;
    const locale = body?.locale === "zu" || body?.locale === "af" ? body.locale : "en";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || lines.length === 0 || !consent) {
      return c.json(errorEnvelope("invalid_request", "email, a basket and explicit consent are required", c.get("requestId")), 400);
    }
    const placeholders = lines.map(() => "?").join(",");
    const found = await c.env.DB.prepare(`SELECT COUNT(*) AS count FROM products WHERE id IN (${placeholders}) AND active=1`)
      .bind(...lines.map((line) => line.productId))
      .first<{ count: number }>();
    if (Number(found?.count ?? 0) !== new Set(lines.map((line) => line.productId)).size) {
      return c.json(errorEnvelope("invalid_request", "a basket item is no longer available", c.get("requestId")), 400);
    }
    const at = nowIso();
    const remindAt = new Date(Date.now() + REMINDER_DELAY_MINUTES * 60_000).toISOString();
    const id = newId("crem");
    const unsubscribeToken = token();
    await c.env.DB.prepare(
      `INSERT INTO cart_reminders (id, email, cart_json, locale, consent_version, consented_at, status, remind_at, unsubscribe_token, created_at)
       VALUES (?,?,?,?,?,?,'queued',?,?,?)`,
    )
      .bind(id, email, JSON.stringify(lines), locale, CONSENT_VERSION, at, remindAt, unsubscribeToken, at)
      .run();
    return c.json({ id, remindAt, consentVersion: CONSENT_VERSION }, 202);
  })
  .post("/cart/reminders/unsubscribe", async (c) => {
    const body = (await c.req.json().catch(() => null)) as { token?: unknown } | null;
    const value = typeof body?.token === "string" ? body.token.trim().slice(0, 120) : "";
    if (!value) return c.json(errorEnvelope("invalid_request", "token is required", c.get("requestId")), 400);
    await c.env.DB.prepare("UPDATE cart_reminders SET status='unsubscribed' WHERE unsubscribe_token=? AND status IN ('queued','failed')")
      .bind(value)
      .run();
    return c.json({ ok: true });
  })
  .post("/orders/lookup", async (c) => {
    const body = (await c.req.json().catch(() => null)) as { ref?: unknown; contact?: unknown } | null;
    const ref = typeof body?.ref === "string" ? body.ref.trim().toUpperCase().slice(0, 40) : "";
    const contact = typeof body?.contact === "string" ? body.contact.trim().slice(0, 160) : "";
    if (!ref || contact.length < 5) {
      return c.json(errorEnvelope("invalid_request", "order reference and email or mobile are required", c.get("requestId")), 400);
    }
    if (!withinLookupLimit(clientKey(c, ref))) {
      return c.json(errorEnvelope("rate_limited", "too many lookup attempts, try again later", c.get("requestId")), 429);
    }
    const email = contact.toLowerCase();
    const mobile = normaliseMobile(contact);
    const order = await c.env.DB.prepare(
      `SELECT o.id, o.order_ref, o.state, o.created_at, o.updated_at, o.delivery_method, o.delivery_partner
       FROM orders o JOIN users u ON u.id=o.user_id
       WHERE o.order_ref=? AND (lower(u.email)=? OR replace(replace(replace(u.mobile,' ',''),'-',''),'+','')=?)`,
    )
      .bind(ref, email, mobile)
      .first<{
        id: string;
        order_ref: string;
        state: string;
        created_at: string;
        updated_at: string;
        delivery_method: string;
        delivery_partner: string | null;
      }>();
    if (!order) {
      return c.json(errorEnvelope("not_found", "no order matches those details", c.get("requestId")), 404);
    }
    const timeline = await c.env.DB.prepare(
      "SELECT at, action, detail_json FROM audit_log WHERE entity='order' AND entity_id=? ORDER BY at ASC LIMIT 40",
    )
      .bind(order.id)
      .all<{ at: string; action: string; detail_json: string | null }>();
    return c.json({
      order: {
        orderRef: order.order_ref,
        state: order.state,
        createdAt: order.created_at,
        updatedAt: order.updated_at,
        deliveryMethod: order.delivery_method,
        deliveryPartner: order.delivery_partner,
      },
      timeline: timeline.results.map((row) => {
        let to: string | null = null;
        try {
          const detail = row.detail_json ? (JSON.parse(row.detail_json) as { to?: unknown }) : null;
          to = typeof detail?.to === "string" ? detail.to : null;
        } catch {
          to = null;
        }
        return { at: row.at, action: row.action, to };
      }),
    });
  });
