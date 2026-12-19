/** LenderPort: the only code that talks to a lender. Spec: docs/specs/lenderport-specification.md */
export type LoanState =
  | "draft"
  | "intent_created"
  | "bank_checked"
  | "offers_ready"
  | "accepted"
  | "loan_created"
  | "funds_received"
  | "unwinding"
  | "closed"
  | "declined"
  | "abandoned"
  | "failed";

export const TERMINAL_STATES: readonly LoanState[] = ["declined", "abandoned", "failed", "closed"];

/** Transition table. Any non-terminal state may also move to 'failed' on an unrecoverable error. */
export const TRANSITIONS: Record<LoanState, readonly LoanState[]> = {
  draft: ["intent_created"],
  intent_created: ["bank_checked", "declined"],
  bank_checked: ["offers_ready", "declined"],
  offers_ready: ["accepted", "abandoned", "declined"],
  accepted: ["loan_created", "declined", "failed"],
  loan_created: ["funds_received"],
  funds_received: ["unwinding", "closed"],
  unwinding: ["closed"],
  declined: [],
  abandoned: [],
  failed: [],
  closed: [],
};

export function canTransition(from: LoanState, to: LoanState): boolean {
  if (TERMINAL_STATES.includes(from)) return false;
  if (to === "failed") return true;
  return TRANSITIONS[from].includes(to);
}

export type LenderErrorType = "invalid_request" | "unauthorised" | "rate_limited" | "lender_unavailable" | "declined";
export class LenderError extends Error {
  type: LenderErrorType;
  retryable: boolean;
  constructor(type: LenderErrorType, message: string, retryable = false) {
    super(message);
    this.type = type;
    this.retryable = retryable;
  }
}

export interface Call {
  orderRef: string;
  idempotencyKey: string;
}
export interface BankStatus {
  hasRecord: boolean;
  ficaLevel?: string;
  isBlocked: boolean;
  mobileMatch: boolean;
}
export interface Offer {
  offerId: string;
  name: string;
  minTermMonths: number;
  maxTermMonths: number;
  insuranceDocUrls: string[];
}
export interface OfferDetail {
  offerId: string;
  amountCents: number;
  termMonths: number;
  instalmentCents: number;
  annualRatePercent: number;
  feesText: string;
  termsUrl: string;
}

export interface PortalLinkCall extends Call {
  amountCents: number;
  customerConsent: true;
  returnUrl: string;
}
export interface PortalLink {
  portalUrl: string;
  lenderRef: string;
  expiresAt?: string;
}
export interface LenderPort {
  authorise(): Promise<{ token: string; expiresAt: number }>;
  createIntent(c: Call & { customerConsent: true }): Promise<{ lenderRef: string }>;
  getBankStatus(c: Call & { lenderRef: string }): Promise<BankStatus>;
  getOffers(c: Call & { lenderRef: string; amountCents: number }): Promise<Offer[]>;
  getOfferDetail(c: Call & { offerId: string; amountCents: number; termMonths: number }): Promise<OfferDetail>;
  acceptOffer(
    c: Call & { lenderRef: string; offerId: string; termMonths: number; insuranceAccepted: boolean },
  ): Promise<{ loanRef: string }>;
  getLoanStatus(c: Call & { lenderRef: string }): Promise<{ state: LoanState }>;
  /** Optional portal-link route: replaces createIntent through acceptOffer with one hosted application URL. */
  createPortalLink?(c: PortalLinkCall): Promise<PortalLink>;
}

/** Money guard run BEFORE any lender call. The loan must equal our total to finance, to the cent. */
export function assertLoanAmount(totalToFinanceCents: number, loanAmountCents: number, min = 3_000_000, max = 40_000_000): void {
  if (loanAmountCents !== totalToFinanceCents) throw new LenderError("invalid_request", "loan amount must equal total to finance");
  if (loanAmountCents < min || loanAmountCents > max) throw new LenderError("invalid_request", "amount outside lender limits");
}

/** Polling schedule: every 10 s for 2 min, every 2 min for 30 min, every 30 min up to 48 h. Returns delays in ms. */
export function pollingDelaysMs(): number[] {
  const out: number[] = [];
  for (let t = 0; t < 120_000; t += 10_000) out.push(10_000);
  for (let t = 0; t < 30 * 60_000; t += 120_000) out.push(120_000);
  for (let t = 0; t < 48 * 3_600_000; t += 30 * 60_000) out.push(30 * 60_000);
  return out;
}

export { MockLender, type MockScenario } from "./mock.ts";
