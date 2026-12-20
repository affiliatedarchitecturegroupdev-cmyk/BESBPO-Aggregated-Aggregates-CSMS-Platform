export * from "./completeness.ts";

/** Domain rules shared by API and console: order state machine, roles, unwind estimate. */
export type OrderState =
  | "draft"
  | "quoted"
  | "credit_pending"
  | "credit_approved"
  | "funds_received"
  | "suppliers_ordered"
  | "in_delivery"
  | "delivered"
  | "closed"
  | "credit_declined"
  | "cancelled"
  | "unwinding";

export const ORDER_TRANSITIONS: Record<OrderState, readonly OrderState[]> = {
  draft: ["quoted", "cancelled"],
  quoted: ["credit_pending", "cancelled", "draft"], // quote is price-locked for 30 days
  credit_pending: ["credit_approved", "credit_declined", "cancelled"],
  credit_approved: ["funds_received", "cancelled"],
  funds_received: ["suppliers_ordered", "unwinding"],
  suppliers_ordered: ["in_delivery", "unwinding"],
  in_delivery: ["delivered", "unwinding"], // a failed delivery stays in_delivery: AA fixes it, the customer never chases
  delivered: ["closed", "unwinding"],
  credit_declined: [],
  cancelled: [],
  unwinding: ["closed"],
  closed: [],
};
export const canMoveOrder = (from: OrderState, to: OrderState): boolean => ORDER_TRANSITIONS[from].includes(to);

export const PRICE_LOCK_DAYS = 30;
export const INDICATIVE_RATE_PERCENT = 14.75;
export const INDICATIVE_TERM_MONTHS = 48;
export const isQuoteLocked = (quotedAtMs: number, nowMs: number): boolean => nowMs - quotedAtMs <= PRICE_LOCK_DAYS * 86_400_000;

export type Role = "agent" | "manager" | "finance" | "mgmt" | "qs";
export type Action =
  | "view"
  | "note"
  | "nudge"
  | "invoice"
  | "cash"
  | "status"
  | "approveeft"
  | "assign"
  | "moderate"
  | "ads"
  | "pay_approve"
  | "prepareeft"
  | "payprepare"
  | "validate"
  | "validate_final"
  | "suspend"
  | "price"
  | "image";

/** Mirrors the console prototype. Funds-received recording ('funds_received') is deliberately NOT here: see canRecordFunds. */
export const ROLE_ACTIONS: Record<Role, readonly Action[]> = {
  agent: ["view", "note", "nudge", "invoice", "cash", "image"],
  manager: ["view", "note", "nudge", "invoice", "cash", "status", "approveeft", "assign", "moderate", "ads", "pay_approve", "image"],
  finance: ["view", "note", "prepareeft", "payprepare"],
  mgmt: [
    "view",
    "note",
    "nudge",
    "invoice",
    "cash",
    "status",
    "approveeft",
    "assign",
    "validate",
    "pay_approve",
    "ads",
    "moderate",
    "suspend",
    "price",
    "image",
  ],
  qs: ["view", "note", "validate", "validate_final"],
};
export const can = (role: Role, a: Action): boolean => ROLE_ACTIONS[role].includes(a);
/** Decision 2026-12-13: only sales managers and management record that funds were received. */
export const canRecordFunds = (role: Role): boolean => role === "manager" || role === "mgmt";
/** Two-person rule: the approver of a supplier payment must differ from the preparer. */
export const canApprovePayment = (role: Role, approverId: string, preparerId: string): boolean =>
  can(role, "pay_approve") && approverId !== preparerId;

export interface UnwindInput {
  materialsPaidToSuppliersCents: number;
  unspentFundsCents: number;
  returnableSharePercent: number; // 0..100
  handlingFeePercent: number; // 15..20 (supplier handling on returnable goods)
  resaleRecoveryPercent: number; // 0..50 of non-returnable goods
  cancellationPenaltyCents: number;
}
export interface UnwindEstimate {
  refundedCents: number;
  resaleCents: number;
  recoveredCents: number;
  lostCents: number;
  sendToLenderCents: number;
  customerOwesCompanyCents: number;
}
export interface UnwindPolicy {
  penaltyCents: number;
  handlingMinPercent: number;
  handlingMaxPercent: number;
  resaleMaxPercent: number;
}

/** POLICY DRAFT. Defaults are sample numbers until a South African lawyer approves the policy. */
export const DEFAULT_UNWIND_POLICY: UnwindPolicy = {
  penaltyCents: 150_000,
  handlingMinPercent: 15,
  handlingMaxPercent: 20,
  resaleMaxPercent: 50,
};

/** POLICY DRAFT. Needs lawyer review and Nedbank confirmation before use with real customers. */
export function estimateUnwind(i: UnwindInput): UnwindEstimate {
  const ret = Math.floor((i.materialsPaidToSuppliersCents * i.returnableSharePercent) / 100);
  const non = i.materialsPaidToSuppliersCents - ret;
  const refunded = ret - Math.floor((ret * i.handlingFeePercent) / 100);
  const resale = Math.floor((non * i.resaleRecoveryPercent) / 100);
  const recovered = refunded + resale;
  const pool = i.unspentFundsCents + recovered - i.cancellationPenaltyCents;
  return {
    refundedCents: refunded,
    resaleCents: resale,
    recoveredCents: recovered,
    lostCents: i.materialsPaidToSuppliersCents - recovered,
    sendToLenderCents: Math.max(0, pool),
    customerOwesCompanyCents: Math.max(0, -pool),
  };
}

export interface BusinessHoursOptions {
  openHour?: number;
  closeHour?: number;
  utcOffsetMinutes?: number;
}

/**
 * Adds working hours in the South African business day (08:00-17:00, Monday-Friday).
 * Weekends are skipped. Public holidays are not modelled; a holiday calendar needs owner input.
 */
export function addBusinessHours(startMs: number, hours: number, options: BusinessHoursOptions = {}): number {
  if (hours <= 0) return startMs;
  const openHour = options.openHour ?? 8;
  const closeHour = options.closeHour ?? 17;
  const offset = (options.utcOffsetMinutes ?? 120) * 60_000;
  const dayMs = 86_400_000;
  let local = startMs + offset;
  let remaining = hours * 3_600_000;
  for (let guard = 0; guard < 366; guard++) {
    const day = new Date(local).getUTCDay();
    if (day === 0 || day === 6) {
      local = Math.floor(local / dayMs) * dayMs + dayMs;
      continue;
    }
    const midnight = Math.floor(local / dayMs) * dayMs;
    const open = midnight + openHour * 3_600_000;
    const close = midnight + closeHour * 3_600_000;
    if (local < open) local = open;
    if (local >= close) {
      local = midnight + dayMs;
      continue;
    }
    const available = close - local;
    if (remaining <= available) return local + remaining - offset;
    remaining -= available;
    local = midnight + dayMs;
  }
  return startMs + hours * 3_600_000;
}
