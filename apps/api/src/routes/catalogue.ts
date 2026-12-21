import { type TemplatePlan, templateDefinitions } from "@csms/domain";
import { errorEnvelope } from "@csms/shared";
import { Hono } from "hono";
import { audit, mapProduct, nowIso, type ProductRow } from "../db.ts";
import type { AppBindings, Env } from "../env.ts";
import { loadRails } from "../merchandising.ts";
import { actor, requireAction, requireManagement } from "../middleware/auth.ts";
import { rankProducts } from "../search.ts";
import { planWithStore, readStored } from "../templates.ts";

interface ProductWithSpecs extends ProductRow {
  specs?: { label: string; value: string }[];
}

const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const MAX_DATASHEET_BYTES = 8 * 1024 * 1024;

async function readImage(c: Parameters<typeof actor>[0]): Promise<{ bytes: ArrayBuffer; ext: string; contentType: string } | Response> {
  const form = await c.req.parseBody();
  const file = form.image;
  if (!(file instanceof File)) {
    return c.json(errorEnvelope("invalid_request", "image file is required", c.get("requestId")), 400);
  }
  const ext = IMAGE_TYPES[file.type];
  if (!ext) return c.json(errorEnvelope("invalid_request", "image must be JPEG, PNG, WebP or AVIF", c.get("requestId")), 415);
  if (file.size > MAX_IMAGE_BYTES) {
    return c.json(errorEnvelope("invalid_request", "image must be 2 MB or smaller", c.get("requestId")), 413);
  }
  return { bytes: await file.arrayBuffer(), ext, contentType: file.type };
}

async function storeImage(env: Env, key: string, bytes: ArrayBuffer, contentType: string): Promise<boolean> {
  if (!env.ASSETS) return false;
  await env.ASSETS.put(key, bytes, { httpMetadata: { contentType } });
  return true;
}

interface TemplateProduct {
  id: string;
  name: string;
  unit: string;
  base_price_cents: number;
}

async function enrichPlan(db: D1Database, plan: TemplatePlan) {
  const ids = [...new Set(plan.lines.map((line) => line.productId))];
  const rows = await db
    .prepare(`SELECT id, name, unit, base_price_cents FROM products WHERE id IN (${ids.map(() => "?").join(",")})`)
    .bind(...ids)
    .all<TemplateProduct>();
  const products = new Map(rows.results.map((row) => [row.id, row]));
  return {
    ...plan,
    lines: plan.lines.map((line) => {
      const product = products.get(line.productId);
      return {
        ...line,
        productName: product?.name ?? line.productId,
        unit: product?.unit ?? "unit",
        basePriceCents: product?.base_price_cents ?? 0,
      };
    }),
  };
}

const templateValues = (id: string, query: Record<string, string>): Record<string, number> => {
  const definition = templateDefinitions.find((template) => template.id === id);
  if (!definition) return {};
  return Object.fromEntries(
    definition.inputs.flatMap((item) => {
      const value = Number(query[item.key]);
      return Number.isFinite(value) ? [[item.key, value]] : [];
    }),
  );
};

