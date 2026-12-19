import { errorEnvelope } from "@csms/shared";
import { Hono } from "hono";
import type { AppBindings } from "../env.ts";
import { getPublishedSupplier, listPublishedSuppliers } from "../suppliers.ts";

export const suppliers = new Hono<AppBindings>()
  .get("/", async (c) => c.json({ items: await listPublishedSuppliers(c.env.DB) }))
  .get("/:slug", async (c) => {
    const page = await getPublishedSupplier(c.env.DB, c.req.param("slug").toLowerCase());
    if (!page) return c.json(errorEnvelope("not_found", "supplier not found", c.get("requestId")), 404);
    return c.json(page);
  });
