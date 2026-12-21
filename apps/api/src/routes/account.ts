import { addressSchema, errorEnvelope, parse } from "@csms/shared";
import { Hono, type MiddlewareHandler } from "hono";
import { audit, newId, nowIso, upsertUser } from "../db.ts";
import type { AppBindings } from "../env.ts";
import { requireCustomer } from "../middleware/auth.ts";

interface ProfileBody {
  fullName?: string | null;
  mobile?: string | null;
  language?: string;
  marketing?: boolean;
}

const clean = (value: unknown, max: number): string | null => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
};

const reference = (kind: "EXP" | "DEL"): string =>
  `POPIA-${kind}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

const activeCustomer: MiddlewareHandler<AppBindings> = async (c, next) => {
  const claims = c.get("claims");
  if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to continue", c.get("requestId")), 401);
  await upsertUser(c.env.DB, { id: claims.sub, email: claims.email, name: claims.name });
  const row = await c.env.DB.prepare("SELECT deleted_at FROM users WHERE id=?").bind(claims.sub).first<{ deleted_at: string | null }>();
  if (row?.deleted_at) return c.json(errorEnvelope("unauthorised", "this account has been deleted", c.get("requestId")), 401);
  await next();
};

export const account = new Hono<AppBindings>()
  .use("*", requireCustomer, activeCustomer)
  .get("/", async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to continue", c.get("requestId")), 401);
    const profile = await c.env.DB.prepare(
      "SELECT email, full_name, mobile, language, marketing_consent, email_verified_at, deletion_requested_at FROM users WHERE id=?",
    )
      .bind(claims.sub)
      .first<{
        email: string;
        full_name: string | null;
        mobile: string | null;
        language: string;
        marketing_consent: number;
        email_verified_at: string | null;
        deletion_requested_at: string | null;
      }>();
    const addresses = await c.env.DB.prepare(
      "SELECT id, label, line1, suburb, town, province, postal_code FROM addresses WHERE user_id=? ORDER BY rowid DESC",
    )
      .bind(claims.sub)
      .all();
    const counts = await c.env.DB.prepare(
      "SELECT (SELECT COUNT(*) FROM orders WHERE user_id=?) AS orders, (SELECT COUNT(*) FROM notifications WHERE user_id=?) AS notifications",
    )
      .bind(claims.sub, claims.sub)
      .first<{ orders: number; notifications: number }>();
    return c.json({
      profile: profile
        ? {
            email: profile.email,
            fullName: profile.full_name,
            mobile: profile.mobile,
            language: profile.language,
            marketing: profile.marketing_consent === 1,
            emailVerifiedAt: profile.email_verified_at,
            deletionRequestedAt: profile.deletion_requested_at,
          }
        : null,
      addresses: addresses.results,
      counts: { orders: Number(counts?.orders ?? 0), notifications: Number(counts?.notifications ?? 0) },
    });
  })
  .patch("/", async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to continue", c.get("requestId")), 401);
    const body = (await c.req.json().catch(() => null)) as ProfileBody | null;
    if (!body) return c.json(errorEnvelope("invalid_request", "body required", c.get("requestId")), 400);
    if (body.language !== undefined && !["en", "zu", "af"].includes(body.language)) {
      return c.json(errorEnvelope("invalid_request", "language must be en, zu or af", c.get("requestId")), 400);
    }
    if (body.marketing !== undefined && typeof body.marketing !== "boolean") {
      return c.json(errorEnvelope("invalid_request", "marketing must be a boolean", c.get("requestId")), 400);
    }
    const at = nowIso();
    await c.env.DB.prepare(
      "UPDATE users SET full_name=COALESCE(?,full_name), mobile=?, language=COALESCE(?,language), marketing_consent=COALESCE(?,marketing_consent) WHERE id=?",
    )
      .bind(
        clean(body.fullName, 80),
        clean(body.mobile, 30),
        body.language ?? null,
        body.marketing === undefined ? null : body.marketing ? 1 : 0,
        claims.sub,
      )
      .run();
    await audit(c.env.DB, {
      actorId: claims.sub,
      actorRole: "customer",
      action: "account.profile_updated",
      entity: "user",
      entityId: claims.sub,
      detail: { at },
    });
    return c.json({ ok: true, updatedAt: at });
  })
  .post("/addresses", async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to continue", c.get("requestId")), 401);
    const body = (await c.req.json().catch(() => null)) as ({ label?: string } & Record<string, unknown>) | null;
    const parsed = parse(addressSchema, body);
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const id = newId("addr");
    await c.env.DB.prepare(
      "INSERT INTO addresses (id, user_id, label, line1, suburb, town, province, postal_code) VALUES (?,?,?,?,?,?,?,?)",
    )
      .bind(
        id,
        claims.sub,
        clean(body?.label, 40),
        parsed.value.line1,
        parsed.value.suburb ?? null,
        parsed.value.town,
        parsed.value.province,
        parsed.value.postalCode ?? null,
      )
      .run();
    return c.json({ id }, 201);
  })
  .patch("/addresses/:id", async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to continue", c.get("requestId")), 401);
    const body = (await c.req.json().catch(() => null)) as ({ label?: string } & Record<string, unknown>) | null;
    const parsed = parse(addressSchema, body);
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const result = await c.env.DB.prepare(
      "UPDATE addresses SET label=?, line1=?, suburb=?, town=?, province=?, postal_code=? WHERE id=? AND user_id=?",
    )
      .bind(
        clean(body?.label, 40),
        parsed.value.line1,
        parsed.value.suburb ?? null,
        parsed.value.town,
        parsed.value.province,
        parsed.value.postalCode ?? null,
        c.req.param("id"),
        claims.sub,
      )
      .run();
    if (Number(result.meta.changes ?? 0) === 0) {
      return c.json(errorEnvelope("not_found", "address not found", c.get("requestId")), 404);
    }
    return c.json({ ok: true });
  })
  .delete("/addresses/:id", async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to continue", c.get("requestId")), 401);
    const result = await c.env.DB.prepare("DELETE FROM addresses WHERE id=? AND user_id=?").bind(c.req.param("id"), claims.sub).run();
    if (Number(result.meta.changes ?? 0) === 0) {
      return c.json(errorEnvelope("not_found", "address not found", c.get("requestId")), 404);
    }
    return c.json({ ok: true });
  })
  .get("/sessions", async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to continue", c.get("requestId")), 401);
    const rows = await c.env.DB.prepare(
      "SELECT id, method, user_agent, created_at, last_seen_at, revoked_at FROM auth_sessions WHERE user_id=? ORDER BY last_seen_at DESC LIMIT 20",
    )
      .bind(claims.sub)
      .all();
    return c.json({ sessions: rows.results });
  })
  .post("/sessions", async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to continue", c.get("requestId")), 401);
    const body = (await c.req.json().catch(() => ({}))) as { method?: string };
    const id = newId("sess");
    const at = nowIso();
    await c.env.DB.prepare("INSERT INTO auth_sessions (id, user_id, method, user_agent, created_at, last_seen_at) VALUES (?,?,?,?,?,?)")
      .bind(id, claims.sub, body.method === "staff_totp" ? "staff_totp" : "email", clean(c.req.header("user-agent"), 160), at, at)
      .run();
    return c.json({ id }, 201);
  })
  .post("/sessions/revoke-all", async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to continue", c.get("requestId")), 401);
    const at = nowIso();
    await c.env.DB.batch([
      c.env.DB.prepare("UPDATE users SET sessions_revoked_at=? WHERE id=?").bind(at, claims.sub),
      c.env.DB.prepare("UPDATE auth_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL").bind(at, claims.sub),
    ]);
    await audit(c.env.DB, {
      actorId: claims.sub,
      actorRole: "customer",
      action: "auth.sessions_revoked",
      entity: "user",
      entityId: claims.sub,
      detail: { revokedAt: at },
    });
    return c.json({ revokedAt: at });
  })
  .get("/export", async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to continue", c.get("requestId")), 401);
    const user = await c.env.DB.prepare(
      "SELECT email, full_name, mobile, language, marketing_consent, email_verified_at, created_at FROM users WHERE id=?",
    )
      .bind(claims.sub)
      .first();
    const addresses = await c.env.DB.prepare("SELECT * FROM addresses WHERE user_id=?").bind(claims.sub).all();
    const orders = await c.env.DB.prepare(
      "SELECT o.id, o.order_ref, o.state, o.total_cents, o.delivery_method, o.created_at, o.updated_at, l.state AS loan_state, l.loan_ref FROM orders o LEFT JOIN loans l ON l.order_id=o.id WHERE o.user_id=? ORDER BY o.created_at DESC",
    )
      .bind(claims.sub)
      .all<{
        id: string;
        order_ref: string;
        state: string;
        total_cents: number;
        delivery_method: string;
        created_at: string;
        updated_at: string;
        loan_state: string | null;
        loan_ref: string | null;
      }>();
    const lines = await c.env.DB.prepare(
      "SELECT o.order_ref, ql.description, ql.quantity, ql.unit_price_cents, ql.line_cents FROM quote_lines ql JOIN orders o ON o.quote_id=ql.quote_id WHERE o.user_id=? ORDER BY o.created_at DESC",
    )
      .bind(claims.sub)
      .all();
    const notifications = await c.env.DB.prepare(
      "SELECT kind, title, body, created_at, read_at FROM notifications WHERE user_id=? ORDER BY created_at DESC",
    )
      .bind(claims.sub)
      .all();
    const consents = await c.env.DB.prepare(
      "SELECT analytics, marketing, source, created_at FROM consent_events WHERE user_id=? ORDER BY created_at DESC",
    )
      .bind(claims.sub)
      .all();
    const alerts = await c.env.DB.prepare(
      "SELECT product_id, target_price_cents, status, created_at, last_notified_at FROM price_alerts WHERE user_id=? ORDER BY created_at DESC",
    )
      .bind(claims.sub)
      .all();
    const requests = await c.env.DB.prepare(
      "SELECT kind, status, reference, created_at, completed_at FROM account_requests WHERE user_id=? ORDER BY created_at DESC",
    )
      .bind(claims.sub)
      .all();
    const ref = reference("EXP");
    const at = nowIso();
    await c.env.DB.prepare(
      "INSERT INTO account_requests (id, user_id, kind, status, reference, detail_json, created_at, completed_at) VALUES (?,?,'export','completed',?,'{}',?,?)",
    )
      .bind(newId("areq"), claims.sub, ref, at, at)
      .run();
    await audit(c.env.DB, {
      actorId: claims.sub,
      actorRole: "customer",
      action: "account.data_exported",
      entity: "user",
      entityId: claims.sub,
      detail: { reference: ref },
    });
    return c.json({
      reference: ref,
      exportedAt: at,
      profile: user,
      addresses: addresses.results,
      orders: orders.results.map((order) => ({
        ...order,
        lines: lines.results.filter((line) => (line as { order_ref: string }).order_ref === order.order_ref),
      })),
      notifications: notifications.results,
      priceAlerts: alerts.results,
      consents: consents.results,
      requests: requests.results,
    });
  })
  .post("/delete", async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to continue", c.get("requestId")), 401);
    const ref = reference("DEL");
    const at = nowIso();
    await c.env.DB.batch([
      c.env.DB.prepare(
        "INSERT INTO account_requests (id, user_id, kind, status, reference, detail_json, created_at, completed_at) VALUES (?,?,'delete','completed',?,'{}',?,?)",
      ).bind(newId("areq"), claims.sub, ref, at, at),
      c.env.DB.prepare("UPDATE users SET deleted_at=?, deletion_requested_at=?, full_name=NULL, mobile=NULL, email=? WHERE id=?").bind(
        at,
        at,
        `deleted+${claims.sub}@invalid.local`,
        claims.sub,
      ),
      c.env.DB.prepare("UPDATE orders SET delivery_address_id=NULL WHERE user_id=?").bind(claims.sub),
      c.env.DB.prepare("DELETE FROM addresses WHERE user_id=?").bind(claims.sub),
      c.env.DB.prepare("DELETE FROM price_alerts WHERE user_id=?").bind(claims.sub),
      c.env.DB.prepare("DELETE FROM notifications WHERE user_id=?").bind(claims.sub),
      c.env.DB.prepare("UPDATE auth_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL").bind(at, claims.sub),
    ]);
    await audit(c.env.DB, {
      actorId: claims.sub,
      actorRole: "customer",
      action: "account.data_deleted",
      entity: "user",
      entityId: claims.sub,
      detail: { reference: ref },
    });
    return c.json({ reference: ref, deletedAt: at });
  });
