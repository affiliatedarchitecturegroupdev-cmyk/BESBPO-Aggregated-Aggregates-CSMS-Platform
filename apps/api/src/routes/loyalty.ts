import { errorEnvelope } from "@csms/shared";
import { type Context, Hono } from "hono";
import { upsertUser } from "../db.ts";
import type { AppBindings } from "../env.ts";
import { LoyaltyError, loyaltySummary, redeemPoints } from "../loyalty.ts";
import { requireCustomer } from "../middleware/auth.ts";

const loyaltyError = (c: Context<AppBindings>, error: unknown) => {
  if (error instanceof LoyaltyError) {
    const code: "invalid_request" | "not_found" | "conflict" =
      error.code === "insufficient_points" || error.code === "invalid_redemption"
        ? "invalid_request"
        : (error.code as "not_found" | "conflict");
    return c.json(errorEnvelope(code, error.message, c.get("requestId")), error.status);
  }
  throw error;
};

export const loyalty = new Hono<AppBindings>()
  .get("/", requireCustomer, async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to see rewards", c.get("requestId")), 401);
    await upsertUser(c.env.DB, {
      id: claims.sub,
      ...(claims.email ? { email: claims.email } : {}),
      ...(claims.name ? { name: claims.name } : {}),
    });
    return c.json(await loyaltySummary(c.env.DB, claims.sub));
  })
  .post("/redeem", requireCustomer, async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to redeem points", c.get("requestId")), 401);
    await upsertUser(c.env.DB, {
      id: claims.sub,
      ...(claims.email ? { email: claims.email } : {}),
      ...(claims.name ? { name: claims.name } : {}),
    });
    const body = (await c.req.json().catch(() => null)) as { points?: unknown } | null;
    const points = Number(body?.points);
    if (!Number.isInteger(points)) {
      return c.json(errorEnvelope("invalid_request", "points must be a whole number", c.get("requestId")), 400);
    }
    try {
      return c.json(await redeemPoints(c.env.DB, claims.sub, points), 201);
    } catch (error) {
      return loyaltyError(c, error);
    }
  })
  .get("/referrals/:code", async (c) => {
    const account = await c.env.DB.prepare("SELECT user_id FROM loyalty_accounts WHERE referral_code=?")
      .bind(c.req.param("code").trim().toUpperCase())
      .first<{ user_id: string }>();
    if (!account) return c.json(errorEnvelope("not_found", "referral code not found", c.get("requestId")), 404);
    return c.json({ valid: true, destinationPath: "/" });
  });
