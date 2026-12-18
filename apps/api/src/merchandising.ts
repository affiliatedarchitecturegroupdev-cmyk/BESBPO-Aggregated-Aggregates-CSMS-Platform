import { INDICATIVE_RATE_PERCENT, INDICATIVE_TERM_MONTHS } from "@csms/domain";
import { applyUplift, computeFees, DEFAULT_CONFIG, indicativeInstalmentCents } from "@csms/fee-engine";
import { mapProduct, type ProductRow } from "./db.ts";

export type RailKind = "best_sellers" | "new_arrivals" | "budget" | "recently_viewed";

interface RailRow {
  id: string;
  kind: RailKind;
  title: string;
  position: number;
  config_json: string;
}

interface RailConfig {
  limit?: number;
  minCents?: number;
  maxCents?: number;
  minMonthlyCents?: number;
  maxMonthlyCents?: number;
}

export interface MerchRail {
  id: string;
  kind: RailKind;
  title: string;
  items: ReturnType<typeof mapProduct>[];
}

const PRODUCT_SELECT = `SELECT p.*, c.name AS class_name, c.image_key AS class_image_key
  FROM products p JOIN product_classes c ON c.id=p.class_id`;

const parseConfig = (json: string): RailConfig => {
  try {
    const value = JSON.parse(json) as RailConfig;
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
};

const limitOf = (config: RailConfig): number => Math.min(Math.max(Number(config.limit) || 8, 1), 12);

/** The same indicative monthly figure the storefront shows, kept server-side so rails cannot drift. */
export function indicativeMonthlyCents(basePriceCents: number): number {
  const materialCents = applyUplift(basePriceCents, 8);
  const fees = computeFees([{ materialCents, labourInLoan: true }], DEFAULT_CONFIG);
  return indicativeInstalmentCents(fees.totalCents, INDICATIVE_RATE_PERCENT, INDICATIVE_TERM_MONTHS);
}

async function bestSellers(db: D1Database, config: RailConfig): Promise<ProductRow[]> {
  const rows = await db
    .prepare(
      `SELECT p.*, c.name AS class_name, c.image_key AS class_image_key,
         COALESCE(SUM(CASE WHEN q.status='ordered' THEN ql.quantity ELSE 0 END), 0) AS sold
       FROM products p JOIN product_classes c ON c.id=p.class_id
       LEFT JOIN quote_lines ql ON ql.product_id=p.id
       LEFT JOIN quotes q ON q.id=ql.quote_id
       WHERE p.active=1
       GROUP BY p.id
       ORDER BY sold DESC, p.created_at DESC, p.name
       LIMIT ?`,
    )
    .bind(limitOf(config))
    .all<ProductRow>();
  return rows.results;
}

async function newArrivals(db: D1Database, config: RailConfig): Promise<ProductRow[]> {
  const rows = await db
    .prepare(`${PRODUCT_SELECT} WHERE p.active=1 ORDER BY p.created_at DESC, p.name LIMIT ?`)
    .bind(limitOf(config))
    .all<ProductRow>();
  return rows.results;
}

async function budget(db: D1Database, config: RailConfig): Promise<ProductRow[]> {
  const rows = await db.prepare(`${PRODUCT_SELECT} WHERE p.active=1 ORDER BY p.base_price_cents, p.name LIMIT 200`).all<ProductRow>();
  const minMonthly = Number(config.minMonthlyCents) || 0;
  const maxMonthly = Number(config.maxMonthlyCents) || Number.POSITIVE_INFINITY;
  return rows.results
    .filter((row) => config.minCents === undefined || row.base_price_cents >= config.minCents)
    .filter((row) => config.maxCents === undefined || row.base_price_cents <= config.maxCents)
    .filter((row) => {
      const monthly = indicativeMonthlyCents(row.base_price_cents);
      return monthly >= minMonthly && monthly <= maxMonthly;
    })
    .slice(0, limitOf(config));
}

async function recentlyViewed(db: D1Database, ids: string[], config: RailConfig): Promise<ProductRow[]> {
  if (ids.length === 0) return [];
  const placeholders = ids.map(() => "?").join(",");
  const rows = await db
    .prepare(`${PRODUCT_SELECT} WHERE p.active=1 AND p.id IN (${placeholders})`)
    .bind(...ids)
    .all<ProductRow>();
  const byId = new Map(rows.results.map((row) => [row.id, row]));
  return ids
    .map((id) => byId.get(id))
    .filter((row): row is ProductRow => Boolean(row))
    .slice(0, limitOf(config));
}

/** Rails are rows in `merchandising_rails`; the engine only interprets their kind and config. */
export async function loadRails(db: D1Database, recentIds: string[] = []): Promise<MerchRail[]> {
  const rails = await db
    .prepare("SELECT id, kind, title, position, config_json FROM merchandising_rails WHERE active=1 ORDER BY position, id")
    .all<RailRow>();
  const out: MerchRail[] = [];
  for (const rail of rails.results) {
    const config = parseConfig(rail.config_json);
    const rows =
      rail.kind === "best_sellers"
        ? await bestSellers(db, config)
        : rail.kind === "new_arrivals"
          ? await newArrivals(db, config)
          : rail.kind === "budget"
            ? await budget(db, config)
            : await recentlyViewed(db, recentIds, config);
    if (rows.length > 0) out.push({ id: rail.id, kind: rail.kind, title: rail.title, items: rows.map(mapProduct) });
  }
  return out;
}
