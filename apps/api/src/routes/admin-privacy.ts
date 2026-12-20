import { errorEnvelope } from "@csms/shared";
import { Hono } from "hono";
import { audit, newId, nowIso } from "../db.ts";
import type { AppBindings } from "../env.ts";
import { runRetention } from "../jobs/retention.ts";
import { actor, requireManagement, requireStaff } from "../middleware/auth.ts";

const clean = (value: unknown, max: number): string => (typeof value === "string" ? value.trim().slice(0, max) : "");
const validDate = (value: string): boolean => value.length > 0 && !Number.isNaN(new Date(value).getTime());

export const adminPrivacy = new Hono<AppBindings>()
  .use("*", requireStaff)
  .get("/privacy/retention", requireManagement, async (c) => {
    const rows = await c.env.DB.prepare(
      "SELECT id, ran_at, dry_run, support_tickets_deleted, audit_rows_deleted, consent_rows_deleted, actor_id, notes FROM retention_runs ORDER BY ran_at DESC LIMIT 50",
    ).all<Record<string, unknown>>();
    return c.json({ items: rows.results });
  })
  .post("/privacy/retention/run", requireManagement, async (c) => {
    const body = (await c.req.json().catch(() => null)) as { dryRun?: unknown; notes?: unknown } | null;
    const dryRun = body?.dryRun === true;
    const notes = clean(body?.notes, 500);
    const who = actor(c);
    const result = await runRetention(c.env, { dryRun, ...(who.id ? { actorId: who.id } : {}), ...(notes ? { notes } : {}) });
    await audit(c.env.DB, {
      actorId: who.id,
      actorRole: who.role,
      action: dryRun ? "privacy.retention_dry_run" : "privacy.retention_run",
      entity: "retention_run",
      entityId: result.ranAt,
      detail: { dryRun, supportTickets: result.supportTickets, auditRows: result.auditRows, consentRows: result.consentRows },
    });
    return c.json(result, dryRun ? 200 : 201);
  })
  .get("/privacy/breaches", requireManagement, async (c) => {
    const rows = await c.env.DB.prepare(
      "SELECT id, reference, discovered_at, occurred_at, description, data_categories, affected_count, risk_level, containment, notified_regulator_at, notified_subjects_at, status, created_at, updated_at FROM data_breaches ORDER BY discovered_at DESC LIMIT 100",
    ).all<Record<string, unknown>>();
    return c.json({ items: rows.results });
  })
  .post("/privacy/breaches", requireManagement, async (c) => {
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    const discoveredAt = clean(body?.discoveredAt, 40);
    const occurredAt = clean(body?.occurredAt, 40);
    const description = clean(body?.description, 2000);
    const dataCategories = clean(body?.dataCategories, 500);
    const riskLevel = clean(body?.riskLevel, 10);
    const containment = clean(body?.containment, 2000);
    const affectedCount = Number(body?.affectedCount ?? 0);
    if (
      !validDate(discoveredAt) ||
      (occurredAt && !validDate(occurredAt)) ||
      description.length < 10 ||
      dataCategories.length < 3 ||
      !Number.isInteger(affectedCount) ||
      affectedCount < 0 ||
      !["low", "medium", "high"].includes(riskLevel)
    ) {
      return c.json(
        errorEnvelope(
          "invalid_request",
          "provide discoveredAt, a description, data categories, a count and low, medium or high risk",
          c.get("requestId"),
        ),
        400,
      );
    }
    const id = newId("brc");
    const reference = `BR-${new Date().getUTCFullYear()}-${id.slice(-6).toUpperCase()}`;
    const at = nowIso();
    const who = actor(c);
    await c.env.DB.prepare(
      `INSERT INTO data_breaches (id, reference, discovered_at, occurred_at, description, data_categories, affected_count, risk_level, containment, status, created_by, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,'open',?,?,?)`,
    )
      .bind(
        id,
        reference,
        discoveredAt,
        occurredAt || null,
        description,
        dataCategories,
        affectedCount,
        riskLevel,
        containment || null,
        who.id,
        at,
        at,
      )
      .run();
    await audit(c.env.DB, {
      actorId: who.id,
      actorRole: who.role,
      action: "privacy.breach_opened",
      entity: "data_breach",
      entityId: id,
      detail: { reference, riskLevel, affectedCount },
    });
    return c.json({ id, reference, status: "open", discoveredAt, riskLevel, affectedCount }, 201);
  })
  .patch("/privacy/breaches/:id", requireManagement, async (c) => {
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    const status = clean(body?.status, 12);
    const containment = clean(body?.containment, 2000);
    const regulator = clean(body?.notifiedRegulatorAt, 40);
    const subjects = clean(body?.notifiedSubjectsAt, 40);
    if (
      (status && !["open", "contained", "closed"].includes(status)) ||
      (regulator && !validDate(regulator)) ||
      (subjects && !validDate(subjects)) ||
      (!status && !containment && !regulator && !subjects)
    ) {
      return c.json(errorEnvelope("invalid_request", "provide a status, containment note or notification time", c.get("requestId")), 400);
    }
    const row = await c.env.DB.prepare("SELECT id, reference, status FROM data_breaches WHERE id=?").bind(c.req.param("id")).first<{
      id: string;
      reference: string;
      status: string;
    }>();
    if (!row) return c.json(errorEnvelope("not_found", "breach not found", c.get("requestId")), 404);
    const at = nowIso();
    await c.env.DB.prepare(
      `UPDATE data_breaches SET status=COALESCE(NULLIF(?, ''), status), containment=COALESCE(NULLIF(?, ''), containment),
       notified_regulator_at=COALESCE(NULLIF(?, ''), notified_regulator_at), notified_subjects_at=COALESCE(NULLIF(?, ''), notified_subjects_at), updated_at=? WHERE id=?`,
    )
      .bind(status, containment, regulator, subjects, at, row.id)
      .run();
    const who = actor(c);
    await audit(c.env.DB, {
      actorId: who.id,
      actorRole: who.role,
      action: "privacy.breach_updated",
      entity: "data_breach",
      entityId: row.id,
      detail: {
        reference: row.reference,
        from: row.status,
        to: status || row.status,
        regulatorNotified: Boolean(regulator),
        subjectsNotified: Boolean(subjects),
      },
    });
    return c.json({ id: row.id, reference: row.reference, status: status || row.status, updatedAt: at });
  });
