import { errorEnvelope } from "@csms/shared";
import { Hono } from "hono";
import { audit, newId, nowIso } from "../db.ts";
import type { AppBindings } from "../env.ts";
import { actor, requireAction } from "../middleware/auth.ts";

const clean = (value: unknown, max: number): string => (typeof value === "string" ? value.trim().slice(0, max) : "");
const slugify = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

const uniqueSlug = async (db: D1Database, title: string, preferred?: string): Promise<string> => {
  const base = slugify(preferred || title) || `project-${crypto.randomUUID().slice(0, 6)}`;
  for (let attempt = 1; attempt <= 20; attempt += 1) {
    const candidate = attempt === 1 ? base : `${base}-${attempt}`;
    const existing = await db.prepare("SELECT id FROM case_studies WHERE slug=?").bind(candidate).first<{ id: string }>();
    if (!existing) return candidate;
  }
  return `${base}-${crypto.randomUUID().slice(0, 6)}`;
};

const selectRow = `SELECT c.*, p.name AS project_name FROM case_studies c LEFT JOIN projects p ON p.id=c.project_id`;

export const adminCaseStudies = new Hono<AppBindings>()
  .use("/case-studies", requireAction("moderate"))
  .use("/case-studies/*", requireAction("moderate"))
  .get("/case-studies", async (c) => {
    const rows = await c.env.DB.prepare(`${selectRow} ORDER BY c.created_at DESC LIMIT 200`).all<Record<string, unknown>>();
    return c.json({ items: rows.results });
  })
  .post("/case-studies", async (c) => {
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    const title = clean(body?.title, 120);
    const summary = clean(body?.summary, 600);
    const ownerName = clean(body?.ownerName, 120);
    const projectId = clean(body?.projectId, 80) || null;
    const challenge = clean(body?.challenge, 2000) || null;
    const solution = clean(body?.solution, 2000) || null;
    const outcome = clean(body?.outcome, 2000) || null;
    const location = clean(body?.location, 120) || null;
    const completedOn = clean(body?.completedOn, 20) || null;
    const budgetCents = body?.budgetCents === undefined || body.budgetCents === null ? null : Number(body.budgetCents);
    if (title.length < 4 || summary.length < 20 || ownerName.length < 2) {
      return c.json(errorEnvelope("invalid_request", "title, summary and ownerName are required", c.get("requestId")), 400);
    }
    if (budgetCents !== null && (!Number.isInteger(budgetCents) || budgetCents < 0)) {
      return c.json(errorEnvelope("invalid_request", "budgetCents must be a whole number of cents", c.get("requestId")), 400);
    }
    if (completedOn && Number.isNaN(Date.parse(completedOn))) {
      return c.json(errorEnvelope("invalid_request", "completedOn must be an ISO date", c.get("requestId")), 400);
    }
    if (projectId) {
      const project = await c.env.DB.prepare("SELECT id FROM projects WHERE id=?").bind(projectId).first<{ id: string }>();
      if (!project) return c.json(errorEnvelope("not_found", "project not found", c.get("requestId")), 404);
    }
    const id = newId("case");
    const slug = await uniqueSlug(c.env.DB, title, clean(body?.slug, 70));
    const at = nowIso();
    await c.env.DB.prepare(
      `INSERT INTO case_studies (id, project_id, slug, title, summary, challenge, solution, outcome, location, completed_on,
       budget_cents, owner_name, created_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
      .bind(
        id,
        projectId,
        slug,
        title,
        summary,
        challenge,
        solution,
        outcome,
        location,
        completedOn,
        budgetCents,
        ownerName,
        actor(c).id,
        at,
        at,
      )
      .run();
    await audit(c.env.DB, {
      actorId: actor(c).id,
      actorRole: actor(c).role,
      action: "case_study.created",
      entity: "case_study",
      entityId: id,
      detail: { title, slug },
    });
    return c.json({ id, slug }, 201);
  })
  .patch("/case-studies/:id", async (c) => {
    const row = await c.env.DB.prepare("SELECT * FROM case_studies WHERE id=?").bind(c.req.param("id")).first<Record<string, unknown>>();
    if (!row) return c.json(errorEnvelope("not_found", "case study not found", c.get("requestId")), 404);
    if (row.status === "published") {
      return c.json(errorEnvelope("conflict", "unpublish before editing a case study", c.get("requestId")), 409);
    }
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    const title = clean(body?.title, 120) || String(row.title);
    const summary = clean(body?.summary, 600) || String(row.summary);
    if (title.length < 4 || summary.length < 20) {
      return c.json(errorEnvelope("invalid_request", "title and summary are required", c.get("requestId")), 400);
    }
    const budgetCents =
      body?.budgetCents === undefined ? (row.budget_cents as number | null) : body.budgetCents === null ? null : Number(body.budgetCents);
    if (budgetCents !== null && (!Number.isInteger(budgetCents) || budgetCents < 0)) {
      return c.json(errorEnvelope("invalid_request", "budgetCents must be a whole number of cents", c.get("requestId")), 400);
    }
    const completedOn = body?.completedOn === undefined ? (row.completed_on as string | null) : clean(body.completedOn, 20) || null;
    if (completedOn && Number.isNaN(Date.parse(completedOn))) {
      return c.json(errorEnvelope("invalid_request", "completedOn must be an ISO date", c.get("requestId")), 400);
    }
    const optional = (key: string, column: string, max: number): string | null =>
      body?.[key] === undefined ? (row[column] as string | null) : clean(body[key], max) || null;
    await c.env.DB.prepare(
      `UPDATE case_studies SET title=?, summary=?, challenge=?, solution=?, outcome=?, location=?, completed_on=?, budget_cents=?,
       owner_name=?, updated_at=? WHERE id=?`,
    )
      .bind(
        title,
        summary,
        optional("challenge", "challenge", 2000),
        optional("solution", "solution", 2000),
        optional("outcome", "outcome", 2000),
        optional("location", "location", 120),
        completedOn,
        budgetCents,
        clean(body?.ownerName, 120) || String(row.owner_name),
        nowIso(),
        row.id,
      )
      .run();
    await audit(c.env.DB, {
      actorId: actor(c).id,
      actorRole: actor(c).role,
      action: "case_study.updated",
      entity: "case_study",
      entityId: String(row.id),
      detail: {},
    });
    return c.json({ ok: true });
  })
  .post("/case-studies/:id/consent", async (c) => {
    const row = await c.env.DB.prepare("SELECT * FROM case_studies WHERE id=?").bind(c.req.param("id")).first<Record<string, unknown>>();
    if (!row) return c.json(errorEnvelope("not_found", "case study not found", c.get("requestId")), 404);
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    const status = clean(body?.status, 12);
    const reference = clean(body?.reference, 200);
    const at = nowIso();
    if (status === "granted") {
      if (reference.length < 4) {
        return c.json(errorEnvelope("invalid_request", "a consent reference is required", c.get("requestId")), 400);
      }
      await c.env.DB.prepare(
        "UPDATE case_studies SET consent_status='granted', consent_reference=?, consent_granted_at=?, consent_withdrawn_at=NULL, updated_at=? WHERE id=?",
      )
        .bind(reference, at, at, row.id)
        .run();
    } else if (status === "withdrawn") {
      await c.env.DB.prepare(
        "UPDATE case_studies SET consent_status='withdrawn', consent_withdrawn_at=?, status='draft', published_at=NULL, updated_at=? WHERE id=?",
      )
        .bind(at, at, row.id)
        .run();
    } else {
      return c.json(errorEnvelope("invalid_request", "consent status must be granted or withdrawn", c.get("requestId")), 400);
    }
    await audit(c.env.DB, {
      actorId: actor(c).id,
      actorRole: actor(c).role,
      action: `case_study.consent_${status}`,
      entity: "case_study",
      entityId: String(row.id),
      detail: { reference: reference || null },
    });
    return c.json({ ok: true });
  })
  .post("/case-studies/:id/publish", async (c) => {
    const row = await c.env.DB.prepare("SELECT * FROM case_studies WHERE id=?").bind(c.req.param("id")).first<Record<string, unknown>>();
    if (!row) return c.json(errorEnvelope("not_found", "case study not found", c.get("requestId")), 404);
    if (row.consent_status !== "granted" || !row.consent_reference) {
      return c.json(errorEnvelope("conflict", "owner consent must be recorded before publishing", c.get("requestId")), 409);
    }
    const at = nowIso();
    await c.env.DB.prepare("UPDATE case_studies SET status='published', published_at=?, updated_at=? WHERE id=?")
      .bind(at, at, row.id)
      .run();
    await audit(c.env.DB, {
      actorId: actor(c).id,
      actorRole: actor(c).role,
      action: "case_study.published",
      entity: "case_study",
      entityId: String(row.id),
      detail: {},
    });
    return c.json({ ok: true, publishedAt: at });
  })
  .post("/case-studies/:id/unpublish", async (c) => {
    const row = await c.env.DB.prepare("SELECT * FROM case_studies WHERE id=?").bind(c.req.param("id")).first<Record<string, unknown>>();
    if (!row) return c.json(errorEnvelope("not_found", "case study not found", c.get("requestId")), 404);
    const at = nowIso();
    await c.env.DB.prepare("UPDATE case_studies SET status='draft', published_at=NULL, updated_at=? WHERE id=?").bind(at, row.id).run();
    await audit(c.env.DB, {
      actorId: actor(c).id,
      actorRole: actor(c).role,
      action: "case_study.unpublished",
      entity: "case_study",
      entityId: String(row.id),
      detail: {},
    });
    return c.json({ ok: true });
  });
