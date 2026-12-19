import { errorEnvelope, parse, supplierContentInputSchema, supplierContentReviewSchema, supplierPublicationSchema } from "@csms/shared";
import { Hono } from "hono";
import type { AppBindings } from "../env.ts";
import { actor, requireAction, requireStaff } from "../middleware/auth.ts";
import {
  adminListSuppliers,
  listSupplierContent,
  reviewSupplierContent,
  SupplierError,
  setSupplierPublication,
  submitSupplierContent,
} from "../suppliers.ts";

const failure = (c: Parameters<typeof actor>[0], error: unknown) => {
  if (error instanceof SupplierError) {
    return c.json(errorEnvelope(error.code, error.message, c.get("requestId")), error.status);
  }
  throw error;
};

export const adminSuppliers = new Hono<AppBindings>()
  .use("*", requireStaff)
  .get("/suppliers", requireAction("view"), async (c) => c.json({ items: await adminListSuppliers(c.env.DB) }))
  .get("/supplier-content", requireAction("view"), async (c) => {
    const value = c.req.query("status");
    const status = value === "pending" || value === "approved" || value === "rejected" ? value : null;
    return c.json({ items: await listSupplierContent(c.env.DB, status) });
  })
  .post("/suppliers/:id/content", requireAction("note"), async (c) => {
    const parsed = parse(supplierContentInputSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const who = actor(c);
    try {
      return c.json(await submitSupplierContent(c.env.DB, c.req.param("id"), parsed.value, who.id ?? "unknown"), 201);
    } catch (error) {
      return failure(c, error);
    }
  })
  .post("/supplier-content/:id/review", requireAction("moderate"), async (c) => {
    const parsed = parse(supplierContentReviewSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const who = actor(c);
    try {
      return c.json(
        await reviewSupplierContent(c.env.DB, c.req.param("id"), parsed.value.decision, parsed.value.note, who.id ?? "unknown"),
      );
    } catch (error) {
      return failure(c, error);
    }
  })
  .post("/suppliers/:id/publication", requireAction("moderate"), async (c) => {
    const parsed = parse(supplierPublicationSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const who = actor(c);
    try {
      return c.json(await setSupplierPublication(c.env.DB, c.req.param("id"), parsed.value.status, who.id ?? "unknown"));
    } catch (error) {
      return failure(c, error);
    }
  });
