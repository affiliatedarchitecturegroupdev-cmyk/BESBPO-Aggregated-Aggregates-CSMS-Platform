import type { ProductDto, SupplierAdmin, SupplierContent, SupplierPage, SupplierSummary } from "@csms/shared";
import { audit, mapProduct, newId, nowIso, type ProductRow } from "./db.ts";

export class SupplierError extends Error {
  status: 400 | 404 | 409;
  code: "invalid_request" | "not_found" | "conflict";
  constructor(status: 400 | 404 | 409, code: "invalid_request" | "not_found" | "conflict", message: string) {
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

export interface SupplierApplicationInput {
  legalName: string;
  tradingName?: string;
  regNumber: string;
  vatNumber?: string;
  contactName: string;
  contactEmail: string;
  contactMobile: string;
  address?: string;
  categories?: string;
  orderChannel: "email" | "whatsapp" | "portal";
  orderContact?: string;
  websiteUrl?: string;
}

export interface PublicSupplierApplication {
  id: string;
  status: string;
  legalName: string;
  tradingName: string | null;
  regNumber: string;
  contactName: string;
  contactEmail: string;
  contactMobile: string;
  agreementVersion: string | null;
  agreementSignedAt: string | null;
  bankStatus: string;
  bankName: string | null;
  bankAccountLast4: string | null;
  bankVerifiedAt: string | null;
  supplierId: string | null;
  createdAt: string;
}

export interface AdminSupplierApplication extends PublicSupplierApplication {
  vatNumber: string | null;
  address: string | null;
  categories: string | null;
  orderChannel: string;
  orderContact: string | null;
  websiteUrl: string | null;
  agreementSignatureName: string | null;
  bankAccountHolder: string | null;
  bankBranchCode: string | null;
  bankAccountType: string | null;
  bankProofReference: string | null;
  bankNote: string | null;
  bankVerifiedBy: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  rejectionNote: string | null;
  updatedAt: string;
}

interface ApplicationRow {
  id: string;
  status: string;
  legal_name: string;
  trading_name: string | null;
  reg_number: string;
  vat_number: string | null;
  contact_name: string;
  contact_email: string;
  contact_mobile: string;
  address: string | null;
  categories: string | null;
  order_channel: string;
  order_contact: string | null;
  website_url: string | null;
  agreement_version: string | null;
  agreement_signature_name: string | null;
  agreement_signed_at: string | null;
  bank_account_holder: string | null;
  bank_name: string | null;
  bank_account_last4: string | null;
  bank_branch_code: string | null;
  bank_account_type: string | null;
  bank_proof_reference: string | null;
  bank_status: string;
  bank_note: string | null;
  bank_verified_at: string | null;
  bank_verified_by: string | null;
  supplier_id: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  rejection_note: string | null;
  created_at: string;
  updated_at: string;
}

const mapPublicApplication = (row: ApplicationRow): PublicSupplierApplication => ({
  id: row.id,
  status: row.status,
  legalName: row.legal_name,
  tradingName: row.trading_name,
  regNumber: row.reg_number,
  contactName: row.contact_name,
  contactEmail: row.contact_email,
  contactMobile: row.contact_mobile,
  agreementVersion: row.agreement_version,
  agreementSignedAt: row.agreement_signed_at,
  bankStatus: row.bank_status,
  bankName: row.bank_name,
  bankAccountLast4: row.bank_account_last4,
  bankVerifiedAt: row.bank_verified_at,
  supplierId: row.supplier_id,
  createdAt: row.created_at,
});

const mapAdminApplication = (row: ApplicationRow): AdminSupplierApplication => ({
  ...mapPublicApplication(row),
  vatNumber: row.vat_number,
  address: row.address,
  categories: row.categories,
  orderChannel: row.order_channel,
  orderContact: row.order_contact,
  websiteUrl: row.website_url,
  agreementSignatureName: row.agreement_signature_name,
  bankAccountHolder: row.bank_account_holder,
  bankBranchCode: row.bank_branch_code,
  bankAccountType: row.bank_account_type,
  bankProofReference: row.bank_proof_reference,
  bankNote: row.bank_note,
  bankVerifiedBy: row.bank_verified_by,
  reviewedBy: row.reviewed_by,
  reviewedAt: row.reviewed_at,
  rejectionNote: row.rejection_note,
  updatedAt: row.updated_at,
});

const hashApplicationToken = async (token: string): Promise<string> => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
};

const applicationToken = (): string => `${crypto.randomUUID().replaceAll("-", "")}${crypto.randomUUID().replaceAll("-", "")}`;

const findApplicationByToken = async (db: D1Database, token: string): Promise<ApplicationRow | null> => {
  const hash = await hashApplicationToken(token);
  return db.prepare("SELECT * FROM supplier_applications WHERE token_hash=?").bind(hash).first<ApplicationRow>();
};

const findApplicationById = async (db: D1Database, id: string): Promise<ApplicationRow | null> =>
  db.prepare("SELECT * FROM supplier_applications WHERE id=?").bind(id).first<ApplicationRow>();

export async function createSupplierApplication(
  db: D1Database,
  input: SupplierApplicationInput,
): Promise<{ application: PublicSupplierApplication; token: string }> {
  const id = newId("sap");
  const token = applicationToken();
  const at = nowIso();
  await db
    .prepare(
      `INSERT INTO supplier_applications (
        id, token_hash, status, legal_name, trading_name, reg_number, vat_number, contact_name, contact_email,
        contact_mobile, address, categories, order_channel, order_contact, website_url, created_at, updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .bind(
      id,
      await hashApplicationToken(token),
      "draft",
      input.legalName,
      input.tradingName ?? null,
      input.regNumber,
      input.vatNumber ?? null,
      input.contactName,
      input.contactEmail,
      input.contactMobile,
      input.address ?? null,
      input.categories ?? null,
      input.orderChannel,
      input.orderContact ?? null,
      input.websiteUrl ?? null,
      at,
      at,
    )
    .run();
  await audit(db, {
    actorId: id,
    actorRole: "supplier",
    action: "supplier_application.created",
    entity: "supplier_application",
    entityId: id,
    detail: { orderChannel: input.orderChannel },
  });
  const row = await findApplicationById(db, id);
  if (!row) throw new SupplierError(404, "not_found", "supplier application not found");
  return { application: mapPublicApplication(row), token };
}

export async function getSupplierApplication(db: D1Database, token: string): Promise<PublicSupplierApplication> {
  const row = await findApplicationByToken(db, token);
  if (!row) throw new SupplierError(404, "not_found", "supplier application not found");
  return mapPublicApplication(row);
}

export async function signSupplierAgreement(
  db: D1Database,
  token: string,
  input: { signatureName: string; agreementVersion: string; accepted: boolean },
  meta: { ip: string; userAgent: string },
): Promise<PublicSupplierApplication> {
  if (!input.accepted) throw new SupplierError(400, "invalid_request", "the supplier agreement must be accepted");
  const row = await findApplicationByToken(db, token);
  if (!row) throw new SupplierError(404, "not_found", "supplier application not found");
  if (row.status === "approved" || row.status === "rejected") {
    throw new SupplierError(409, "conflict", "this application is already closed");
  }
  if (row.agreement_signed_at) throw new SupplierError(409, "conflict", "the agreement is already signed");
  const at = nowIso();
  await db
    .prepare(
      `UPDATE supplier_applications SET status=?, agreement_version=?, agreement_signature_name=?, agreement_signed_at=?,
       agreement_ip=?, agreement_user_agent=?, updated_at=? WHERE id=?`,
    )
    .bind(
      row.bank_status === "submitted" ? "bank_submitted" : "agreement_signed",
      input.agreementVersion,
      input.signatureName,
      at,
      meta.ip,
      meta.userAgent,
      at,
      row.id,
    )
    .run();
  await audit(db, {
    actorId: row.id,
    actorRole: "supplier",
    action: "supplier_application.agreement_signed",
    entity: "supplier_application",
    entityId: row.id,
    detail: { agreementVersion: input.agreementVersion },
  });
  return getSupplierApplication(db, token);
}

export async function submitSupplierBank(
  db: D1Database,
  token: string,
  input: {
    accountHolder: string;
    bankName: string;
    accountNumber: string;
    branchCode: string;
    accountType: string;
    proofReference: string;
  },
): Promise<PublicSupplierApplication> {
  const row = await findApplicationByToken(db, token);
  if (!row) throw new SupplierError(404, "not_found", "supplier application not found");
  if (row.status === "approved" || row.status === "rejected") {
    throw new SupplierError(409, "conflict", "this application is already closed");
  }
  if (!row.agreement_signed_at) {
    throw new SupplierError(409, "conflict", "sign the supplier agreement before submitting bank details");
  }
  if (row.bank_status === "verified") throw new SupplierError(409, "conflict", "the bank account is already verified");
  const at = nowIso();
  // Only the last four digits are retained; the full account number never lands in D1 or the audit log.
  await db
    .prepare(
      `UPDATE supplier_applications SET status='bank_submitted', bank_account_holder=?, bank_name=?, bank_account_last4=?,
       bank_branch_code=?, bank_account_type=?, bank_proof_reference=?, bank_status='submitted', bank_submitted_at=?,
       bank_note=NULL, updated_at=? WHERE id=?`,
    )
    .bind(
      input.accountHolder,
      input.bankName,
      input.accountNumber.slice(-4),
      input.branchCode,
      input.accountType,
      input.proofReference,
      at,
      at,
      row.id,
    )
    .run();
  await audit(db, {
    actorId: row.id,
    actorRole: "supplier",
    action: "supplier_application.bank_submitted",
    entity: "supplier_application",
    entityId: row.id,
    detail: { bankName: input.bankName, accountLast4: input.accountNumber.slice(-4) },
  });
  return getSupplierApplication(db, token);
}

export async function adminListSupplierApplications(db: D1Database): Promise<AdminSupplierApplication[]> {
  const rows = await db
    .prepare(
      "SELECT * FROM supplier_applications ORDER BY CASE status WHEN 'bank_verified' THEN 0 WHEN 'bank_submitted' THEN 1 ELSE 2 END, created_at DESC LIMIT 200",
    )
    .all<ApplicationRow>();
  return rows.results.map(mapAdminApplication);
}

export async function verifySupplierBank(
  db: D1Database,
  id: string,
  decision: "verify" | "reject",
  reference: string | undefined,
  note: string | undefined,
  verifiedBy: string,
): Promise<AdminSupplierApplication> {
  const row = await findApplicationById(db, id);
  if (!row) throw new SupplierError(404, "not_found", "supplier application not found");
  if (row.bank_status !== "submitted") throw new SupplierError(409, "conflict", "there is no bank submission to verify");
  const at = nowIso();
  const verified = decision === "verify";
  await db
    .prepare(
      `UPDATE supplier_applications SET bank_status=?, status=?, bank_verified_at=?, bank_verified_by=?, bank_note=?, updated_at=?
       WHERE id=?`,
    )
    .bind(
      verified ? "verified" : "rejected",
      verified ? "bank_verified" : "agreement_signed",
      verified ? at : null,
      verified ? verifiedBy : null,
      [reference, note].filter(Boolean).join(" · ") || null,
      at,
      id,
    )
    .run();
  await audit(db, {
    actorId: verifiedBy,
    actorRole: "staff",
    action: `supplier_application.bank_${verified ? "verified" : "rejected"}`,
    entity: "supplier_application",
    entityId: id,
    detail: { reference: reference ?? null },
  });
  const updated = await findApplicationById(db, id);
  if (!updated) throw new SupplierError(404, "not_found", "supplier application not found");
  return mapAdminApplication(updated);
}

export async function reviewSupplierApplication(
  db: D1Database,
  id: string,
  decision: "approve" | "reject",
  note: string | undefined,
  reviewedBy: string,
): Promise<AdminSupplierApplication> {
  const row = await findApplicationById(db, id);
  if (!row) throw new SupplierError(404, "not_found", "supplier application not found");
  if (row.status === "approved" || row.status === "rejected") {
    throw new SupplierError(409, "conflict", "this application is already closed");
  }
  const at = nowIso();
  if (decision === "reject") {
    await db
      .prepare(
        "UPDATE supplier_applications SET status='rejected', reviewed_by=?, reviewed_at=?, rejection_note=?, updated_at=? WHERE id=?",
      )
      .bind(reviewedBy, at, note ?? null, at, id)
      .run();
    await audit(db, {
      actorId: reviewedBy,
      actorRole: "staff",
      action: "supplier_application.rejected",
      entity: "supplier_application",
      entityId: id,
      detail: { note: note ?? null },
    });
    const rejected = await findApplicationById(db, id);
    if (!rejected) throw new SupplierError(404, "not_found", "supplier application not found");
    return mapAdminApplication(rejected);
  }

  if (row.status !== "bank_verified" || !row.agreement_signed_at || row.bank_status !== "verified") {
    throw new SupplierError(409, "conflict", "a signed agreement and a verified bank account are required before approval");
  }
  const supplierId = newId("sup");
  await db.batch([
    db
      .prepare(
        `INSERT INTO suppliers (id, legal_name, reg_number, vat_number, status, agreement_signed_at, bank_verified_at, order_channel, order_contact)
         VALUES (?,?,?,?, 'onboarding', ?,?,?,?)`,
      )
      .bind(
        supplierId,
        row.legal_name,
        row.reg_number,
        row.vat_number,
        row.agreement_signed_at,
        row.bank_verified_at,
        row.order_channel,
        row.order_contact,
      ),
    db
      .prepare(
        "UPDATE supplier_applications SET status='approved', supplier_id=?, reviewed_by=?, reviewed_at=?, rejection_note=NULL, updated_at=? WHERE id=?",
      )
      .bind(supplierId, reviewedBy, at, at, id),
  ]);
  await audit(db, {
    actorId: reviewedBy,
    actorRole: "staff",
    action: "supplier_application.approved",
    entity: "supplier_application",
    entityId: id,
    detail: { supplierId },
  });
  const approved = await findApplicationById(db, id);
  if (!approved) throw new SupplierError(404, "not_found", "supplier application not found");
  return mapAdminApplication(approved);
}

export async function setSupplierStatus(
  db: D1Database,
  supplierId: string,
  status: "onboarding" | "active" | "suspended" | "ended",
  actorId: string,
): Promise<{ id: string; status: string }> {
  const supplier = await db
    .prepare("SELECT id, status, agreement_signed_at, bank_verified_at FROM suppliers WHERE id=?")
    .bind(supplierId)
    .first<{ id: string; status: string; agreement_signed_at: string | null; bank_verified_at: string | null }>();
  if (!supplier) throw new SupplierError(404, "not_found", "supplier not found");
  if (status === "active" && (!supplier.agreement_signed_at || !supplier.bank_verified_at)) {
    throw new SupplierError(409, "conflict", "a supplier cannot go live without a signed agreement and a verified bank account");
  }
  await db.prepare("UPDATE suppliers SET status=? WHERE id=?").bind(status, supplier.id).run();
  await audit(db, {
    actorId,
    actorRole: "staff",
    action: `supplier.status_${status}`,
    entity: "supplier",
    entityId: supplier.id,
    detail: { from: supplier.status, to: status },
  });
  return { id: supplier.id, status };
}
