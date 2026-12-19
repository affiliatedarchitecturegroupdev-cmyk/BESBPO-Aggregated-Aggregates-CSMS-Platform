import type { BankStatus, Call, LenderPort, LoanState, Offer, OfferDetail, PortalLinkCall } from "./index.ts";
import { LenderError } from "./index.ts";

export type MockScenario = "approve" | "no_record" | "blocked" | "decline" | "timeout_after_accept" | "duplicate_accept";

/** In-memory lender for local development, tests and the sandbox gap. Implements all seven methods. */
export class MockLender implements LenderPort {
  private seen = new Map<string, unknown>();
  private loans = new Map<string, LoanState>();
  private scenario: MockScenario;
  private annualRatePercent: number;
  constructor(scenario: MockScenario = "approve", annualRatePercent = 14.75) {
    this.scenario = scenario;
    this.annualRatePercent = annualRatePercent;
  }
  setScenario(scenario: MockScenario): void {
    this.scenario = scenario;
  }
  getScenario(): MockScenario {
    return this.scenario;
  }
  private once<T>(key: string, f: () => T): T {
    if (this.seen.has(key)) return this.seen.get(key) as T;
    const v = f();
    this.seen.set(key, v);
    return v;
  }
  async authorise() {
    return { token: "mock-token", expiresAt: Date.now() + 3_600_000 };
  }
  async createIntent(c: Call & { customerConsent: true }) {
    return this.once(c.idempotencyKey, () => ({ lenderRef: `MOCK-${c.orderRef}` }));
  }
  async getBankStatus(_c: Call & { lenderRef: string }): Promise<BankStatus> {
    if (this.scenario === "no_record") return { hasRecord: false, isBlocked: false, mobileMatch: false };
    if (this.scenario === "blocked") return { hasRecord: true, ficaLevel: "full", isBlocked: true, mobileMatch: true };
    return { hasRecord: true, ficaLevel: "full", isBlocked: false, mobileMatch: true };
  }
  async getOffers(_c: Call & { lenderRef: string; amountCents: number }): Promise<Offer[]> {
    if (this.scenario === "decline") throw new LenderError("declined", "not approved");
    return [
      {
        offerId: "MOCK-UNSECURED",
        name: "Personal loan (mock)",
        minTermMonths: 6,
        maxTermMonths: 72,
        insuranceDocUrls: ["https://example.invalid/credit-life.pdf"],
      },
    ];
  }
  async getOfferDetail(c: Call & { offerId: string; amountCents: number; termMonths: number }): Promise<OfferDetail> {
    const r = this.annualRatePercent / 100 / 12;
    const inst = Math.round((c.amountCents * r) / (1 - (1 + r) ** -c.termMonths));
    return {
      offerId: c.offerId,
      amountCents: c.amountCents,
      termMonths: c.termMonths,
      instalmentCents: inst,
      annualRatePercent: this.annualRatePercent,
      feesText: "Mock fees",
      termsUrl: "https://example.invalid/terms",
    };
  }
  async acceptOffer(c: Call & { lenderRef: string; offerId: string; termMonths: number; insuranceAccepted: boolean }) {
    if (this.scenario === "timeout_after_accept") {
      this.loans.set(c.lenderRef, "loan_created");
      throw new LenderError("lender_unavailable", "timeout", true);
    }
    const v = this.once(c.idempotencyKey, () => {
      this.loans.set(c.lenderRef, "loan_created");
      return { loanRef: `LOAN-${c.lenderRef}` };
    });
    return v;
  }
  async getLoanStatus(c: Call & { lenderRef: string }) {
    return { state: this.loans.get(c.lenderRef) ?? ("offers_ready" as LoanState) };
  }
  async createPortalLink(c: PortalLinkCall) {
    const url = new URL("https://mock.nedbank.test/apply");
    url.searchParams.set("order_ref", c.orderRef);
    url.searchParams.set("amount_cents", String(c.amountCents));
    url.searchParams.set("return_url", c.returnUrl);
    url.searchParams.set("consent", "true");
    return { portalUrl: url.toString(), lenderRef: `MOCK-PORTAL-${c.orderRef}`, expiresAt: new Date(Date.now() + 1_800_000).toISOString() };
  }
}
