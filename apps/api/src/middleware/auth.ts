import { type Action, can, type Role } from "@csms/domain";
import { errorEnvelope } from "@csms/shared";
import { bearerToken, type SessionClaims, verifySession } from "@csms/shared/auth";
import type { MiddlewareHandler } from "hono";
import type { AppBindings } from "../env.ts";

/** Verify the signed session once per request; absence is not an error. */
export const attachSession: MiddlewareHandler<AppBindings> = async (c, next) => {
  const token = bearerToken(c.req.header("authorization"));
  const secret = c.env.SESSION_SECRET ?? (c.env.ENVIRONMENT === "production" ? undefined : "dev-only-change-me");
  if (token && secret) {
    const result = await verifySession(token, secret);
    if (result.ok) {
      if (result.claims.role === "customer") {
        const row = await c.env.DB.prepare("SELECT deleted_at, sessions_revoked_at FROM users WHERE id=?")
          .bind(result.claims.sub)
          .first<{ deleted_at: string | null; sessions_revoked_at: string | null }>();
        const issuedAt = (result.claims.iat ?? 0) * 1000;
        if (row?.deleted_at) return next();
        if (row?.sessions_revoked_at && issuedAt <= Date.parse(row.sessions_revoked_at)) return next();
      }
      c.set("claims", result.claims);
    }
  }
  await next();
};

const deny = (c: Parameters<MiddlewareHandler<AppBindings>>[0], code: "unauthorised" | "forbidden", message: string) =>
  c.json(errorEnvelope(code, message, c.get("requestId")), code === "unauthorised" ? 401 : 403);

const staffClaims = (claims: SessionClaims | undefined): (SessionClaims & { role: Role }) | null => {
  if (!claims || claims.role === "customer") return null;
  if (!claims.amr?.includes("totp")) return null;
  return claims as SessionClaims & { role: Role };
};

export const requireCustomer: MiddlewareHandler<AppBindings> = async (c, next) => {
  const claims = c.get("claims");
  if (!claims) return deny(c, "unauthorised", "sign in to continue");
  if (claims.role !== "customer") return deny(c, "forbidden", "customer session required");
  await next();
};

/** Staff-only routes. The console host is also gated by Cloudflare Access (decision D13). */
export const requireStaff: MiddlewareHandler<AppBindings> = async (c, next) => {
  if (!staffClaims(c.get("claims"))) return deny(c, "unauthorised", "staff session with 2FA required");
  await next();
};

export const requireAction =
  (action: Action): MiddlewareHandler<AppBindings> =>
  async (c, next) => {
    const claims = staffClaims(c.get("claims"));
    if (!claims) return deny(c, "unauthorised", "staff session required");
    if (!can(claims.role, action)) return deny(c, "forbidden", `role ${claims.role} cannot ${action}`);
    await next();
  };

export const requireManagement: MiddlewareHandler<AppBindings> = async (c, next) => {
  const claims = staffClaims(c.get("claims"));
  if (!claims) return deny(c, "unauthorised", "staff session required");
  if (claims.role !== "mgmt") return deny(c, "forbidden", "management only");
  await next();
};

export const actor = (c: Parameters<MiddlewareHandler<AppBindings>>[0]): { id: string | null; role: string | null } => {
  const claims = c.get("claims");
  return { id: claims?.sub ?? null, role: claims?.role ?? null };
};
