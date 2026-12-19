import { errorEnvelope } from "@csms/shared";
import { Hono } from "hono";
import type { AppBindings } from "../env.ts";
import { listNotifications, markAllNotificationsRead, markNotificationRead, unreadNotificationCount } from "../notifications.ts";

export const notifications = new Hono<AppBindings>()
  .get("/", async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to see notifications", c.get("requestId")), 401);
    const [items, unread] = await Promise.all([
      listNotifications(c.env, claims.sub, Number(c.req.query("limit") ?? 50)),
      unreadNotificationCount(c.env, claims.sub),
    ]);
    return c.json({ items, unread });
  })
  .post("/read-all", async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to change notifications", c.get("requestId")), 401);
    return c.json({ updated: await markAllNotificationsRead(c.env, claims.sub) });
  })
  .post("/:id/read", async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to change notifications", c.get("requestId")), 401);
    const updated = await markNotificationRead(c.env, claims.sub, c.req.param("id"));
    if (!updated) return c.json(errorEnvelope("not_found", "notification not found", c.get("requestId")), 404);
    return c.json({ ok: true });
  });
