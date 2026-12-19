import { errorEnvelope, invoiceImportConfirmRequestSchema, invoiceImportRequestSchema, parse } from "@csms/shared";
import { type Context, Hono } from "hono";
import type { AppBindings } from "../env.ts";
import { confirmInvoiceImport, getInvoiceImport, InvoiceImportError, listInvoiceImports, readInvoice } from "../invoice-import.ts";
import { actor, requireAction, requireStaff } from "../middleware/auth.ts";

const failure = (c: Context<AppBindings>, error: unknown): Response => {
  if (error instanceof InvoiceImportError) {
    return c.json(errorEnvelope(error.code, error.message, c.get("requestId")), error.status);
  }
  if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) {
    return c.json(errorEnvelope("conflict", "This invoice has already been confirmed.", c.get("requestId")), 409);
  }
  throw error;
};

export const invoiceImports = new Hono<AppBindings>()
  .use("*", requireStaff)
  .post("/", requireAction("invoice"), async (c) => {
    const parsed = parse(invoiceImportRequestSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const who = actor(c);
    try {
      const created = await readInvoice(c.env.DB, parsed.value, who.id ?? "staff", who.role ?? "staff");
      return c.json(created, 201);
    } catch (error) {
      return failure(c, error);
    }
  })
  .get("/", requireAction("view"), async (c) => {
    return c.json({ items: await listInvoiceImports(c.env.DB) });
  })
  .get("/:id", requireAction("view"), async (c) => {
    const found = await getInvoiceImport(c.env.DB, c.req.param("id"));
    if (!found) return c.json(errorEnvelope("not_found", "invoice import not found", c.get("requestId")), 404);
    return c.json(found);
  })
  .post("/:id/confirm", requireAction("invoice"), async (c) => {
    const parsed = parse(invoiceImportConfirmRequestSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const who = actor(c);
    try {
      const confirmed = await confirmInvoiceImport(c.env.DB, c.req.param("id"), parsed.value, who.id ?? "staff", who.role ?? "staff");
      return c.json(confirmed, 201);
    } catch (error) {
      return failure(c, error);
    }
  });
