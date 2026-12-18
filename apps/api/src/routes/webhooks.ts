import { Hono } from "hono";
import type { AppBindings } from "../env.ts";

/**
 * Nedbank webhooks are not confirmed (decision D17). We accept and acknowledge, but the polling
 * reconciler remains the source of truth until the contract is signed.
 */
export const webhooks = new Hono<AppBindings>().post("/lender", (c) =>
  c.json({ accepted: true, note: "polling reconciliation remains authoritative" }, 202),
);
