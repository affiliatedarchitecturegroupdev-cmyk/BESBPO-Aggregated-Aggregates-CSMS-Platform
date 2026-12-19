/**
 * CSMS fee engine. Pure functions, integer cents, no I/O.
 * Spec: docs/specs/fee-engine.md. Money rule: every amount is an integer number of cents.
 *
 * total = ((M + L) + surcharge + F) + orchestration, where
 *   M  = materials (customer price, after the CSMS uplift already applied to each line)
 *   L  = labour estimate (35% of materials on lines where labour is financed inside the loan)
 *   surcharge = 8% up to R150 000 and 3% above (flat: whole base at one rate; tiered: marginal bands)
 *   F  = R599 consultation fee (zero for an empty cart)
 *   orchestration = 1.5% of (M + L + surcharge + F), TRUNCATED to the cent (never rounded up)
 */
export type SurchargeMode = "flat" | "tiered";

export interface FeeConfig {
  surchargeMode: SurchargeMode;
  /** Labour estimate as a percentage of materials. Default 35. */
  labourPercent: number;
  /** Basis points are avoided: percentages here are whole numbers or one decimal. */
  lowRatePercent: number; // 8
  highRatePercent: number; // 3
  bandLimitCents: number; // 15_000_000 (R150 000)
  consultationFeeCents: number; // 59_900
  /** Orchestration fee in tenths of a percent: 15 = 1.5%. */
  orchestrationPermille: number; // 15
  minLoanCents: number; // 3_000_000
  maxLoanCents: number; // 40_000_000
}

export const DEFAULT_CONFIG: FeeConfig = {
  surchargeMode: "flat",
  labourPercent: 35,
  lowRatePercent: 8,
  highRatePercent: 3,
  bandLimitCents: 15_000_000,
  consultationFeeCents: 59_900,
  orchestrationPermille: 15,
  minLoanCents: 3_000_000,
  maxLoanCents: 40_000_000,
};

export interface FeeLine {
  /** Materials for this line in cents, at the customer price (uplift already applied). */
  materialCents: number;
  /** True when labour for this line is financed inside the loan. */
  labourInLoan: boolean;
}

export interface FeeBreakdown {
  materialsCents: number;
  labourCents: number;
  surchargeBaseCents: number;
  surchargeCents: number;
  consultationFeeCents: number;
  subtotalCents: number;
  orchestrationFeeCents: number;
  totalCents: number;
  /** Effective surcharge rate in percent, for display only. */
  surchargeEffectivePercent: number;
  limit: "ok" | "below_minimum" | "above_maximum" | "empty";
}

const half = (n: number, d: number): number => Math.floor((2 * n + d) / (2 * d)); // round half up for non-negative ints

export function applyUplift(basePriceCents: number, upliftPercent: number): number {
  return half(basePriceCents * (100 + upliftPercent), 100);
}

export function computeFees(lines: readonly FeeLine[], cfg: FeeConfig = DEFAULT_CONFIG): FeeBreakdown {
  for (const l of lines) {
    if (!Number.isInteger(l.materialCents) || l.materialCents < 0) throw new RangeError("materialCents must be a non-negative integer");
  }
  let M = 0;
  let L = 0;
  for (const l of lines) {
    M += l.materialCents;
    if (l.labourInLoan) L += half(l.materialCents * cfg.labourPercent, 100);
  }
  const base = M + L;
  let sur: number;
  if (cfg.surchargeMode === "flat") {
    const rate = base <= cfg.bandLimitCents ? cfg.lowRatePercent : cfg.highRatePercent;
    sur = half(base * rate, 100);
  } else {
    const a = Math.min(base, cfg.bandLimitCents);
    const b = Math.max(0, base - cfg.bandLimitCents);
    sur = half(a * cfg.lowRatePercent, 100) + half(b * cfg.highRatePercent, 100);
  }
  const F = lines.length > 0 ? cfg.consultationFeeCents : 0;
  const subtotal = M + L + sur + F;
  const orchestration = Math.floor((subtotal * cfg.orchestrationPermille) / 1000); // truncate
  const total = subtotal + orchestration;
  let limit: FeeBreakdown["limit"] = "ok";
  if (lines.length === 0) limit = "empty";
  else if (total > cfg.maxLoanCents) limit = "above_maximum";
  else if (total < cfg.minLoanCents) limit = "below_minimum";
  return {
    materialsCents: M,
    labourCents: L,
    surchargeBaseCents: base,
    surchargeCents: sur,
    consultationFeeCents: F,
    subtotalCents: subtotal,
    orchestrationFeeCents: orchestration,
    totalCents: total,
    surchargeEffectivePercent: base ? (sur / base) * 100 : cfg.lowRatePercent,
    limit,
  };
}

/** Indicative monthly instalment in cents (annuity). Display only; the lender's offer is the truth. */
export function indicativeInstalmentCents(principalCents: number, annualRatePercent: number, months: number): number {
  if (principalCents <= 0 || months <= 0) return 0;
  const r = annualRatePercent / 100 / 12;
  if (r === 0) return Math.round(principalCents / months);
  return Math.round((principalCents * r) / (1 - (1 + r) ** -months));
}

/** Allowed loan terms, in months. All of 6 to 72 are shown; the lender confirms which are open. */
export const LOAN_TERMS = [6, 12, 24, 36, 48, 60, 72] as const;

/** Creator commission is on materials and labour services only, never fees or interest. */
export function creatorCommissionCents(basisCents: number, rateBp: number): number {
  if (!Number.isInteger(basisCents) || basisCents < 0) throw new RangeError("basisCents must be a non-negative integer");
  if (!Number.isInteger(rateBp) || rateBp < 0) throw new RangeError("rateBp must be a non-negative integer");
  return half(basisCents * rateBp, 10_000);
}

/** D09: cash 0.5% default, 0.8% above R100k confirmed in a month, 1.2% above R500k. Vouchers are fixed at 0.8%. */
export function creatorRateBp(mode: "voucher" | "cash", confirmedVolumeCents: number): number {
  if (mode === "voucher") return 80;
  if (confirmedVolumeCents >= 50_000_000) return 120;
  if (confirmedVolumeCents >= 10_000_000) return 80;
  return 50;
}

export function formatRand(cents: number): string {
  const neg = cents < 0;
  const c = Math.abs(cents);
  const rands = Math.floor(c / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${neg ? "-" : ""}R${rands}.${String(c % 100).padStart(2, "0")}`;
}
