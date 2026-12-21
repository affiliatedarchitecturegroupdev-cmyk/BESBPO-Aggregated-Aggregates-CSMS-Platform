import { errorEnvelope } from "@csms/shared";
import { Hono } from "hono";
import type { AppBindings } from "../env.ts";

interface CaseStudyRow {
  id: string;
  slug: string;
  title: string;
  summary: string;
  challenge: string | null;
  solution: string | null;
  outcome: string | null;
  location: string | null;
  completed_on: string | null;
  budget_cents: number | null;
  owner_name: string;
  consent_status: string;
  published_at: string;
}

const toPublic = (row: CaseStudyRow) => ({
  id: row.id,
  slug: row.slug,
  title: row.title,
  summary: row.summary,
  challenge: row.challenge,
  solution: row.solution,
  outcome: row.outcome,
  location: row.location,
  completedOn: row.completed_on,
  budgetCents: row.budget_cents === null ? null : Number(row.budget_cents),
  ownerName: row.owner_name,
  consentStatus: row.consent_status,
  publishedAt: row.published_at,
});

const publicWhere = "status='published' AND consent_status='granted' AND consent_reference IS NOT NULL AND published_at IS NOT NULL";

export const caseStudies = new Hono<AppBindings>()
  .get("/", async (c) => {
    const rows = await c.env.DB.prepare(
      `SELECT id, slug, title, summary, challenge, solution, outcome, location, completed_on, budget_cents, owner_name, consent_status, published_at
       FROM case_studies WHERE ${publicWhere} ORDER BY published_at DESC LIMIT 50`,
    ).all<CaseStudyRow>();
    return c.json({ items: rows.results.map(toPublic) });
  })
  .get("/:slug", async (c) => {
    const row = await c.env.DB.prepare(
      `SELECT id, slug, title, summary, challenge, solution, outcome, location, completed_on, budget_cents, owner_name, consent_status, published_at
       FROM case_studies WHERE slug=? AND ${publicWhere}`,
    )
      .bind(c.req.param("slug"))
      .first<CaseStudyRow>();
    if (!row) return c.json(errorEnvelope("not_found", "case study not found", c.get("requestId")), 404);
    return c.json(toPublic(row));
  });
