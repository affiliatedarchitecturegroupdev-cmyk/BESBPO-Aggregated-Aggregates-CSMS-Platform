import type { ProductDto, StaffRole } from "@csms/shared";

export const nowIso = (): string => new Date().toISOString();

export const newId = (prefix: string): string => `${prefix}_${crypto.randomUUID()}`;

/** Human-readable order reference: AA-YYYYMMDD-XXXXX. Always our own reference, never the lender's. */
export function orderRef(now = new Date()): string {
  const date = now.toISOString().slice(0, 10).replaceAll("-", "");
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(5));
  const suffix = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
  return `AA-${date}-${suffix}`;
}

export interface AuditEntry {
  actorId: string | null;
  actorRole: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  detail?: Record<string, unknown>;
}

/** Every staff mutation writes here. Detail must never contain personal data. */
export async function audit(db: D1Database, entry: AuditEntry): Promise<void> {
  await db
    .prepare("INSERT INTO audit_log (id, at, actor_id, actor_role, action, entity, entity_id, detail_json) VALUES (?,?,?,?,?,?,?,?)")
    .bind(
      newId("aud"),
      nowIso(),
      entry.actorId,
      entry.actorRole,
      entry.action,
      entry.entity,
      entry.entityId,
      entry.detail ? JSON.stringify(entry.detail) : null,
    )
    .run();
}

export interface ProductRow {
  id: string;
  class_id: string;
  class_name?: string;
  class_image_key?: string | null;
  supplier_id: string | null;
  name: string;
  spec: string | null;
  unit: string;
  step: number;
  base_price_cents: number;
  heavy: number;
  pargo_eligible: number;
  department: string;
  brand: string;
  image_key: string | null;
  datasheet_key?: string | null;
}

export const mapProduct = (row: ProductRow): ProductDto => ({
  id: row.id,
  classId: row.class_id,
  ...(row.class_name ? { className: row.class_name } : {}),
  supplierId: row.supplier_id,
  name: row.name,
  spec: row.spec,
  unit: row.unit,
  step: row.step,
  basePriceCents: row.base_price_cents,
  heavy: Boolean(row.heavy),
  pargoEligible: Boolean(row.pargo_eligible),
  department: row.department,
  brand: row.brand,
  imageKey: row.image_key,
  classImageKey: row.class_image_key ?? null,
});

/** The customer/staff row must exist before any FK that points at users. */
export async function upsertUser(
  db: D1Database,
  user: { id: string; email?: string; name?: string; mobile?: string; role?: StaffRole },
): Promise<void> {
  const existing = await db.prepare("SELECT id FROM users WHERE id=?").bind(user.id).first<{ id: string }>();
  if (existing) return;
  await db
    .prepare("INSERT INTO users (id, auth_id, email, mobile, full_name, created_at) VALUES (?,?,?,?,?,?)")
    .bind(user.id, user.id, user.email ?? `${user.id}@session.invalid`, user.mobile ?? null, user.name ?? null, nowIso())
    .run();
  if (user.role) {
    await db.prepare("INSERT INTO staff (user_id, role, active, totp_enrolled) VALUES (?,?,1,1)").bind(user.id, user.role).run();
  }
}

export async function readSetting<T>(db: D1Database, key: string): Promise<T | null> {
  const row = await db.prepare("SELECT value_json FROM settings WHERE key=?").bind(key).first<{ value_json: string }>();
  if (!row) return null;
  try {
    return JSON.parse(row.value_json) as T;
  } catch {
    return null;
  }
}

export async function writeSetting(db: D1Database, key: string, value: unknown, actorId: string): Promise<void> {
  await db
    .prepare(
      "INSERT INTO settings (key, value_json, updated_by, updated_at) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json, updated_by=excluded.updated_by, updated_at=excluded.updated_at",
    )
    .bind(key, JSON.stringify(value), actorId, nowIso())
    .run();
}
