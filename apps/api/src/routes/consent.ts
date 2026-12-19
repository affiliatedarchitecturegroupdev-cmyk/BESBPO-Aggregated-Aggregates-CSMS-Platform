import { errorEnvelope } from "@csms/shared";
import { Hono } from "hono";
import { newId, nowIso, upsertUser } from "../db.ts";
import type { AppBindings } from "../env.ts";

interface ConsentBody {
  analytics?: boolean;
  marketing?: boolean;
  source?: string;
}

export const consent = new Hono<AppBindings>()
  .get("/", async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to read saved consent", c.get("requestId")), 401);
    await upsertUser(c.env.DB, { id: claims.sub, email: claims.email, name: claims.name });
    const row = await c.env.DB.prepare(
      "SELECT analytics, marketing, source, created_at FROM consent_events WHERE user_id=? ORDER BY created_at DESC LIMIT 1",
    )
      .bind(claims.sub)
      .first<{ analytics: number; marketing: number; source: string; created_at: string }>();
    return c.json({
      analytics: row?.analytics === 1,
      marketing: row?.marketing === 1,
      source: row?.source ?? null,
      updatedAt: row?.created_at ?? null,
    });
  })
  .post("/", async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to save consent", c.get("requestId")), 401);
    await upsertUser(c.env.DB, { id: claims.sub, email: claims.email, name: claims.name });
    const body = (await c.req.json().catch(() => null)) as ConsentBody | null;
    if (!body || typeof body.analytics !== "boolean" || typeof body.marketing !== "boolean") {
      return c.json(errorEnvelope("invalid_request", "analytics and marketing must be booleans", c.get("requestId")), 400);
    }
    const at = nowIso();
    await c.env.DB.prepare("UPDATE users SET marketing_consent=? WHERE id=?")
      .bind(body.marketing ? 1 : 0, claims.sub)
      .run();
    await c.env.DB.prepare("INSERT INTO consent_events (id, user_id, analytics, marketing, source, created_at) VALUES (?,?,?,?,?,?)")
      .bind(newId("cns"), claims.sub, body.analytics ? 1 : 0, body.marketing ? 1 : 0, (body.source ?? "preferences").slice(0, 40), at)
      .run();
    return c.json({ analytics: body.analytics, marketing: body.marketing, updatedAt: at });
  });
