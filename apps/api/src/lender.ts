import {
  type BankStatus,
  type Call,
  LenderError,
  type LenderPort,
  type LoanState,
  MockLender,
  type Offer,
  type OfferDetail,
} from "@csms/lender-port";
import type { Env } from "./env.ts";

const mock = new MockLender("approve");

/**
 * Nedbank adapter placeholder. The sandbox contract, OAuth2 client and fee data are outstanding
 * (docs/legal/nedbank-open-questions.md, task LND-002). It fails closed instead of pretending.
 */
class NedbankLender implements LenderPort {
  private env: Env;
  constructor(env: Env) {
    this.env = env;
  }
  private unavailable(): never {
    if (!this.env.NEDBANK_CLIENT_ID || !this.env.NEDBANK_CLIENT_SECRET) {
      throw new LenderError("unauthorised", "Nedbank sandbox credentials are not configured (task LND-002)");
    }
    throw new LenderError("lender_unavailable", "Nedbank adapter is not implemented until sandbox sign-off (task LND-002)", false);
  }
  async authorise(): Promise<{ token: string; expiresAt: number }> {
    return this.unavailable();
  }
  async createIntent(_c: Call & { customerConsent: true }): Promise<{ lenderRef: string }> {
    return this.unavailable();
  }
  async getBankStatus(_c: Call & { lenderRef: string }): Promise<BankStatus> {
    return this.unavailable();
  }
  async getOffers(_c: Call & { lenderRef: string; amountCents: number }): Promise<Offer[]> {
    return this.unavailable();
  }
  async getOfferDetail(_c: Call & { offerId: string; amountCents: number; termMonths: number }): Promise<OfferDetail> {
    return this.unavailable();
  }
  async acceptOffer(
    _c: Call & { lenderRef: string; offerId: string; termMonths: number; insuranceAccepted: boolean },
  ): Promise<{ loanRef: string }> {
    return this.unavailable();
  }
  async getLoanStatus(_c: Call & { lenderRef: string }): Promise<{ state: LoanState }> {
    return this.unavailable();
  }
}

/** The only factory the routes may use. The lender is reached through LenderPort and nothing else. */
export function makeLender(env: Env): LenderPort {
  return (env.LENDER ?? "mock") === "mock" ? mock : new NedbankLender(env);
}
