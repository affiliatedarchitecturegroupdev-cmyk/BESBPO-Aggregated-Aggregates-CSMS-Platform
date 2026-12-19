import { authEmailStartSchema, authEmailVerifySchema, errorEnvelope, parse } from "@csms/shared";
import { customerIdForEmail } from "@csms/shared/auth";
import { localeFromLanguage } from "@csms/shared/emails";
import { Hono } from "hono";
import { audit, newId, nowIso } from "../db.ts";
import { queueEmail } from "../email.ts";
import type { AppBindings } from "../env.ts";

const encoder = new TextEncoder();
const VERIFY_TTL_MS = 15 * 60 * 1000;

const base64Url = (bytes: Uint8Array): string => {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

const token = (): string => base64Url(crypto.getRandomValues(new Uint8Array(32)));

const tokenHash = async (value: string): Promise<string> => {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
};

export const auth = new Hono<AppBindings>()
  .post("/email/start", async (c) => {
    const parsed = parse(authEmailStartSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const email = parsed.value.email.trim().toLowerCase();
    const raw = token();
    const expiresAt = new Date(Date.now() + VERIFY_TTL_MS).toISOString();
    await c.env.DB.prepare(
      "INSERT INTO email_verifications (id, email, token_hash, purpose, expires_at, created_at) VALUES (?,?,?,'verify',?,?)",
    )
      .bind(newId("ev"), email, await tokenHash(raw), expiresAt, nowIso())
      .run();
    const web = c.env.PUBLIC_WEB_URL ?? new URL(c.req.url).origin;
    await queueEmail(c.env, {
      to: email,
      template: "verify_email",
      locale: localeFromLanguage(c.req.header("accept-language")),
      data: { name: email.split("@")[0], url: `${web}/account/verify?token=${raw}`, expiresMinutes: 15 },
    }).catch(() => undefined);
    return c.json({
      ok: true,
      expiresAt,
      ...(c.env.ENVIRONMENT === "production" ? {} : { devToken: raw }),
    });
  })
  .post("/email/verify", async (c) => {
    const parsed = parse(authEmailVerifySchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const hash = await tokenHash(parsed.value.token);
    const row = await c.env.DB.prepare("SELECT id, email, expires_at, consumed_at FROM email_verifications WHERE token_hash=?")
      .bind(hash)
      .first<{ id: string; email: string; expires_at: string; consumed_at: string | null }>();
    if (!row || row.consumed_at || row.expires_at <= nowIso()) {
      return c.json(errorEnvelope("invalid_request", "verification link is invalid or expired", c.get("requestId")), 400);
    }
    const at = nowIso();
    const consumed = await c.env.DB.prepare("UPDATE email_verifications SET consumed_at=? WHERE id=? AND consumed_at IS NULL")
      .bind(at, row.id)
      .run();
    if (Number(consumed.meta.changes ?? 0) === 0) {
      return c.json(errorEnvelope("invalid_request", "verification link has already been used", c.get("requestId")), 400);
    }
    const existing = await c.env.DB.prepare("SELECT id FROM users WHERE lower(email)=lower(?)").bind(row.email).first<{ id: string }>();
    const userId = existing?.id ?? (await customerIdForEmail(row.email));
    if (existing) {
      await c.env.DB.prepare("UPDATE users SET email_verified_at=COALESCE(email_verified_at,?) WHERE id=?").bind(at, userId).run();
    } else {
      await c.env.DB.prepare("INSERT INTO users (id, auth_id, email, email_verified_at, created_at) VALUES (?,?,?,?,?)")
        .bind(userId, userId, row.email, at, at)
        .run();
    }
    await audit(c.env.DB, {
      actorId: null,
      actorRole: "system",
      action: "auth.email_verified",
      entity: "user",
      entityId: userId,
      detail: { email: row.email },
    });
    if (!existing) {
      const web = c.env.PUBLIC_WEB_URL ?? new URL(c.req.url).origin;
      await queueEmail(c.env, {
        to: row.email,
        template: "welcome",
        locale: localeFromLanguage(c.req.header("accept-language")),
        data: { name: row.email.split("@")[0], url: `${web}/projects` },
      }).catch(() => undefined);
    }
    return c.json({ email: row.email, verified: true });
  });
