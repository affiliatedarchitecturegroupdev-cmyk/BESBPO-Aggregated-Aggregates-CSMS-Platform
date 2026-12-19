import { creatorPayoutPaySchema, creatorPayoutPrepareSchema, creatorStatusWriteSchema, errorEnvelope, parse } from "@csms/shared";
import { Hono } from "hono";
import { adminEarnings, adminListCreators, CreatorError, confirmEarning, setCreatorStatus } from "../creators.ts";
import type { AppBindings } from "../env.ts";
import { actor, requireAction, requireStaff } from "../middleware/auth.ts";
import { approvePayout, listPayouts, payoutBankDetails, payPayout, preparePayout, verifyBankAccount } from "../payouts.ts";

const failure = (
  c: { json: (body: unknown, status: 400 | 403 | 404 | 409) => Response; get: (key: "requestId") => string },
  error: unknown,
): Response => {
  if (error instanceof CreatorError) return c.json(errorEnvelope(error.code, error.message, c.get("requestId")), error.status);
  throw error;
};

export const adminCreators = new Hono<AppBindings>()
  .use("*", requireStaff)
  .get("/creators", requireAction("view"), async (c) => c.json({ items: await adminListCreators(c.env.DB) }))
  .get("/earnings", requireAction("view"), async (c) => {
    const status = c.req.query("status");
    const allowed = status === "confirmed" || status === "paid" ? status : "pending";
    return c.json({ items: await adminEarnings(c.env.DB, allowed) });
  })
  .post("/creators/:id/status", requireAction("moderate"), async (c) => {
    const parsed = parse(creatorStatusWriteSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    if (parsed.value.status === "pending") {
      return c.json(errorEnvelope("invalid_request", "creators can only be activated or suspended here", c.get("requestId")), 400);
    }
    const who = actor(c);
    try {
      await setCreatorStatus(c.env.DB, who.id, who.role, c.req.param("id"), parsed.value.status);
      return c.json({ ok: true, status: parsed.value.status });
    } catch (error) {
      return failure(c, error);
    }
  })
  .get("/payouts", requireAction("view"), async (c) => {
    return c.json({ items: await listPayouts(c.env.DB, c.req.query("status")) });
  })
  .post("/payouts/prepare", requireAction("prepareeft"), async (c) => {
    const parsed = parse(creatorPayoutPrepareSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const who = actor(c);
    try {
      return c.json(await preparePayout(c.env.DB, who.id, who.role, parsed.value), 201);
    } catch (error) {
      return failure(c, error);
    }
  })
  .post("/payouts/:id/approve", requireAction("approveeft"), async (c) => {
    const who = actor(c);
    try {
      await approvePayout(c.env.DB, who.id, who.role, c.req.param("id"));
      return c.json({ ok: true, status: "approved" });
    } catch (error) {
      return failure(c, error);
    }
  })
  .post("/payouts/:id/pay", requireAction("payprepare"), async (c) => {
    const parsed = parse(creatorPayoutPaySchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const who = actor(c);
    try {
      await payPayout(c.env.DB, who.id, who.role, c.req.param("id"), parsed.value.paymentReference);
      return c.json({ ok: true, status: "paid" });
    } catch (error) {
      return failure(c, error);
    }
  })
  .get("/payouts/:id/bank", requireAction("prepareeft"), async (c) => {
    const who = actor(c);
    const secret = c.env.PAYOUT_SECRET ?? c.env.SESSION_SECRET ?? (c.env.ENVIRONMENT === "production" ? "" : "dev-only-change-me");
    if (!secret) return c.json(errorEnvelope("internal_error", "payout encryption is not configured", c.get("requestId")), 400);
    try {
      return c.json(await payoutBankDetails(c.env.DB, who.id, who.role, c.req.param("id"), secret));
    } catch (error) {
      return failure(c, error);
    }
  })
  .post("/creators/:id/bank-account/verify", requireAction("prepareeft"), async (c) => {
    const who = actor(c);
    try {
      return c.json(await verifyBankAccount(c.env.DB, who.id, who.role, c.req.param("id")));
    } catch (error) {
      return failure(c, error);
    }
  })
  .post("/earnings/:id/confirm", requireAction("moderate"), async (c) => {
    const who = actor(c);
    try {
      await confirmEarning(c.env.DB, who.id, who.role, c.req.param("id"));
      return c.json({ ok: true, status: "confirmed" });
    } catch (error) {
      return failure(c, error);
    }
  });
