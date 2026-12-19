import { errorEnvelope } from "@csms/shared";
import { Hono } from "hono";
import { newId, nowIso, upsertUser } from "../db.ts";
import type { AppBindings } from "../env.ts";
import { requireCustomer } from "../middleware/auth.ts";

const clampInt = (value: unknown, min: number, max: number, fallback = 0): number => {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(Math.round(n), min), max);
};

export const works = new Hono<AppBindings>()
  .get("/", async (c) => {
    const claims = c.get("claims");
    const jobs = await c.env.DB.prepare(
      "SELECT id, user_id, title, town, budget_cents, state, accepted_bid_id, is_demo, created_at FROM small_works ORDER BY created_at DESC LIMIT 50",
    ).all<Record<string, unknown>>();
    const bids = await c.env.DB.prepare(
      "SELECT id, job_id, installer, amount_cents, days, created_at FROM small_work_bids ORDER BY created_at",
    ).all<Record<string, unknown>>();
    const byJob = new Map<string, Record<string, unknown>[]>();
    for (const bid of bids.results) {
      const list = byJob.get(String(bid.job_id)) ?? [];
      list.push(bid);
      byJob.set(String(bid.job_id), list);
    }
    return c.json({
      items: jobs.results.map((job) => ({
        id: job.id,
        title: job.title,
        town: job.town,
        budget_cents: job.budget_cents,
        state: job.state,
        accepted_bid_id: job.accepted_bid_id,
        is_demo: job.is_demo,
        created_at: job.created_at,
        canAward: Boolean(claims && claims.role === "customer" && claims.sub === job.user_id),
        bids: byJob.get(String(job.id)) ?? [],
      })),
    });
  })
  .post("/", requireCustomer, async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to post a job", c.get("requestId")), 401);
    const body = (await c.req.json().catch(() => null)) as { title?: unknown; town?: unknown; budgetCents?: unknown } | null;
    const title = typeof body?.title === "string" ? body.title.trim().slice(0, 120) : "";
    const town = typeof body?.town === "string" ? body.town.trim().slice(0, 80) : "";
    const budgetCents = clampInt(body?.budgetCents, 1, 10_000_000, 0);
    if (!title || !town || budgetCents <= 0)
      return c.json(errorEnvelope("invalid_request", "title, town and budgetCents are required", c.get("requestId")), 400);
    await upsertUser(c.env.DB, { id: claims.sub, ...(claims.email ? { email: claims.email } : {}) });
    const id = newId("work");
    await c.env.DB.prepare(
      "INSERT INTO small_works (id, user_id, title, town, budget_cents, state, is_demo, created_at) VALUES (?,?,?,?,?,?,?,?)",
    )
      .bind(id, claims.sub, title, town, budgetCents, "open", 0, nowIso())
      .run();
    return c.json({ id, title, town, budgetCents, state: "open" }, 201);
  })
  .post("/:id/bids", requireCustomer, async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to bid", c.get("requestId")), 401);
    const body = (await c.req.json().catch(() => null)) as { amountCents?: unknown; days?: unknown; installer?: unknown } | null;
    const amountCents = clampInt(body?.amountCents, 1, 10_000_000, 0);
    const days = clampInt(body?.days, 1, 365, 0);
    if (amountCents <= 0 || days <= 0)
      return c.json(errorEnvelope("invalid_request", "amountCents and days are required", c.get("requestId")), 400);
    const job = await c.env.DB.prepare("SELECT id, state FROM small_works WHERE id=?")
      .bind(c.req.param("id"))
      .first<{ id: string; state: string }>();
    if (!job) return c.json(errorEnvelope("not_found", "job not found", c.get("requestId")), 404);
    if (job.state !== "open") return c.json(errorEnvelope("conflict", "this job is not open for bids", c.get("requestId")), 409);
    const installer =
      typeof body?.installer === "string" && body.installer.trim() ? body.installer.trim().slice(0, 80) : (claims.email ?? "Installer");
    const id = newId("bid");
    await c.env.DB.prepare("INSERT INTO small_work_bids (id, job_id, installer, amount_cents, days, created_at) VALUES (?,?,?,?,?,?)")
      .bind(id, job.id, installer, amountCents, days, nowIso())
      .run();
    return c.json({ id, jobId: job.id, installer, amountCents, days }, 201);
  })
  .post("/:id/award", requireCustomer, async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to award a bid", c.get("requestId")), 401);
    const body = (await c.req.json().catch(() => null)) as { bidId?: unknown } | null;
    const bidId = typeof body?.bidId === "string" ? body.bidId : "";
    const job = await c.env.DB.prepare("SELECT id, user_id, state FROM small_works WHERE id=?")
      .bind(c.req.param("id"))
      .first<{ id: string; user_id: string | null; state: string }>();
    if (!job) return c.json(errorEnvelope("not_found", "job not found", c.get("requestId")), 404);
    if (job.user_id !== claims.sub) return c.json(errorEnvelope("forbidden", "not your job", c.get("requestId")), 403);
    if (job.state !== "open") return c.json(errorEnvelope("conflict", "this job is already awarded", c.get("requestId")), 409);
    const bid = await c.env.DB.prepare("SELECT id FROM small_work_bids WHERE id=? AND job_id=?")
      .bind(bidId, job.id)
      .first<{ id: string }>();
    if (!bid) return c.json(errorEnvelope("not_found", "bid not found", c.get("requestId")), 404);
    await c.env.DB.prepare("UPDATE small_works SET state=?, accepted_bid_id=? WHERE id=?").bind("awarded", bid.id, job.id).run();
    return c.json({ id: job.id, state: "awarded", acceptedBidId: bid.id });
  });