export const catalogue = new Hono<AppBindings>()
  .get("/products", async (c) => {
    const dept = c.req.query("dept");
    const cls = c.req.query("class");
    const brand = c.req.query("brand");
    const q = c.req.query("q");
    const minParam = c.req.query("min");
    const maxParam = c.req.query("max");
    const min = minParam ? Number(minParam) : Number.NaN;
    const max = maxParam ? Number(maxParam) : Number.NaN;
    const sort = c.req.query("sort");
    const limit = Math.min(Math.max(Number(c.req.query("limit") ?? 60) || 60, 1), 200);
    const offset = Math.max(Number(c.req.query("offset") ?? 0) || 0, 0);

    const where = ["p.active=1"];
    const args: (string | number)[] = [];
    if (dept) {
      where.push("p.department=?");
      args.push(dept);
    }
    if (cls) {
      where.push("c.name=?");
      args.push(cls);
    }
    if (brand) {
      where.push("p.brand=?");
      args.push(brand);
    }
    if (Number.isFinite(min)) {
      where.push("p.base_price_cents >= ?");
      args.push(Math.max(0, min));
    }
    if (Number.isFinite(max)) {
      where.push("p.base_price_cents <= ?");
      args.push(Math.max(0, max));
    }
    const order =
      sort === "price_asc"
        ? "p.base_price_cents ASC, p.name"
        : sort === "price_desc"
          ? "p.base_price_cents DESC, p.name"
          : sort === "name"
            ? "p.name"
            : "p.department, p.name";
    const select = `SELECT p.*, c.name AS class_name, c.image_key AS class_image_key FROM products p JOIN product_classes c ON c.id=p.class_id`;
    if (q) {
      const rows = await c.env.DB.prepare(`${select} WHERE ${where.join(" AND ")} ORDER BY ${order}`)
        .bind(...args)
        .all<ProductRow>();
      const ranked = rankProducts(rows.results, q).slice(offset, offset + limit);
      return c.json({ items: ranked.map(mapProduct), limit, offset });
    }
    const rows = await c.env.DB.prepare(`${select} WHERE ${where.join(" AND ")} ORDER BY ${order} LIMIT ? OFFSET ?`)
      .bind(...args, limit, offset)
      .all<ProductRow>();
    return c.json({ items: rows.results.map(mapProduct), limit, offset });
  })
  .get("/sponsored", async (c) => {
    const placement = c.req.query("placement") ?? "home";
    if (!["home", "search", "product"].includes(placement)) {
      return c.json(errorEnvelope("invalid_request", "unknown placement", c.get("requestId")), 400);
    }
    const at = nowIso();
    const rows = await c.env.DB.prepare(
      `SELECT s.id, s.title, s.body, s.target_url, s.placement, s.product_id, s.starts_at, s.ends_at,
              p.name AS product_name, p.image_key AS product_image_key
       FROM sponsored_cards s LEFT JOIN products p ON p.id=s.product_id
       WHERE s.status='approved' AND s.placement=?
         AND (s.starts_at IS NULL OR s.starts_at<=?)
         AND (s.ends_at IS NULL OR s.ends_at>=?)
       ORDER BY s.created_at DESC LIMIT 6`,
    )
      .bind(placement, at, at)
      .all<Record<string, unknown>>();
    return c.json({ items: rows.results });
  })
  .get("/brands", async (c) => {
    const rows = await c.env.DB.prepare("SELECT brand, COUNT(*) AS count FROM products WHERE active=1 GROUP BY brand ORDER BY brand").all<{
      brand: string;
      count: number;
    }>();
    return c.json({ items: rows.results });
  })
  .get("/classes", async (c) => {
    const rows = await c.env.DB.prepare("SELECT id, name, department FROM product_classes ORDER BY department, name").all<{
      id: string;
      name: string;
      department: string;
    }>();
    return c.json({ items: rows.results });
  })
  .get("/templates", async (c) => {
    const stored = await c.env.DB.prepare("SELECT id, status, validated_role, validated_at, definition_json FROM templates").all<{
      id: string;
      status: string;
      validated_role: string | null;
      validated_at: string | null;
      definition_json: string;
    }>();
    const states = new Map(stored.results.filter((row) => row.status === "validated").map((row) => [row.id, row]));
    const items = await Promise.all(
      templateDefinitions.map(async (definition) => {
        const state = states.get(definition.id);
        if (!state) return null;
        const plan = planWithStore(definition.id, {}, readStored(state.definition_json));
        if (!plan) return null;
        const enriched = await enrichPlan(c.env.DB, plan);
        return {
          id: definition.id,
          name: plan.template.name,
          description: plan.template.description,
          status: state.status,
          validatedRole: state.validated_role,
          validatedAt: state.validated_at,
          inputs: plan.template.inputs.map((input) => ({ ...input, value: plan.inputs[input.key] ?? input.value })),
          lines: enriched.lines,
          completeness: enriched.completeness,
        };
      }),
    );
    return c.json({ items: items.filter((item) => item !== null) });
  })
  .get("/templates/:id", async (c) => {
    const id = c.req.param("id");
    const state = await c.env.DB.prepare("SELECT status, validated_role, validated_at, definition_json FROM templates WHERE id=?")
      .bind(id)
      .first<{ status: string; validated_role: string | null; validated_at: string | null; definition_json: string }>();
    if (state?.status !== "validated") return c.json(errorEnvelope("not_found", "template not found", c.get("requestId")), 404);
    const plan = planWithStore(id, templateValues(id, c.req.query()), readStored(state.definition_json));
    if (!plan) return c.json(errorEnvelope("not_found", "template not found", c.get("requestId")), 404);
    return c.json({
      id: plan.template.id,
      name: plan.template.name,
      description: plan.template.description,
      status: state.status,
      validatedRole: state.validated_role,
      validatedAt: state.validated_at,
      inputs: plan.template.inputs.map((input) => ({ ...input, value: plan.inputs[input.key] ?? input.value })),
      values: plan.inputs,
      lines: (await enrichPlan(c.env.DB, plan)).lines,
      completeness: plan.completeness,
    });
  })
  .get("/products/:id", async (c) => {
    const id = c.req.param("id");
    const row = await c.env.DB.prepare(
      "SELECT p.*, c.name AS class_name, c.image_key AS class_image_key FROM products p JOIN product_classes c ON c.id=p.class_id WHERE p.id=? AND p.active=1",
    )
      .bind(id)
      .first<ProductWithSpecs>();
    if (!row) return c.json(errorEnvelope("not_found", "product not found", c.get("requestId")), 404);

    const [specs, related, reviews, reviewStats] = await Promise.all([
      c.env.DB.prepare("SELECT label, value FROM product_specs WHERE product_id=? ORDER BY sort")
        .bind(id)
        .all<{ label: string; value: string }>(),
      c.env.DB.prepare(
        `SELECT p.*, c.name AS class_name, c.image_key AS class_image_key FROM product_relations r
         JOIN products p ON p.id=r.related_id JOIN product_classes c ON c.id=p.class_id
         WHERE r.product_id=? AND p.active=1 LIMIT 8`,
      )
        .bind(id)
        .all<ProductRow>(),
      c.env.DB.prepare(
        "SELECT id, rating, title, body, created_at FROM product_reviews WHERE product_id=? AND status='approved' ORDER BY created_at DESC LIMIT 20",
      )
        .bind(id)
        .all<{ id: string; rating: number; title: string | null; body: string; created_at: string }>(),
      c.env.DB.prepare("SELECT COUNT(*) AS count, AVG(rating) AS average FROM product_reviews WHERE product_id=? AND status='approved'")
        .bind(id)
        .first<{ count: number; average: number | null }>(),
    ]);
    const ratingCount = Number(reviewStats?.count ?? 0);
    const ratingAverage = reviewStats?.average ?? null;
    return c.json({
      ...mapProduct(row),
      specs: specs.results,
      related: related.results.map(mapProduct),
      reviews: reviews.results.map((review) => ({
        id: review.id,
        rating: review.rating,
        title: review.title,
        body: review.body,
        createdAt: review.created_at,
      })),
      ratingAverage,
      ratingCount,
      datasheetUrl: row.datasheet_key ? `/v1/catalogue/products/${id}/datasheet` : null,
    });
  })
  .get("/products/:id/reviews", async (c) => {
    const id = c.req.param("id");
    const rows = await c.env.DB.prepare(
      "SELECT id, rating, title, body, created_at FROM product_reviews WHERE product_id=? AND status='approved' ORDER BY created_at DESC LIMIT 20",
    )
      .bind(id)
      .all<{ id: string; rating: number; title: string | null; body: string; created_at: string }>();
    const count = rows.results.length;
    return c.json({
      items: rows.results.map((review) => ({
        id: review.id,
        rating: review.rating,
        title: review.title,
        body: review.body,
        createdAt: review.created_at,
      })),
      average: count === 0 ? null : rows.results.reduce((total, review) => total + review.rating, 0) / count,
      count,
    });
  })
  .get("/products/:id/datasheet", async (c) => {
    const id = c.req.param("id");
    const row = await c.env.DB.prepare("SELECT datasheet_key FROM products WHERE id=? AND active=1")
      .bind(id)
      .first<{ datasheet_key: string | null }>();
    if (!row?.datasheet_key) return c.json(errorEnvelope("not_found", "datasheet not found", c.get("requestId")), 404);
    const object = await c.env.ASSETS?.get(row.datasheet_key);
    if (!object) return c.json(errorEnvelope("not_found", "datasheet not found", c.get("requestId")), 404);
    return new Response(object.body, {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `inline; filename="${id.replace(/[^a-z0-9_-]/gi, "")}.pdf"`,
        "cache-control": "public, max-age=3600",
        "content-length": String(object.size),
      },
    });
  })
  .get("/admin/products", requireAction("image"), async (c) => {
    const [products, specs] = await Promise.all([
      c.env.DB.prepare(
        "SELECT p.*, c.name AS class_name, c.image_key AS class_image_key FROM products p JOIN product_classes c ON c.id=p.class_id ORDER BY p.department, p.name LIMIT 500",
      ).all<ProductRow>(),
      c.env.DB.prepare("SELECT product_id, label, value, sort FROM product_specs ORDER BY product_id, sort").all<{
        product_id: string;
        label: string;
        value: string;
        sort: number;
      }>(),
    ]);
    const byProduct = new Map<string, { label: string; value: string }[]>();
    for (const spec of specs.results) {
      const rows = byProduct.get(spec.product_id) ?? [];
      rows.push({ label: spec.label, value: spec.value });
      byProduct.set(spec.product_id, rows);
    }
    return c.json({
      items: products.results.map((row) => ({
        ...mapProduct(row),
        datasheetKey: row.datasheet_key ?? null,
        specs: byProduct.get(row.id) ?? [],
      })),
    });
  })
  .put("/admin/products/:id/specs", requireAction("image"), async (c) => {
    const id = c.req.param("id");
    const exists = await c.env.DB.prepare("SELECT id FROM products WHERE id=?").bind(id).first<{ id: string }>();
    if (!exists) return c.json(errorEnvelope("not_found", "product not found", c.get("requestId")), 404);
    const body = (await c.req.json().catch(() => null)) as { specs?: { label?: unknown; value?: unknown }[] } | null;
    if (!Array.isArray(body?.specs) || body.specs.length > 40) {
      return c.json(errorEnvelope("invalid_request", "specs must be an array of at most 40 rows", c.get("requestId")), 400);
    }
    const seen = new Set<string>();
    const specs = body.specs.flatMap((row) => {
      const label = typeof row.label === "string" ? row.label.trim().slice(0, 60) : "";
      const value = typeof row.value === "string" ? row.value.trim().slice(0, 200) : "";
      if (!label || !value || seen.has(label)) return [];
      seen.add(label);
      return [{ label, value }];
    });
    const statements = [c.env.DB.prepare("DELETE FROM product_specs WHERE product_id=?").bind(id)];
    specs.forEach((spec, index) => {
      statements.push(
        c.env.DB.prepare("INSERT INTO product_specs (product_id, sort, label, value) VALUES (?,?,?,?)").bind(
          id,
          index,
          spec.label,
          spec.value,
        ),
      );
    });
    await c.env.DB.batch(statements);
    const who = actor(c);
    await audit(c.env.DB, {
      actorId: who.id,
      actorRole: who.role,
      action: "product.specs_updated",
      entity: "product",
      entityId: id,
      detail: { rows: specs.length },
    });
    return c.json({ specs });
  })
  .put("/admin/products/:id/datasheet", requireAction("image"), async (c) => {
    const id = c.req.param("id");
    const existing = await c.env.DB.prepare("SELECT id, datasheet_key FROM products WHERE id=?")
      .bind(id)
      .first<{ id: string; datasheet_key: string | null }>();
    if (!existing) return c.json(errorEnvelope("not_found", "product not found", c.get("requestId")), 404);
    if (!(c.req.header("content-type") ?? "").toLowerCase().startsWith("application/pdf")) {
      return c.json(errorEnvelope("invalid_request", "datasheet must be a PDF", c.get("requestId")), 415);
    }
    const bytes = await c.req.arrayBuffer();
    if (bytes.byteLength === 0) return c.json(errorEnvelope("invalid_request", "datasheet is empty", c.get("requestId")), 400);
    if (bytes.byteLength > MAX_DATASHEET_BYTES) {
      return c.json(errorEnvelope("invalid_request", "datasheet must be 8 MB or smaller", c.get("requestId")), 413);
    }
    if (!c.env.ASSETS) return c.json(errorEnvelope("internal_error", "datasheet storage is not configured", c.get("requestId")), 503);
    const key = `datasheets/${id}/${crypto.randomUUID()}.pdf`;
    await c.env.ASSETS.put(key, bytes, { httpMetadata: { contentType: "application/pdf" } });
    await c.env.DB.prepare("UPDATE products SET datasheet_key=? WHERE id=?").bind(key, id).run();
    if (existing.datasheet_key) await c.env.ASSETS.delete(existing.datasheet_key);
    const who = actor(c);
    await audit(c.env.DB, {
      actorId: who.id,
      actorRole: who.role,
      action: "product.datasheet_updated",
      entity: "product",
      entityId: id,
      detail: { datasheetKey: key, bytes: bytes.byteLength },
    });
    return c.json({ datasheetKey: key, datasheetUrl: `/v1/catalogue/products/${id}/datasheet` }, 201);
  })
  .get("/rails", async (c) => {
    const recent = (c.req.query("recent") ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter((id) => /^[a-z0-9_-]{1,40}$/i.test(id))
      .slice(0, 8);
    return c.json({ items: await loadRails(c.env.DB, recent) });
  })
  .get("/images/*", async (c) => {
    const key = c.req.path.slice(c.req.path.indexOf("/images/") + "/images/".length);
    if (!/^(?:products|classes)\/[a-z0-9_-]+\/[a-z0-9-]+\.(?:jpg|png|webp|avif)$/i.test(key) || key.includes("..")) {
      return c.json(errorEnvelope("not_found", "image not found", c.get("requestId")), 404);
    }
    const object = await c.env.ASSETS?.get(key);
    if (!object) return c.json(errorEnvelope("not_found", "image not found", c.get("requestId")), 404);
    const headers = new Headers({
      "content-type": object.httpMetadata?.contentType ?? "application/octet-stream",
      "cache-control": "public, max-age=86400, immutable",
      "content-length": String(object.size),
      "cross-origin-resource-policy": "cross-origin",
    });
    if (object.httpEtag) headers.set("etag", object.httpEtag);
    return new Response(object.body, { headers });
  })
  .post("/products/:id/image", requireAction("image"), async (c) => {
    const id = c.req.param("id");
    const existing = await c.env.DB.prepare("SELECT id, image_key FROM products WHERE id=?")
      .bind(id)
      .first<{ id: string; image_key: string | null }>();
    if (!existing) return c.json(errorEnvelope("not_found", "product not found", c.get("requestId")), 404);
    const image = await readImage(c);
    if (image instanceof Response) return image;
    const key = `products/${id}/${crypto.randomUUID()}.${image.ext}`;
    if (!(await storeImage(c.env, key, image.bytes, image.contentType))) {
      return c.json(errorEnvelope("internal_error", "image storage is not configured", c.get("requestId")), 503);
    }
    await c.env.DB.prepare("UPDATE products SET image_key=? WHERE id=?").bind(key, id).run();
    if (existing.image_key) await c.env.ASSETS?.delete(existing.image_key);
    const who = actor(c);
    await audit(c.env.DB, {
      actorId: who.id,
      actorRole: who.role,
      action: "product.image_updated",
      entity: "product",
      entityId: id,
      detail: { imageKey: key },
    });
    return c.json({ imageKey: key }, 201);
  })
  .post("/classes/:id/image", requireManagement, async (c) => {
    const id = c.req.param("id");
    const existing = await c.env.DB.prepare("SELECT id, image_key FROM product_classes WHERE id=?")
      .bind(id)
      .first<{ id: string; image_key: string | null }>();
    if (!existing) return c.json(errorEnvelope("not_found", "class not found", c.get("requestId")), 404);
    const image = await readImage(c);
    if (image instanceof Response) return image;
    const key = `classes/${id}/${crypto.randomUUID()}.${image.ext}`;
    if (!(await storeImage(c.env, key, image.bytes, image.contentType))) {
      return c.json(errorEnvelope("internal_error", "image storage is not configured", c.get("requestId")), 503);
    }
    await c.env.DB.prepare("UPDATE product_classes SET image_key=? WHERE id=?").bind(key, id).run();
    if (existing.image_key) await c.env.ASSETS?.delete(existing.image_key);
    const who = actor(c);
    await audit(c.env.DB, {
      actorId: who.id,
      actorRole: who.role,
      action: "class.image_updated",
      entity: "product_class",
      entityId: id,
      detail: { imageKey: key },
    });
    return c.json({ imageKey: key }, 201);
  });
