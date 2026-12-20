import { errorEnvelope, parse, supplierAgreementSignSchema, supplierApplicationInputSchema, supplierBankDetailsSchema } from "@csms/shared";
import { type Context, Hono } from "hono";
import type { AppBindings } from "../env.ts";
import {
  createSupplierApplication,
  getPublishedSupplier,
  getSupplierApplication,
  listPublishedSuppliers,
  SupplierError,
  signSupplierAgreement,
  submitSupplierBank,
} from "../suppliers.ts";

const fail = (c: Context<AppBindings>, error: unknown) => {
  if (error instanceof SupplierError) {
    return c.json(errorEnvelope(error.code, error.message, c.get("requestId")), error.status);
  }
  throw error;
};

export const suppliers = new Hono<AppBindings>()
  .get("/", async (c) => c.json({ items: await listPublishedSuppliers(c.env.DB) }))
  .post("/applications", async (c) => {
    const parsed = parse(supplierApplicationInputSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const { application, token } = await createSupplierApplication(c.env.DB, parsed.value);
    const web = c.env.PUBLIC_WEB_URL ?? new URL(c.req.url).origin;
    return c.json(
      {
        id: application.id,
        status: application.status,
        token,
        onboardingUrl: `${web}/suppliers/onboarding/${token}`,
      },
      201,
    );
  })
  .get("/applications/:token", async (c) => {
    try {
      return c.json(await getSupplierApplication(c.env.DB, c.req.param("token")));
    } catch (error) {
      return fail(c, error);
    }
  })
  .post("/applications/:token/agreement", async (c) => {
    const parsed = parse(supplierAgreementSignSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    try {
      const application = await signSupplierAgreement(c.env.DB, c.req.param("token"), parsed.value, {
        ip: c.req.header("cf-connecting-ip") ?? c.req.header("x-forwarded-for") ?? "unknown",
        userAgent: c.req.header("user-agent") ?? "unknown",
      });
      return c.json(application);
    } catch (error) {
      return fail(c, error);
    }
  })
  .post("/applications/:token/bank", async (c) => {
    const parsed = parse(supplierBankDetailsSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    try {
      return c.json(await submitSupplierBank(c.env.DB, c.req.param("token"), parsed.value));
    } catch (error) {
      return fail(c, error);
    }
  })
  .get("/:slug", async (c) => {
    const page = await getPublishedSupplier(c.env.DB, c.req.param("slug").toLowerCase());
    if (!page) return c.json(errorEnvelope("not_found", "supplier not found", c.get("requestId")), 404);
    return c.json(page);
  });
