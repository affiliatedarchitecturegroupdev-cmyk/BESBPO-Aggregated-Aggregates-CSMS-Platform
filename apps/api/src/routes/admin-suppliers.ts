import {
  errorEnvelope,
  parse,
  supplierApplicationReviewSchema,
  supplierBankVerificationSchema,
  supplierContentInputSchema,
  supplierContentReviewSchema,
  supplierPublicationSchema,
  supplierStatusUpdateSchema,
} from "@csms/shared";
import { localeFromLanguage } from "@csms/shared/emails";
import { Hono } from "hono";
import { queueEmail } from "../email.ts";
import type { AppBindings } from "../env.ts";
import { actor, requireAction, requireStaff } from "../middleware/auth.ts";
import {
  adminListSupplierApplications,
  adminListSuppliers,
  listSupplierContent,
  reviewSupplierApplication,
  reviewSupplierContent,
  SupplierError,
  setSupplierPublication,
  setSupplierStatus,
  submitSupplierContent,
  verifySupplierBank,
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
  .get("/supplier-applications", requireAction("view"), async (c) => c.json({ items: await adminListSupplierApplications(c.env.DB) }))
  .post("/supplier-applications/:id/bank-verification", requireAction("moderate"), async (c) => {
    const parsed = parse(supplierBankVerificationSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const who = actor(c);
    try {
      return c.json(
        await verifySupplierBank(
          c.env.DB,
          c.req.param("id"),
          parsed.value.decision,
          parsed.value.reference,
          parsed.value.note,
          who.id ?? "unknown",
        ),
      );
    } catch (error) {
      return failure(c, error);
    }
  })
  .post("/supplier-applications/:id/review", requireAction("moderate"), async (c) => {
    const parsed = parse(supplierApplicationReviewSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const who = actor(c);
    try {
      return c.json(
        await reviewSupplierApplication(c.env.DB, c.req.param("id"), parsed.value.decision, parsed.value.note, who.id ?? "unknown"),
      );
    } catch (error) {
      return failure(c, error);
    }
  })
  .post("/suppliers/:id/status", requireAction("moderate"), async (c) => {
    const parsed = parse(supplierStatusUpdateSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const who = actor(c);
    try {
      return c.json(await setSupplierStatus(c.env.DB, c.req.param("id"), parsed.value.status, who.id ?? "unknown"));
    } catch (error) {
      return failure(c, error);
    }
  })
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
      const content = await reviewSupplierContent(
        c.env.DB,
        c.req.param("id"),
        parsed.value.decision,
        parsed.value.note,
        who.id ?? "unknown",
      );
      const contact = await c.env.DB.prepare(
        "SELECT s.legal_name, s.order_contact FROM supplier_content sc JOIN suppliers s ON s.id=sc.supplier_id WHERE sc.id=?",
      )
        .bind(c.req.param("id"))
        .first<{ legal_name: string; order_contact: string | null }>();
      if (contact?.order_contact?.includes("@")) {
        await queueEmail(c.env, {
          to: contact.order_contact,
          template: "supplier_content_review",
          locale: localeFromLanguage(c.req.header("accept-language")),
          data: {
            name: contact.legal_name,
            supplier: contact.legal_name,
            outcome: parsed.value.decision === "approve" ? "approved" : "rejected",
            note: parsed.value.note ?? "",
          },
        }).catch(() => undefined);
      }
      return c.json(content);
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
