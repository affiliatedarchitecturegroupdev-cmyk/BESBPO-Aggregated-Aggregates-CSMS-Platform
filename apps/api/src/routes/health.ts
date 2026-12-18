import { Hono } from "hono";
import type { AppBindings } from "../env.ts";

export const health = new Hono<AppBindings>().get("/", async (c) => {
  let db = "down";
  try {
    await c.env.DB.prepare("SELECT 1").first();
    db = "ok";
  } catch {
    db = "down";
  }
  const body = { ok: db === "ok", service: "csms-api", version: "0.1.0", db, time: new Date().toISOString() };
  return c.json(body, db === "ok" ? 200 : 503);
});
