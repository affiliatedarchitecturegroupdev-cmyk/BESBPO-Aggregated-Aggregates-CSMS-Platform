import {
  type BankStatus,
  type Call,
  LenderError,
  type LenderPort,
  type LoanState,
  MockLender,
  type MockScenario,
  type Offer,
  type OfferDetail,
  type PortalLinkCall,
} from "@csms/lender-port";
import type { Env } from "./env.ts";

const lenders = new WeakMap<Env, LenderPort>();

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
  async createPortalLink(_c: PortalLinkCall): Promise<never> {
    return this.unavailable();
  }
}

/**
 * Portal-link adapter (task LND-004). It builds the hosted Nedbank application URL and stores one
 * lender reference. The exact URL contract is pending bank confirmation; without configuration it
 * fails closed rather than pretending a link exists.
 */
class NedbankPortalLender implements LenderPort {
  private env: Env;
  constructor(env: Env) {
    this.env = env;
  }
  private unavailable(): never {
    throw new LenderError("lender_unavailable", "the Nedbank portal-link route is not available through this method (task LND-004)", false);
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
  async createPortalLink(c: PortalLinkCall): Promise<{ portalUrl: string; lenderRef: string; expiresAt: string }> {
    if (!this.env.NEDBANK_PORTAL_BASE_URL || !this.env.NEDBANK_CLIENT_ID || !this.env.NEDBANK_CLIENT_SECRET) {
      throw new LenderError("unauthorised", "Nedbank portal-link configuration is not set (task LND-004)", false);
    }
    const url = new URL(this.env.NEDBANK_PORTAL_BASE_URL);
    url.searchParams.set("client_id", this.env.NEDBANK_CLIENT_ID);
    url.searchParams.set("order_ref", c.orderRef);
    url.searchParams.set("amount_cents", String(c.amountCents));
    url.searchParams.set("return_url", c.returnUrl);
    url.searchParams.set("consent", "true");
    return { portalUrl: url.toString(), lenderRef: `PORTAL-${c.orderRef}`, expiresAt: new Date(Date.now() + 1_800_000).toISOString() };
  }
}

/** The only factory the routes may use. The lender is reached through LenderPort and nothing else. */
export function makeLender(env: Env): LenderPort {
  let lender = lenders.get(env);
  if (!lender) {
    lender =
      (env.LENDER ?? "mock") === "mock"
        ? new MockLender(env.LENDER_SCENARIO ?? "approve")
        : (env.LENDER ?? "mock") === "portal"
          ? new NedbankPortalLender(env)
          : new NedbankLender(env);
    lenders.set(env, lender);
  }
  return lender;
}

/** Development and test only. Production never exposes the mock scenario switch. */
export function setMockScenario(env: Env, scenario: MockScenario): boolean {
  if ((env.LENDER ?? "mock") !== "mock" || env.ENVIRONMENT === "production") return false;
  const lender = makeLender(env);
  if (!(lender instanceof MockLender)) return false;
  lender.setScenario(scenario);
  return true;
}
