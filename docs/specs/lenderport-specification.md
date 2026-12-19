# CSMS LenderPort specification

Dec 15, 2026 · @Fortune Ndaba, You Can Call Me Fortune.

The LenderPort is the only code that talks to a lender; the rest of CSMS sees one interface, so a mock, Nedbank or a second lender plug in alike. Based on Nedbank's public Personal Loans v2 documentation, not yet on the sandbox.

## Interface

Seven methods cover Nedbank's full application sequence. Every call takes our own `orderRef` and an `idempotencyKey`, and returns either a result or a typed error.

| Method | Purpose | Returns |
| --- | --- | --- |
| `authorise()` | Get or refresh the OAuth 2.0 access token | Token and expiry |
| `createIntent(orderRef, customerConsent)` | Start the application and get the lender's subscription ID | `lenderRef` |
| `getBankStatus(lenderRef)` | Does the customer have a Nedbank record, at what FICA level, and are they blocked | Status flags |
| `getOffers(lenderRef, amount)` | List loan offers for the amount | Offers with insurance document links |
| `getOfferDetail(offerId, amount, term)` | Price one offer for a chosen amount and term | Instalment, rate, fees, terms link |
| `acceptOffer(offerId, term, insuranceAccepted)` | Customer accepts; the lender creates the loan | Loan reference |
| `getLoanStatus(lenderRef)` | Where the loan stands | State from the table below |

The portal-link route replaces steps two to six with one call that returns a hosted portal URL; keep it as a second adapter behind the same interface so the first release can use it.

CSMS stores only its own order, the `lenderRef`, the chosen term and amount, and the status. It never stores identity documents, FICA data or bank details; Nedbank holds those.

## Portal-link adapter (LND-004)

The portal-link route is a second adapter behind the same `LenderPort` interface. One call returns a hosted Nedbank application URL, replacing `createIntent` through `acceptOffer` for the customer.

- `LenderPort.createPortalLink(call)` is optional. A lender that does not support it returns `409` from the route.
- `POST /v1/loans/{orderRef}/portal-link` checks the amount guard, creates the link, stores `loans.portal_url` and `loans.portal_expires_at`, sets the loan to `intent_created` and the order to `credit_pending`.
- The route is idempotent while the stored link exists; it returns the same URL and lender reference.
- `LENDER=portal` selects `NedbankPortalLender`. It requires `NEDBANK_PORTAL_BASE_URL`, `NEDBANK_CLIENT_ID` and `NEDBANK_CLIENT_SECRET`; without them it fails closed. `PUBLIC_WEB_URL` sets the return URL.
- The query contract below is a documented placeholder until Nedbank confirms it: `client_id`, `order_ref`, `amount_cents`, `return_url`, `consent=true`.
- The adapter stores no identity, FICA, card or bank data. Portal status polling remains pending the bank contract; the normal polling jobs keep the fail-closed behaviour.

## Loan states and polling

One state machine, written as a transition table so an agent can generate and test it directly. Any state not listed as terminal can move to `failed` on an unrecoverable error.

| State | Meaning | Moves to | Triggered by |
| --- | --- | --- | --- |
| `draft` | Cart and quote locked, no lender contact | `intent_created` | Customer consents |
| `intent_created` | Lender subscription ID held | `bank_checked`, `declined` | `getBankStatus` result |
| `bank_checked` | Record found, not blocked | `offers_ready` | `getOffers` result |
| `offers_ready` | Offers shown, customer choosing | `accepted`, `abandoned` | Customer action or 30-minute timeout |
| `accepted` | Customer accepted terms | `loan_created`, `declined`, `failed` | `acceptOffer` then `getLoanStatus` |
| `loan_created` | Lender created the loan | `funds_received` | Funds confirmed by a finance user, then matched to the lender payment |
| `funds_received` | Money is with Aggregated Aggregates | `unwinding`, `closed` | Supplier payments complete, or a cancellation |
| `unwinding` | Cancelled after disbursement | `closed` | Returns done, remaining funds sent to the lender |
| `declined`, `abandoned`, `failed`, `closed` | Terminal | none | none |

**Polling.** Until Nedbank confirms webhooks exist, poll `getLoanStatus` every 10 seconds for the first two minutes, then every 2 minutes for 30 minutes, then every 30 minutes up to 48 hours. A separate reconciliation job runs hourly and compares every order that is not terminal with the lender's view, so a missed update cannot leave an order stuck. If webhooks are offered, they trigger the same status check; the rest of the system does not care which fired.

The Worker implements this with two cron triggers: `* * * * *` polls loans whose `next_poll_at` has passed, and `0 * * * *` runs the full reconciliation without backoff. `poll_attempts` and `next_poll_at` hold the backoff state. A lender-confirmed `loan_created` moves the order to `credit_approved`; `declined` moves it to `credit_declined`.

## Rules

- **Idempotency.** Every call carries a key built from `orderRef` and the method; repeating it never creates a second loan. `acceptOffer` is the one call that must never be retried blindly: after a timeout, check `getLoanStatus` first.
- **Errors.** Map the lender's responses to five types: `invalid_request`, `unauthorised` (refresh the token once, then fail), `rate_limited` (back off and retry), `lender_unavailable` (retry later, keep the order in its state), `declined` (terminal, show the decline screen).
- **Money checks.** The loan amount must equal our total to finance, to the cent, and sit between R30 000 and R400 000; otherwise block before calling the lender. The fee engine's R42 921.30 example is a required test.
- **Security.** Client ID and secret live only in server-side secrets, never in the browser. Tokens are cached in memory with their expiry. Log every call with `orderRef` and status, never with personal data.
- **Funds.** Confirming that money reached Aggregated Aggregates is a human step by a sales manager or management, matched to the lender payment; the adapter never marks funds received by itself.
- **Mock.** The mock implements all seven methods with switchable outcomes: `approve`, `no_record`, `blocked`, `decline`, `timeout_after_accept` and `duplicate_accept`. Switch it outside production with `POST /v1/dev/lender-scenario`; the route returns 404 when `LENDER=nedbank` or `ENVIRONMENT=production`. The checkout follows this sequence and maps a decline to the `credit_declined` decision screen.

## Open questions for Nedbank

| Question | Why it matters | Status |
| --- | --- | --- |
| Is the maximum R400 000, and does it differ by route? | Sets the product limit | Planning on R400 000; confirm in writing |
| Where do the funds go? | The whole money-out model depends on it | Required: to Aggregated Aggregates |
| Can we pass an order reference, and is there a webhook? | Matching and speed | Own reference always; polling until told otherwise |
| Can our fees sit inside the loan and appear on the agreement? | Disclosure and legal character | Needs lawyer review |
| What do interest, initiation and service fees and insurance cost? | Customer cost display | Unknown |
| Eligibility criteria and decline rate | Conversion forecast | Research needed |
| Process for cancellation, early settlement and cooling-off after disbursement | Unwind policy | Unknown |
| Merchant fee or commission, and sandbox timeline | Financial model and plan | Unknown |
