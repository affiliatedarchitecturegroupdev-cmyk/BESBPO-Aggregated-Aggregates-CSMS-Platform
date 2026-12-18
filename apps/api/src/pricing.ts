import { applyUplift, computeFees, DEFAULT_CONFIG, type FeeBreakdown, type FeeConfig } from "@csms/fee-engine";
import type { PricedLineDto, PriceLineInput } from "@csms/shared";

export interface Priced {
  lines: PricedLineDto[];
  breakdown: FeeBreakdown;
}

/**
 * The only pricing path in the system. Prices come from the database, uplift and fees from the
 * fee engine, and the browser only ever displays the result.
 */
export async function priceLines(
  db: D1Database,
  lines: PriceLineInput[],
  opts: { upliftPercent?: number; surchargeMode?: "flat" | "tiered" } = {},
): Promise<Priced> {
  const ids = [...new Set(lines.map((l) => l.productId))];
  const products = new Map<string, { id: string; name: string; unit: string; base_price_cents: number }>();
  if (ids.length > 0) {
    const placeholders = ids.map(() => "?").join(",");
    const rows = await db
      .prepare(`SELECT id, name, unit, base_price_cents FROM products WHERE active=1 AND id IN (${placeholders})`)
      .bind(...ids)
      .all<{ id: string; name: string; unit: string; base_price_cents: number }>();
    for (const row of rows.results) products.set(row.id, row);
  }
  const unknown = ids.filter((id) => !products.has(id));
  if (unknown.length > 0) {
    const error = new Error(`unknown product: ${unknown.join(", ")}`);
    error.name = "UnknownProduct";
    throw error;
  }

  const uplift = opts.upliftPercent ?? 8;
  const pricedLines: PricedLineDto[] = lines.map((line) => {
    const product = products.get(line.productId) as { name: string; unit: string; base_price_cents: number };
    const unitPriceCents = applyUplift(product.base_price_cents, uplift);
    return {
      productId: line.productId,
      name: product.name,
      unit: product.unit,
      quantity: line.quantity,
      unitPriceCents,
      lineCents: unitPriceCents * line.quantity,
      labourInLoan: line.labourInLoan,
    };
  });

  const config: FeeConfig = { ...DEFAULT_CONFIG, surchargeMode: opts.surchargeMode ?? DEFAULT_CONFIG.surchargeMode };
  const breakdown = computeFees(
    pricedLines.map((line) => ({ materialCents: line.lineCents, labourInLoan: line.labourInLoan })),
    config,
  );
  return { lines: pricedLines, breakdown };
}
