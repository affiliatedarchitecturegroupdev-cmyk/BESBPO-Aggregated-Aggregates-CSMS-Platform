import type { ProductDto, SupplierAdmin, SupplierContent, SupplierPage, SupplierSummary } from "@csms/shared";
import { audit, mapProduct, newId, nowIso, type ProductRow } from "./db.ts";

export class SupplierError extends Error {
  status: 404 | 409;
  code: "not_found" | "conflict";
  constructor(status: 404 | 409, code: "not_found" | "conflict", message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

interface SupplierRow {
  id: string;
  legal_name: string;
  status: string;
  slug: string | null;
  public_name: string | null;
  tagline: string | null;
  description: string | null;
  logo_key: string | null;
  website_url: string | null;
  public_status: string;
  order_channel: string | null;
  bank_verified_at: string | null;
  product_count: number;
}

interface ContentRow {
  id: string;
  supplier_id: string;
  supplier_name?: string;
  status: "pending" | "approved" | "rejected";
  headline: string;
  body: string;
  submitted_by: string | null;
  reviewed_by: string | null;
  review_note: string | null;
  created_at: string;
  reviewed_at: string | null;
}

const mapContent = (row: ContentRow): SupplierContent => ({
  id: row.id,
  supplierId: row.supplier_id,
  ...(row.supplier_name ? { supplierName: row.supplier_name } : {}),
  headline: row.headline,
  body: row.body,
  status: row.status,
  ...(row.submitted_by ? { submittedBy: row.submitted_by } : {}),
  ...(row.reviewed_by ? { reviewedBy: row.reviewed_by } : {}),
  ...(row.review_note ? { reviewNote: row.review_note } : {}),
  createdAt: row.created_at,
  ...(row.reviewed_at ? { reviewedAt: row.reviewed_at } : {}),
});

const supplierColumns = `s.id, s.legal_name, s.status, s.slug, s.public_name, s.tagline, s.description,
  s.logo_key, s.website_url, s.public_status, s.order_channel, s.bank_verified_at,
  (SELECT COUNT(*) FROM products p WHERE p.supplier_id=s.id AND p.active=1) AS product_count`;
const supplierSelect = `SELECT ${supplierColumns} FROM suppliers s`;

export async function listPublishedSuppliers(db: D1Database): Promise<SupplierSummary[]> {
  const rows = await db
    .prepare(
      `${supplierSelect} WHERE s.status='active' AND s.public_status='published' AND s.slug IS NOT NULL ORDER BY s.public_name, s.legal_name`,
    )
    .all<SupplierRow>();
  return rows.results.map((row) => ({
    id: row.id,
    slug: row.slug ?? "",
    name: row.public_name ?? row.legal_name,
    ...(row.tagline ? { tagline: row.tagline } : {}),
    ...(row.description ? { description: row.description } : {}),
    ...(row.logo_key ? { logoKey: row.logo_key } : {}),
    productCount: row.product_count,
  }));
}

export async function getPublishedSupplier(db: D1Database, slug: string): Promise<SupplierPage | null> {
  const row = await db
    .prepare(`${supplierSelect} WHERE s.status='active' AND s.public_status='published' AND s.slug=?`)
    .bind(slug)
    .first<SupplierRow>();
  if (!row) return null;
  const [products, content] = await Promise.all([
    db
      .prepare(
        `SELECT p.*, c.name AS class_name, c.image_key AS class_image_key
         FROM products p JOIN product_classes c ON c.id=p.class_id
         WHERE p.supplier_id=? AND p.active=1 ORDER BY p.department, p.name`,
      )
      .bind(row.id)
      .all<ProductRow>(),
    db
      .prepare(
        `SELECT sc.id, sc.supplier_id, sc.status, sc.headline, sc.body, sc.submitted_by, sc.reviewed_by,
                sc.review_note, sc.created_at, sc.reviewed_at, s.legal_name AS supplier_name
         FROM supplier_content sc JOIN suppliers s ON s.id=sc.supplier_id
         WHERE sc.supplier_id=? AND sc.status='approved' ORDER BY sc.reviewed_at DESC, sc.created_at DESC LIMIT 1`,
      )
      .bind(row.id)
      .first<ContentRow>(),
  ]);
  const productDtos: ProductDto[] = products.results.map(mapProduct);
  return {
    id: row.id,
    slug: row.slug ?? "",
    name: row.public_name ?? row.legal_name,
    ...(row.tagline ? { tagline: row.tagline } : {}),
    ...(row.description ? { description: row.description } : {}),
    ...(row.logo_key ? { logoKey: row.logo_key } : {}),
    ...(row.website_url ? { websiteUrl: row.website_url } : {}),
    productCount: row.product_count,
    products: productDtos,
    ...(content ? { content: mapContent(content) } : {}),
  };
}

export async function adminListSuppliers(db: D1Database): Promise<SupplierAdmin[]> {
  const rows = await db
    .prepare(
      `SELECT ${supplierColumns},
       (SELECT COUNT(*) FROM supplier_content sc WHERE sc.supplier_id=s.id AND sc.status='pending') AS pending_content
       FROM suppliers s ORDER BY s.legal_name`,
    )
    .all<SupplierRow & { pending_content: number }>();
  return rows.results.map((row) => ({
    id: row.id,
    legalName: row.legal_name,
    status: row.status,
    ...(row.slug ? { slug: row.slug } : {}),
    ...(row.public_name ? { publicName: row.public_name } : {}),
    publicStatus: row.public_status,
    ...(row.order_channel ? { orderChannel: row.order_channel } : {}),
    ...(row.bank_verified_at ? { bankVerifiedAt: row.bank_verified_at } : {}),
    productCount: row.product_count,
    pendingContent: row.pending_content,
  }));
}

export async function listSupplierContent(db: D1Database, status: "pending" | "approved" | "rejected" | null): Promise<SupplierContent[]> {
  const rows = await db
    .prepare(
      `SELECT sc.id, sc.supplier_id, sc.status, sc.headline, sc.body, sc.submitted_by, sc.reviewed_by,
              sc.review_note, sc.created_at, sc.reviewed_at, s.legal_name AS supplier_name
       FROM supplier_content sc JOIN suppliers s ON s.id=sc.supplier_id
       ${status ? "WHERE sc.status=?" : ""}
       ORDER BY sc.created_at DESC LIMIT 200`,
    )
    .bind(...(status ? [status] : []))
    .all<ContentRow>();
  return rows.results.map(mapContent);
}

export async function submitSupplierContent(
  db: D1Database,
  supplierId: string,
  input: { headline: string; body: string },
  submittedBy: string,
): Promise<SupplierContent> {
  const supplier = await db
    .prepare("SELECT id, legal_name FROM suppliers WHERE id=?")
    .bind(supplierId)
    .first<{ id: string; legal_name: string }>();
  if (!supplier) throw new SupplierError(404, "not_found", "supplier not found");
  const id = newId("sc");
  const at = nowIso();
  await db
    .prepare("INSERT INTO supplier_content (id, supplier_id, status, headline, body, submitted_by, created_at) VALUES (?,?,?,?,?,?,?)")
    .bind(id, supplier.id, "pending", input.headline, input.body, submittedBy, at)
    .run();
  await audit(db, {
    actorId: submittedBy,
    actorRole: "staff",
    action: "supplier_content.submitted",
    entity: "supplier_content",
    entityId: id,
    detail: { supplierId: supplier.id },
  });
  return {
    id,
    supplierId: supplier.id,
    supplierName: supplier.legal_name,
    headline: input.headline,
    body: input.body,
    status: "pending",
    submittedBy,
    createdAt: at,
  };
}

export async function reviewSupplierContent(
  db: D1Database,
  id: string,
  decision: "approve" | "reject",
  note: string | undefined,
  reviewedBy: string,
): Promise<SupplierContent> {
  const row = await db
    .prepare(
      `SELECT sc.id, sc.supplier_id, sc.status, sc.headline, sc.body, sc.submitted_by, sc.reviewed_by,
              sc.review_note, sc.created_at, sc.reviewed_at, s.legal_name AS supplier_name
       FROM supplier_content sc JOIN suppliers s ON s.id=sc.supplier_id WHERE sc.id=?`,
    )
    .bind(id)
    .first<ContentRow>();
  if (!row) throw new SupplierError(404, "not_found", "supplier content not found");
  if (row.status !== "pending") throw new SupplierError(409, "conflict", "supplier content has already been reviewed");
  const status = decision === "approve" ? "approved" : "rejected";
  const at = nowIso();
  await db
    .prepare("UPDATE supplier_content SET status=?, reviewed_by=?, review_note=?, reviewed_at=? WHERE id=?")
    .bind(status, reviewedBy, note ?? null, at, id)
    .run();
  await audit(db, {
    actorId: reviewedBy,
    actorRole: "staff",
    action: `supplier_content.${status}`,
    entity: "supplier_content",
    entityId: id,
    detail: { supplierId: row.supplier_id },
  });
  return mapContent({ ...row, status, reviewed_by: reviewedBy, review_note: note ?? null, reviewed_at: at });
}

export async function setSupplierPublication(
  db: D1Database,
  supplierId: string,
  status: "draft" | "published",
  actorId: string,
): Promise<SupplierAdmin> {
  const supplier = await db
    .prepare("SELECT id, status, slug FROM suppliers WHERE id=?")
    .bind(supplierId)
    .first<{ id: string; status: string; slug: string | null }>();
  if (!supplier) throw new SupplierError(404, "not_found", "supplier not found");
  if (status === "published" && (supplier.status !== "active" || !supplier.slug)) {
    throw new SupplierError(409, "conflict", "a supplier needs an active status and a slug before it can be published");
  }
  await db.prepare("UPDATE suppliers SET public_status=? WHERE id=?").bind(status, supplier.id).run();
  await audit(db, {
    actorId,
    actorRole: "staff",
    action: `supplier.publication_${status}`,
    entity: "supplier",
    entityId: supplier.id,
    detail: { status },
  });
  const rows = await adminListSuppliers(db);
  const row = rows.find((item) => item.id === supplier.id);
  if (!row) throw new SupplierError(404, "not_found", "supplier not found");
  return row;
}
