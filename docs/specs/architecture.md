# CSMS architecture

CSMS is a credit-only, card-based shopping app. Customers build a project cart (PAC), apply for a Nedbank loan, and Aggregated Aggregates (AA) receives the funds, orders from suppliers and pays them. The lender is hidden behind one interface (`LenderPort`).

## System context

```mermaid
flowchart LR
  C[Customer phone or desktop] --> W[Storefront: Astro + Alpine/HTMX on Cloudflare]
  S[Staff: agents, managers, finance, QS, management] --> K[Console on its own hostname behind Cloudflare Access + 2FA]
  W --> A[API: Hono on Cloudflare Workers]
  K --> A
  A --> D[(D1 database)]
  A --> R[(R2 assets: images, datasheets, documents)]
  A --> V[(KV: rate limits, idempotency, token cache)]
  A --> L{LenderPort}
  L --> M[Mock lender: dev and tests]
  L --> N[Nedbank Loans API: OAuth2, intent, status, offers, accept]
  A --> E[Resend email]
  A --> WA[WhatsApp Business]
  A --> SB[Supabase Auth]
  W -. links .-> X[Ecosystem: corporate, core storefront, COD, Direct Desk, Escrow]
```

## Money flow (decision record)

1. Customer accepts a Nedbank offer; the loan amount equals our total to finance to the cent.
2. Funds go to Aggregated Aggregates, never to the customer (to be confirmed in writing with Nedbank; if Nedbank pays the customer the whole money model breaks).
3. A sales manager or management user records funds received and matches them to the lender payment.
4. Within 24 hours AA pays suppliers by EFT; payments need two different people (prepare, approve).
5. Failed deliveries are AA's responsibility; the customer never chases a supplier.
6. Creators are paid by EFT monthly from confirmed earnings (materials and services only, never fees or interest).

## Hostnames

| Host | Purpose |
|---|---|
| credit.aggregated.besbpo.co.za | Storefront (this app) |
| api.credit.aggregated.besbpo.co.za | API |
| console.aggregated.besbpo.co.za (suggested) | Staff console, separate origin, 2FA |
| aggregated.besbpo.co.za | Corporate website (linked) |
| aaggregates.store | Core storefront (linked) |
| cod.aggregated.besbpo.co.za | Cash on Delivery platform (linked) |
| direct.aggregated.besbpo.co.za | Direct Desk (linked; documents to follow) |
| escrow.aggregated.besbpo.co.za | Escrow payment platform (linked) |

## Principles

- Money logic lives in `packages/fee-engine` only; the browser displays what the API returns.
- All money is integer cents; truncation of the orchestration fee is a rule, not a bug.
- Every state change goes through a transition table and writes the audit log.
- Personal data is minimised: no identity documents, FICA data, card or bank details of customers are stored (Nedbank holds them).
- The prototype in `prototypes/` is the behavioural reference; the specs and tests are the contract. Where they disagree, ask the product owner.
