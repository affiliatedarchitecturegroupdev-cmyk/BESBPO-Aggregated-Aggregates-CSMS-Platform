import { applyUplift, computeFees, DEFAULT_CONFIG, type FeeBreakdown, indicativeInstalmentCents } from "@csms/fee-engine";
import type { PricedLineDto, PriceLineInput, PriceResponse } from "@csms/shared";
import type { AstroCookies } from "astro";
import { api } from "./api.ts";
import { fixture, INDICATIVE_RATE_PERCENT, INDICATIVE_TERM_MONTHS } from "./catalogue.ts";

export const CART_COOKIE = "csms_cart";
export interface CartLine extends PriceLineInput {
  quantity: number;
}

const MAX_LINES = 40;

export function readCart(cookies: AstroCookies): CartLine[] {
  const raw = cookies.get(CART_COOKIE)?.value;
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((line): line is CartLine =>
        Boolean(line && typeof line.productId === "string" && Number.isInteger(line.quantity) && line.quantity > 0),
      )
      .slice(0, MAX_LINES)
      .map((line) => ({ productId: line.productId, quantity: Math.min(line.quantity, 10_000), labourInLoan: Boolean(line.labourInLoan) }));
  } catch {
    return [];
  }
}

export function writeCart(cookies: AstroCookies, lines: CartLine[]): void {
  cookies.set(CART_COOKIE, JSON.stringify(lines.slice(0, MAX_LINES)), {
    httpOnly: true,
    sameSite: "lax",
    secure: import.meta.env.PROD,
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export function cartCount(lines: CartLine[]): number {
  return lines.reduce((total, line) => total + line.quantity, 0);
}

export interface CartPrice {
  lines: PricedLineDto[];
  breakdown: FeeBreakdown;
  monthlyCents: number;
  offline: boolean;
}

/** Prices the cart on the server. The API is authoritative; the fixture keeps the sample site usable offline. */
export async function priceCart(lines: CartLine[]): Promise<CartPrice> {
  if (lines.length === 0) {
    const empty = computeFees([], DEFAULT_CONFIG);
    return { lines: [], breakdown: empty, monthlyCents: 0, offline: false };
  }
  try {
    const data = await api<PriceResponse>("/v1/quotes/price", { method: "POST", body: JSON.stringify({ lines }) });
    return {
      lines: data.lines,
      breakdown: data.breakdown as FeeBreakdown,
      monthlyCents: indicativeInstalmentCents(data.breakdown.totalCents, INDICATIVE_RATE_PERCENT, INDICATIVE_TERM_MONTHS),
      offline: false,
    };
  } catch {
    const priced: PricedLineDto[] = [];
    for (const line of lines) {
      const product = fixture.products.find((item) => item.id === line.productId);
      if (!product) continue;
      const unitPriceCents = applyUplift(product.priceCents, 8);
      priced.push({
        productId: product.id,
        name: product.name,
        unit: product.unit,
        quantity: line.quantity,
        unitPriceCents,
        lineCents: unitPriceCents * line.quantity,
        labourInLoan: line.labourInLoan,
      });
    }
    const breakdown = computeFees(
      priced.map((line) => ({ materialCents: line.lineCents, labourInLoan: line.labourInLoan })),
      DEFAULT_CONFIG,
    );
    return {
      lines: priced,
      breakdown,
      monthlyCents: indicativeInstalmentCents(breakdown.totalCents, INDICATIVE_RATE_PERCENT, INDICATIVE_TERM_MONTHS),
      offline: true,
    };
  }
}
