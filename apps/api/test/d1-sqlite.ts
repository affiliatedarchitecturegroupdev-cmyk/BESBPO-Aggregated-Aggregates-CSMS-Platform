/**
 * Minimal D1 adapter over Node's built-in SQLite, so API tests exercise the real SQL,
 * migrations and constraints instead of mocking the database.
 */

import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

class Statement {
  private db: DatabaseSync;
  private sql: string;
  private params: unknown[] = [];
  constructor(db: DatabaseSync, sql: string) {
    this.db = db;
    this.sql = sql;
  }
  bind(...params: unknown[]) {
    this.params = params.map((p) => (p === undefined ? null : p));
    return this;
  }
  private rows(): Record<string, unknown>[] {
    return this.db.prepare(this.sql).all(...(this.params as never[])) as Record<string, unknown>[];
  }
  async all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: true; meta: Record<string, unknown> }> {
    return { results: this.rows() as T[], success: true, meta: {} };
  }
  async first<T = Record<string, unknown>>(column?: string): Promise<T | null> {
    const rows = this.rows();
    if (rows.length === 0) return null;
    const row = rows[0] as Record<string, unknown>;
    return (column ? row[column] : row) as T;
  }
  async run(): Promise<{ success: true; meta: { changes: number; last_row_id: number } }> {
    const result = this.db.prepare(this.sql).run(...(this.params as never[]));
    return { success: true, meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } };
  }
}

class D1 {
  db: DatabaseSync;
  constructor(db: DatabaseSync) {
    this.db = db;
  }
  prepare(sql: string) {
    return new Statement(this.db, sql) as unknown as D1PreparedStatement;
  }
  async batch(statements: D1PreparedStatement[]): Promise<unknown[]> {
    const out: unknown[] = [];
    this.db.exec("BEGIN");
    try {
      for (const statement of statements) out.push(await (statement as unknown as Statement).run());
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
    return out;
  }
}

export function freshD1(): D1Database {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys=ON");
  db.exec(read("../../../packages/db/migrations/0001_init.sql"));
  db.exec(read("../../../packages/db/migrations/0002_specs_coverage_delivery.sql"));
  db.exec(read("../../../packages/db/migrations/0003_jobs.sql"));
  db.exec(read("../../../packages/db/migrations/0004_merchandising.sql"));
  db.exec(read("../../../packages/db/migrations/0005_wishlist_cash_invoice.sql"));
  db.exec(read("../../../packages/db/migrations/0006_services_projects.sql"));
  db.exec(read("../../../packages/db/migrations/0007_invoice_imports.sql"));
  db.exec(read("../../../packages/db/migrations/0008_creators.sql"));
  db.exec(read("../../../packages/db/migrations/0009_portal_links.sql"));
  db.exec(read("../../../packages/db/migrations/0010_supplier_pages.sql"));
  db.exec(read("../../../packages/db/migrations/0011_email_verification.sql"));
  db.exec(read("../../../packages/db/migrations/0012_creator_payouts.sql"));
  db.exec(read("../../../packages/db/migrations/0013_email_outbox.sql"));
  db.exec(read("../../../packages/db/migrations/0014_notifications.sql"));
  db.exec(read("../../../packages/db/migrations/0015_consent.sql"));
  db.exec(read("../../../packages/db/migrations/0016_account.sql"));
  db.exec(read("../../../packages/db/migrations/0017_delivery_issues.sql"));
  db.exec(read("../../../packages/db/migrations/0018_order_unwinds.sql"));
  db.exec(read("../../../packages/db/migrations/0019_supplier_onboarding.sql"));
  db.exec(read("../../../packages/db/migrations/0020_supplier_order_sla.sql"));
  db.exec(read("../../../packages/db/migrations/0021_privacy_retention.sql"));
  db.exec(read("../../../packages/db/migrations/0022_product_reviews.sql"));
  db.exec(read("../../../packages/db/migrations/0023_order_returns.sql"));
  db.exec(read("../../../packages/db/migrations/0024_product_brands.sql"));
  db.exec(read("../../../packages/db/migrations/0025_sponsored_cards.sql"));
  db.exec(read("../../../packages/db/migrations/0026_guest_lookup_cart_reminders.sql"));
  db.exec(read("../../../packages/db/migrations/0027_loyalty_vouchers.sql"));
  db.exec(read("../../../packages/db/migrations/0028_session_revocation.sql"));
  db.exec(read("../../../packages/db/migrations/0029_case_studies.sql"));
  db.exec(read("../../../packages/db/migrations/0030_catalogue_rankings_alerts.sql"));
  db.exec(read("../../../packages/db/migrations/0031_legal_documents.sql"));
  db.exec(read("../../../packages/db/migrations/0032_support_tickets.sql"));
  db.exec(read("../../../packages/db/seed.sql"));
  db.exec(read("../../../packages/db/seed_reference.sql"));
  db.exec(read("../../../packages/db/seed_legal.sql"));
  return new D1(db) as unknown as D1Database;
}
