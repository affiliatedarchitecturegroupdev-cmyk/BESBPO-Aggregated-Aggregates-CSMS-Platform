import { errorEnvelope } from "@csms/shared";
import { Hono } from "hono";
import { audit, newId, nowIso } from "../db.ts";
import type { AppBindings } from "../env.ts";
import { actor, requireManagement } from "../middleware/auth.ts";

interface DocRow {
  slug: string;
  title: string;
  current_version: number;
  updated_at: string;
  updated_by: string | null;
}

interface VersionRow {
  id: string;
  slug: string;
  version: number;
  title: string;
  intro: string;
  sections_json: string;
  status: "draft" | "published";
  note: string | null;
  review_reference: string | null;
  created_at: string;
  created_by: string | null;
  published_at: string | null;
}

interface Section {
  heading: string;
  body: string[];
}

const parseSections = (value: string): Section[] => {
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const row = item as { heading?: unknown; body?: unknown };
      if (typeof row.heading !== "string" || !Array.isArray(row.body)) return [];
      return [{ heading: row.heading, body: row.body.filter((line): line is string => typeof line === "string") }];
    });
  } catch {
    return [];
  }
};

const toVersion = (row: VersionRow) => ({
  id: row.id,
  slug: row.slug,
  version: row.version,
  title: row.title,
  intro: row.intro,
  sections: parseSections(row.sections_json),
  status: row.status,
  note: row.note,
  reviewReference: row.review_reference,
  createdAt: row.created_at,
  createdBy: row.created_by,
  publishedAt: row.published_at,
});

const cleanSections = (value: unknown): Section[] | null => {
  if (!Array.isArray(value) || value.length < 1 || value.length > 30) return null;
  const out: Section[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const row = item as { heading?: unknown; body?: unknown };
    if (typeof row.heading !== "string" || !row.heading.trim() || row.heading.trim().length > 200) return null;
    if (!Array.isArray(row.body) || row.body.length < 1 || row.body.length > 20) return null;
    const body = row.body.map((line) => (typeof line === "string" ? line.trim() : ""));
    if (body.some((line) => !line || line.length > 2000)) return null;
    out.push({ heading: row.heading.trim(), body });
  }
  return out;
};

