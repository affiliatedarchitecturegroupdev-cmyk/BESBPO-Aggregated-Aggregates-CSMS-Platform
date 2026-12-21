import { LenderError } from "@csms/lender-port";
import { errorEnvelope } from "@csms/shared";
import type { ErrorHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import type { AppBindings } from "../env.ts";

const lenderStatus = (type: LenderError["type"]): 401 | 409 | 429 | 502 => {
  if (type === "unauthorised") return 401;
  if (type === "rate_limited") return 429;
  if (type === "declined") return 409;
  return 502;
};

/** One error envelope, a reference code, never a stack trace or SQL text. */
export const errorHandler: ErrorHandler<AppBindings> = (err, c) => {
  const reference = c.get("requestId");
  if (err instanceof HTTPException) {
    return c.json(errorEnvelope("invalid_request", err.message, reference), err.status);
  }
  if (err instanceof LenderError) {
    console.error(JSON.stringify({ level: "error", requestId: reference, code: "lender_error", lenderType: err.type }));
    const code = err.type === "declined" ? "credit_declined" : "lender_unavailable";
    return c.json(errorEnvelope(code, err.message, reference), lenderStatus(err.type));
  }
  if (c.env.ENVIRONMENT !== "production") console.error(err);
  console.error(JSON.stringify({ level: "error", requestId: reference, code: "internal_error", name: err.name }));
  return c.json(errorEnvelope("internal_error", undefined, reference), 500);
};
