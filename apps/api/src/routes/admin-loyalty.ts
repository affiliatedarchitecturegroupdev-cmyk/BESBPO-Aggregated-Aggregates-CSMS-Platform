import { errorEnvelope } from "@csms/shared";
import { type Context, Hono } from "hono";
import type { AppBindings } from "../env.ts";
import { adminLoyalty, issueCampaignVoucher, LoyaltyError, voidVoucher } from "../loyalty.ts";
import { requireAction, requireManagement } from "../middleware/auth.ts";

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

export const adminLoyaltyRoutes = new Hono<AppBindings>()
  .get("/loyalty", requireAction("view"), async (c) => c.json(await adminLoyalty(c.env.DB)))
  .post("/loyalty/vouchers", requireManagement, async (c) => {
    const body = (await c.req.json().catch(() => null)) as {
      email?: unknown;
      valueCents?: unknown;
      minSpendCents?: unknown;
      expiresAt?: unknown;
      kind?: unknown;
    } | null;
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase().slice(0, 160) : "";
    const valueCents = Number(body?.valueCents);
    const minSpendCents = Number(body?.minSpendCents ?? 0);
    const expiresAt = typeof body?.expiresAt === "string" ? body.expiresAt : "";
    const kind = body?.kind === "creator" || body?.kind === "referral" ? body.kind : "campaign";
    if (
      !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ||
      !Number.isInteger(valueCents) ||
      valueCents <= 0 ||
      valueCents > 500_000 ||
      !Number.isInteger(minSpendCents) ||
      minSpendCents < 0 ||
      !expiresAt ||
      Number.isNaN(Date.parse(expiresAt)) ||
      Date.parse(expiresAt) <= Date.now()
    ) {
      return c.json(
        errorEnvelope("invalid_request", "a valid customer email, value, minimum spend and future expiry are required", c.get("requestId")),
        400,
      );
    }
    try {
      return c.json(await issueCampaignVoucher(c.env.DB, { email, valueCents, minSpendCents, expiresAt, kind }), 201);
    } catch (error) {
      return loyaltyError(c, error);
    }
  })
  .post("/loyalty/vouchers/:id/void", requireManagement, async (c) => {
    try {
      await voidVoucher(c.env.DB, c.req.param("id"));
      return c.json({ ok: true });
    } catch (error) {
      return loyaltyError(c, error);
    }
  });
