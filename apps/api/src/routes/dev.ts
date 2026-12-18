import type { MockScenario } from "@csms/lender-port";
import { errorEnvelope } from "@csms/shared";
import { Hono } from "hono";
import type { AppBindings } from "../env.ts";
import { setMockScenario } from "../lender.ts";

const scenarios: MockScenario[] = ["approve", "no_record", "blocked", "decline", "timeout_after_accept", "duplicate_accept"];

export const dev = new Hono<AppBindings>().post("/lender-scenario", async (c) => {
  if (c.env.ENVIRONMENT === "production" || (c.env.LENDER ?? "mock") !== "mock") {
    return c.json(errorEnvelope("not_found", "not found", c.get("requestId")), 404);
  }
  const body = (await c.req.json().catch(() => null)) as { scenario?: string } | null;
  if (!body?.scenario || !scenarios.includes(body.scenario as MockScenario)) {
    return c.json(errorEnvelope("invalid_request", `scenario must be one of ${scenarios.join(", ")}`, c.get("requestId")), 400);
  }
  if (!setMockScenario(c.env, body.scenario as MockScenario)) {
    return c.json(errorEnvelope("not_found", "not found", c.get("requestId")), 404);
  }
  return c.json({ scenario: body.scenario });
});