export const maintenancePlans = new Hono<AppBindings>()
  .get("/", async (c) => {
    const claims = c.get("claims");
    const plans = await c.env.DB.prepare(
      "SELECT id, name, description, price_cents, period FROM maintenance_plans WHERE active=1 ORDER BY price_cents",
    ).all<Record<string, unknown>>();
    const subs =
      claims?.role === "customer"
        ? await c.env.DB.prepare("SELECT plan_id, status FROM maintenance_subscriptions WHERE user_id=?")
            .bind(claims.sub)
            .all<{ plan_id: string; status: string }>()
        : { results: [] as { plan_id: string; status: string }[] };
    const statuses = new Map(subs.results.map((row) => [row.plan_id, row.status]));
    return c.json({ items: plans.results.map((plan) => ({ ...plan, subscriptionStatus: statuses.get(String(plan.id)) ?? null })) });
  })
  .post("/:id/subscribe", requireCustomer, async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to subscribe", c.get("requestId")), 401);
    const plan = await c.env.DB.prepare("SELECT id FROM maintenance_plans WHERE id=? AND active=1")
      .bind(c.req.param("id"))
      .first<{ id: string }>();
    if (!plan) return c.json(errorEnvelope("not_found", "plan not found", c.get("requestId")), 404);
    await upsertUser(c.env.DB, { id: claims.sub, ...(claims.email ? { email: claims.email } : {}) });
    const at = nowIso();
    await c.env.DB.prepare(
      `INSERT INTO maintenance_subscriptions (id, plan_id, user_id, status, started_at, updated_at) VALUES (?,?,?,?,?,?)
       ON CONFLICT(user_id, plan_id) DO UPDATE SET status='active', updated_at=excluded.updated_at`,
    )
      .bind(newId("msub"), plan.id, claims.sub, "active", at, at)
      .run();
    return c.json({ planId: plan.id, status: "active" });
  })
  .post("/:id/status", requireCustomer, async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to change a plan", c.get("requestId")), 401);
    const body = (await c.req.json().catch(() => null)) as { status?: unknown } | null;
    const status = body?.status;
    if (status !== "active" && status !== "paused" && status !== "cancelled") {
      return c.json(errorEnvelope("invalid_request", "status must be active, paused or cancelled", c.get("requestId")), 400);
    }
    const plan = await c.env.DB.prepare("SELECT id FROM maintenance_plans WHERE id=?").bind(c.req.param("id")).first<{ id: string }>();
    if (!plan) return c.json(errorEnvelope("not_found", "plan not found", c.get("requestId")), 404);
    const existing = await c.env.DB.prepare("SELECT id FROM maintenance_subscriptions WHERE user_id=? AND plan_id=?")
      .bind(claims.sub, plan.id)
      .first<{ id: string }>();
    if (!existing) return c.json(errorEnvelope("not_found", "subscription not found", c.get("requestId")), 404);
    await c.env.DB.prepare("UPDATE maintenance_subscriptions SET status=?, updated_at=? WHERE id=?")
      .bind(status, nowIso(), existing.id)
      .run();
    return c.json({ planId: plan.id, status });
  });
