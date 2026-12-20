# POPIA data map (draft for the information officer and lawyer)

| Data | Subject | Purpose | Where | Retention (proposal) | Who sees it |
|---|---|---|---|---|---|
| Name, email, mobile | customer | account, order contact, notifications | D1 `users` | life of account; delete on request unless law requires keeping | customer, staff with `view` |
| Delivery address | customer | delivery | D1 `addresses` | life of account; order copy kept with order | customer, supplier (only the order's address, name, phone) |
| Order and quote lines | customer | contract and tax records | D1 | 5 years (confirm with accountant) | customer, staff |
| Lender reference, loan state, term, amount | customer | track the loan | D1 `loans` | as order | customer, finance, management |
| Identity documents, FICA, bank statements, credit data | customer | NOT STORED by CSMS | Nedbank | Nedbank policy | Nedbank |
| Consents (terms, marketing, cookies) | customer | proof of consent | D1 `consents` | life of account + 3 years | customer, management |
| Supplier company and bank details | supplier | payment | D1 `suppliers` | contract + 5 years | finance, management |
| Creator payout account | creator | EFT payouts | D1 / bank | contract + 5 years | finance |
| Chat transcripts and tickets | customer | support | D1 `support_tickets` | 24 months | support staff |
| Audit log | staff | accountability | D1 `audit_log` | 5 years | management |

## Implemented controls (LEG-003)

- `GET /v1/account/export` returns the customer's profile, addresses, orders, lines, notifications and consent history.
- `POST /v1/account/delete` anonymises the account, removes addresses and notifications, revokes sessions and clears the order delivery link.
- `POST /v1/admin/privacy/retention/run` runs the proposed periods: support tickets after 24 months, audit rows after five years and consent records three years after account deletion. Dry runs count without deleting; every run is recorded in `retention_runs`.
- The breach register is at `/privacy` in the console. It records discovery and occurrence times, data categories, affected count, risk, containment and the regulator/subject notification trail.
- All retention periods and the breach process remain proposals for the information officer and lawyer.

Operator agreements needed with: Cloudflare, Supabase, Resend, Meta (WhatsApp). Cross-border transfer assessment needed for each. Information officer to be registered. Breach register and 72-hour style notification process defined in LEG-003. All retention periods above are proposals for the lawyer.