export const legal = new Hono<AppBindings>()
  .get("/legal", async (c) => {
    const rows = await c.env.DB.prepare(
      `SELECT d.slug, d.title, d.current_version, d.updated_at, d.updated_by
       FROM legal_documents d
       JOIN legal_document_versions v ON v.slug=d.slug AND v.version=d.current_version AND v.status='published'
       ORDER BY d.title`,
    ).all<DocRow>();
    return c.json({
      items: rows.results.map((row) => ({
        slug: row.slug,
        title: row.title,
        version: row.current_version,
        updatedAt: row.updated_at,
      })),
    });
  })
  .get("/legal/:slug", async (c) => {
    const row = await c.env.DB.prepare(
      `SELECT v.* FROM legal_documents d
       JOIN legal_document_versions v ON v.slug=d.slug AND v.version=d.current_version AND v.status='published'
       WHERE d.slug=?`,
    )
      .bind(c.req.param("slug"))
      .first<VersionRow>();
    if (!row) return c.json(errorEnvelope("not_found", "legal document not found", c.get("requestId")), 404);
    return c.json(toVersion(row));
  })
  .get("/admin/legal", requireManagement, async (c) => {
    const docs = await c.env.DB.prepare(
      `SELECT d.slug, d.title, d.current_version, d.updated_at, d.updated_by,
       v.status AS current_status, v.review_reference,
       (SELECT COUNT(*) FROM legal_document_versions d2 WHERE d2.slug=d.slug AND d2.status='draft') AS draft_count
       FROM legal_documents d
       LEFT JOIN legal_document_versions v ON v.slug=d.slug AND v.version=d.current_version
       ORDER BY d.title`,
    ).all<DocRow & { current_status: string | null; review_reference: string | null; draft_count: number }>();
    return c.json({
      items: docs.results.map((row) => ({
        slug: row.slug,
        title: row.title,
        currentVersion: row.current_version,
        updatedAt: row.updated_at,
        updatedBy: row.updated_by,
        currentStatus: row.current_status,
        reviewReference: row.review_reference,
        draftCount: Number(row.draft_count),
      })),
    });
  })
  .get("/admin/legal/:slug", requireManagement, async (c) => {
    const doc = await c.env.DB.prepare("SELECT slug, title, current_version, updated_at, updated_by FROM legal_documents WHERE slug=?")
      .bind(c.req.param("slug"))
      .first<DocRow>();
    if (!doc) return c.json(errorEnvelope("not_found", "legal document not found", c.get("requestId")), 404);
    const versions = await c.env.DB.prepare("SELECT * FROM legal_document_versions WHERE slug=? ORDER BY version DESC")
      .bind(doc.slug)
      .all<VersionRow>();
    return c.json({
      slug: doc.slug,
      title: doc.title,
      currentVersion: doc.current_version,
      updatedAt: doc.updated_at,
      versions: versions.results.map(toVersion),
    });
  })
  .put("/admin/legal/:slug", requireManagement, async (c) => {
    const slug = c.req.param("slug");
    const doc = await c.env.DB.prepare("SELECT slug, title FROM legal_documents WHERE slug=?").bind(slug).first<DocRow>();
    if (!doc) return c.json(errorEnvelope("not_found", "legal document not found", c.get("requestId")), 404);
    const body = (await c.req.json().catch(() => null)) as {
      title?: unknown;
      intro?: unknown;
      sections?: unknown;
      note?: unknown;
    } | null;
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    const intro = typeof body?.intro === "string" ? body.intro.trim() : "";
    const sections = cleanSections(body?.sections);
    if (!title || title.length > 160 || !intro || intro.length > 2000 || !sections) {
      return c.json(errorEnvelope("invalid_request", "title, intro and at least one valid section are required", c.get("requestId")), 400);
    }
    const last = await c.env.DB.prepare("SELECT MAX(version) AS version FROM legal_document_versions WHERE slug=?")
      .bind(slug)
      .first<{ version: number | null }>();
    const version = Number(last?.version ?? 0) + 1;
    const who = actor(c);
    const at = nowIso();
    const id = newId("ldv");
    const note = typeof body?.note === "string" ? body.note.trim().slice(0, 500) : null;
    await c.env.DB.prepare(
      `INSERT INTO legal_document_versions(id,slug,version,title,intro,sections_json,status,note,created_at,created_by)
       VALUES(?,?,?,?,?,?,'draft',?,?,?)`,
    )
      .bind(id, slug, version, title, intro, JSON.stringify(sections), note, at, who.id)
      .run();
    await audit(c.env.DB, {
      actorId: who.id,
      actorRole: who.role,
      action: "legal.draft_created",
      entity: "legal_document",
      entityId: slug,
      detail: { version },
    });
    return c.json({ slug, version, status: "draft", title, intro, sections, note, createdAt: at }, 201);
  })
  .post("/admin/legal/:slug/publish", requireManagement, async (c) => {
    const slug = c.req.param("slug");
    const body = (await c.req.json().catch(() => null)) as { version?: unknown; reviewReference?: unknown } | null;
    const version = Number(body?.version);
    const reviewReference = typeof body?.reviewReference === "string" ? body.reviewReference.trim().slice(0, 300) : "";
    if (!Number.isInteger(version) || version < 1 || reviewReference.length < 3) {
      return c.json(errorEnvelope("invalid_request", "version and an attorney review reference are required", c.get("requestId")), 400);
    }
    const draft = await c.env.DB.prepare("SELECT * FROM legal_document_versions WHERE slug=? AND version=?")
      .bind(slug, version)
      .first<VersionRow>();
    if (!draft) return c.json(errorEnvelope("not_found", "legal version not found", c.get("requestId")), 404);
    if (draft.status === "published") {
      return c.json(errorEnvelope("conflict", "legal version is already published", c.get("requestId")), 409);
    }
    const who = actor(c);
    const at = nowIso();
    await c.env.DB.batch([
      c.env.DB.prepare("UPDATE legal_document_versions SET status='published', review_reference=?, published_at=? WHERE id=?").bind(
        reviewReference,
        at,
        draft.id,
      ),
      c.env.DB.prepare("UPDATE legal_documents SET title=?, current_version=?, updated_at=?, updated_by=? WHERE slug=?").bind(
        draft.title,
        version,
        at,
        who.id,
        slug,
      ),
    ]);
    await audit(c.env.DB, {
      actorId: who.id,
      actorRole: who.role,
      action: "legal.version_published",
      entity: "legal_document",
      entityId: slug,
      detail: { version, reviewReference },
    });
    return c.json({ slug, version, status: "published", publishedAt: at });
  });
