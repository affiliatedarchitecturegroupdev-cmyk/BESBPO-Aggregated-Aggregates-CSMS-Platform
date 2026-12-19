import { errorEnvelope } from "@csms/shared";
import { Hono } from "hono";
import { audit, newId, nowIso } from "../db.ts";
import type { AppBindings } from "../env.ts";
import { requireAction, requireStaff } from "../middleware/auth.ts";

const clampInt = (value: unknown, min: number, max: number, fallback = 0): number => {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(Math.round(n), min), max);
};

export const projects = new Hono<AppBindings>()
  .get("/", async (c) => {
    const claims = c.get("claims");
    const rows =
      claims && claims.role !== "customer"
        ? await c.env.DB.prepare("SELECT id, name, ref, phase, is_demo, updated_at FROM projects ORDER BY updated_at DESC LIMIT 100").all<
            Record<string, unknown>
          >()
        : claims
          ? await c.env.DB.prepare(
              "SELECT id, name, ref, phase, is_demo, updated_at FROM projects WHERE user_id=? OR is_demo=1 ORDER BY updated_at DESC LIMIT 100",
            )
              .bind(claims.sub)
              .all<Record<string, unknown>>()
          : await c.env.DB.prepare(
              "SELECT id, name, ref, phase, is_demo, updated_at FROM projects WHERE is_demo=1 ORDER BY updated_at DESC LIMIT 20",
            ).all<Record<string, unknown>>();
    const items = rows.results;
    if (!items.some((project) => project.is_demo)) {
      const demo = await c.env.DB.prepare(
        "SELECT id, name, ref, phase, is_demo, updated_at FROM projects WHERE is_demo=1 ORDER BY updated_at DESC LIMIT 1",
      ).first<Record<string, unknown>>();
      if (demo) items.push(demo);
    }
    return c.json({ items });
  })
  .get("/:id", async (c) => {
    const claims = c.get("claims");
    const project = await c.env.DB.prepare("SELECT * FROM projects WHERE id=? OR ref=?")
      .bind(c.req.param("id"), c.req.param("id"))
      .first<Record<string, unknown>>();
    if (!project) return c.json(errorEnvelope("not_found", "project not found", c.get("requestId")), 404);
    const isStaff = Boolean(claims && claims.role !== "customer");
    if (!project.is_demo && !isStaff && (!claims || claims.sub !== project.user_id)) {
      return c.json(errorEnvelope("forbidden", "not your project", c.get("requestId")), 403);
    }
    const projectId = String(project.id);
    const [tasks, updates, payments, docs, messages] = await Promise.all([
      c.env.DB.prepare("SELECT id, phase, label, done, sort FROM project_tasks WHERE project_id=? ORDER BY phase, sort")
        .bind(projectId)
        .all<Record<string, unknown>>(),
      c.env.DB.prepare("SELECT id, at, body FROM project_updates WHERE project_id=? ORDER BY at DESC")
        .bind(projectId)
        .all<Record<string, unknown>>(),
      c.env.DB.prepare("SELECT id, label, amount_cents, detail, paid_at FROM project_payments WHERE project_id=? ORDER BY paid_at DESC")
        .bind(projectId)
        .all<Record<string, unknown>>(),
      c.env.DB.prepare("SELECT id, label, url, added_at FROM project_docs WHERE project_id=? ORDER BY added_at DESC")
        .bind(projectId)
        .all<Record<string, unknown>>(),
      c.env.DB.prepare("SELECT id, at, author, body FROM project_messages WHERE project_id=? ORDER BY at ASC")
        .bind(projectId)
        .all<Record<string, unknown>>(),
    ]);
    return c.json({
      project: { ...project, budget: JSON.parse(String(project.budget_json)) },
      tasks: tasks.results,
      updates: updates.results,
      payments: payments.results,
      docs: docs.results,
      messages: messages.results,
    });
  })
  .post("/", requireStaff, requireAction("status"), async (c) => {
    const body = (await c.req.json().catch(() => null)) as { orderId?: unknown; name?: unknown; ref?: unknown; budget?: unknown } | null;
    const name = typeof body?.name === "string" ? body.name.trim().slice(0, 120) : "";
    const ref = typeof body?.ref === "string" ? body.ref.trim().slice(0, 40) : "";
    if (!name || !ref) return c.json(errorEnvelope("invalid_request", "name and ref are required", c.get("requestId")), 400);
    const order =
      typeof body?.orderId === "string"
        ? await c.env.DB.prepare("SELECT id, user_id FROM orders WHERE id=? OR order_ref=?")
            .bind(body.orderId, body.orderId)
            .first<{ id: string; user_id: string }>()
        : null;
    const id = newId("proj");
    const at = nowIso();
    const budget = Array.isArray(body?.budget) ? body.budget : [];
    await c.env.DB.prepare(
      "INSERT INTO projects (id, order_id, user_id, name, ref, phase, budget_json, is_demo, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
    )
      .bind(id, order?.id ?? null, order?.user_id ?? null, name, ref, 0, JSON.stringify(budget), 0, at, at)
      .run();
    await audit(c.env.DB, {
      actorId: c.get("claims")?.sub ?? null,
      actorRole: c.get("claims")?.role ?? null,
      action: "project.created",
      entity: "project",
      entityId: id,
      detail: { ref },
    });
    return c.json({ id, ref, name, phase: 0 }, 201);
  })
  .post("/:id/advance", requireStaff, requireAction("status"), async (c) => {
    const project = await c.env.DB.prepare("SELECT id, phase, ref FROM projects WHERE id=? OR ref=?")
      .bind(c.req.param("id"), c.req.param("id"))
      .first<{ id: string; phase: number; ref: string }>();
    if (!project) return c.json(errorEnvelope("not_found", "project not found", c.get("requestId")), 404);
    if (project.phase >= 4) return c.json(errorEnvelope("conflict", "project is already at handover", c.get("requestId")), 409);
    const phase = project.phase + 1;
    await c.env.DB.prepare("UPDATE projects SET phase=?, updated_at=? WHERE id=?").bind(phase, nowIso(), project.id).run();
    await c.env.DB.prepare("INSERT INTO project_messages (id, project_id, at, author, body) VALUES (?,?,?,?,?)")
      .bind(newId("pm"), project.id, nowIso(), "Aggregated Aggregates", `Your project moved to phase ${phase + 1}.`)
      .run();
    await audit(c.env.DB, {
      actorId: c.get("claims")?.sub ?? null,
      actorRole: c.get("claims")?.role ?? null,
      action: "project.advanced",
      entity: "project",
      entityId: project.id,
      detail: { phase },
    });
    return c.json({ id: project.id, phase });
  })
  .post("/:id/updates", requireStaff, requireAction("note"), async (c) => {
    const body = (await c.req.json().catch(() => null)) as { body?: unknown } | null;
    const text = typeof body?.body === "string" ? body.body.trim().slice(0, 500) : "";
    if (!text) return c.json(errorEnvelope("invalid_request", "body is required", c.get("requestId")), 400);
    const project = await c.env.DB.prepare("SELECT id FROM projects WHERE id=? OR ref=?")
      .bind(c.req.param("id"), c.req.param("id"))
      .first<{ id: string }>();
    if (!project) return c.json(errorEnvelope("not_found", "project not found", c.get("requestId")), 404);
    const id = newId("pu");
    await c.env.DB.prepare("INSERT INTO project_updates (id, project_id, at, body) VALUES (?,?,?,?)")
      .bind(id, project.id, nowIso(), text)
      .run();
    return c.json({ id, body: text }, 201);
  })
  .post("/:id/payments", requireStaff, requireAction("status"), async (c) => {
    const body = (await c.req.json().catch(() => null)) as { label?: unknown; amountCents?: unknown; detail?: unknown } | null;
    const label = typeof body?.label === "string" ? body.label.trim().slice(0, 160) : "";
    const amountCents = clampInt(body?.amountCents, 1, 100_000_000, 0);
    if (!label || amountCents <= 0)
      return c.json(errorEnvelope("invalid_request", "label and amountCents are required", c.get("requestId")), 400);
    const project = await c.env.DB.prepare("SELECT id FROM projects WHERE id=? OR ref=?")
      .bind(c.req.param("id"), c.req.param("id"))
      .first<{ id: string }>();
    if (!project) return c.json(errorEnvelope("not_found", "project not found", c.get("requestId")), 404);
    const id = newId("pp");
    await c.env.DB.prepare("INSERT INTO project_payments (id, project_id, label, amount_cents, detail, paid_at) VALUES (?,?,?,?,?,?)")
      .bind(id, project.id, label, amountCents, typeof body?.detail === "string" ? body.detail.slice(0, 200) : null, nowIso())
      .run();
    return c.json({ id, label, amountCents }, 201);
  })
  .post("/:id/tasks/:taskId", requireStaff, requireAction("status"), async (c) => {
    const body = (await c.req.json().catch(() => null)) as { done?: unknown } | null;
    const project = await c.env.DB.prepare("SELECT id FROM projects WHERE id=? OR ref=?")
      .bind(c.req.param("id"), c.req.param("id"))
      .first<{ id: string }>();
    if (!project) return c.json(errorEnvelope("not_found", "project not found", c.get("requestId")), 404);
    await c.env.DB.prepare("UPDATE project_tasks SET done=? WHERE id=? AND project_id=?")
      .bind(body?.done ? 1 : 0, c.req.param("taskId"), project.id)
      .run();
    return c.json({ ok: true });
  })
  .post("/:id/messages", async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to message the project team", c.get("requestId")), 401);
    const body = (await c.req.json().catch(() => null)) as { body?: unknown } | null;
    const text = typeof body?.body === "string" ? body.body.trim().slice(0, 500) : "";
    if (!text) return c.json(errorEnvelope("invalid_request", "body is required", c.get("requestId")), 400);
    const project = await c.env.DB.prepare("SELECT id, user_id, is_demo FROM projects WHERE id=? OR ref=?")
      .bind(c.req.param("id"), c.req.param("id"))
      .first<{ id: string; user_id: string | null; is_demo: number }>();
    if (!project) return c.json(errorEnvelope("not_found", "project not found", c.get("requestId")), 404);
    if (claims.role === "customer" && project.user_id !== claims.sub) {
      return c.json(errorEnvelope("forbidden", "not your project", c.get("requestId")), 403);
    }
    if (project.is_demo) return c.json(errorEnvelope("forbidden", "the demo project is read-only", c.get("requestId")), 403);
    const id = newId("pm");
    const author = claims.role === "customer" ? "You" : (claims.email ?? claims.role);
    await c.env.DB.prepare("INSERT INTO project_messages (id, project_id, at, author, body) VALUES (?,?,?,?,?)")
      .bind(id, project.id, nowIso(), author, text)
      .run();
    return c.json({ id, author, body: text }, 201);
  });
