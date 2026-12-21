# Threat model (STRIDE, first pass)

Status and evidence for every row live in [`security-controls.md`](./security-controls.md).

Assets: customer identity and contact data, order and loan state, supplier bank details, funds-received records, staff accounts, Nedbank credentials.

| ID | Threat | Control | Task |
|---|---|---|---|
| T1 | Spoofing: attacker takes over a customer account | Supabase Auth, email and mobile verification, rate limits, session list and revoke | AUTH-001, SEC-001 |
| T2 | Spoofing: fake staff login | separate console hostname, server-verified TOTP 2FA, role check on every admin route; Cloudflare Access and per-person enrolment remain AUTH-003 | AUTH-002 |
| T3 | Tampering: customer edits prices or fee in the browser | browser never computes money; API prices from DB; golden vectors | PAC-002 |
| T4 | Tampering: change of supplier bank details (payment fraud) | Schedule C procedure: call-back to number on file, second approver, 3-day waiting period | SUP-001, SUP-003 |
| T5 | Repudiation: staff denies recording funds or approving payment | immutable audit log with actor and role | CON-001 |
| T6 | Information disclosure: personal data in logs or error pages | log orderRef only; error envelope with reference code; no stack traces | FND-006, ERR-001 |
| T7 | Information disclosure: lender credentials leak | server-side secrets only; token cached in memory; secret scanning in CI | SEC-001 |
| T8 | Denial of service: abusive polling or search | KV rate limits per IP and account; polling schedule capped | SEC-001, LND-005 |
| T9 | Elevation: agent records funds or approves own payment | `canRecordFunds`, two-person CHECK constraint in DB, tests per action x role | AUTH-003, SUP-003 |
| T10 | Business logic: double-submitted accept creates two loans | idempotency keys; never retry acceptOffer blindly; status check first | LND-005 |
| T11 | Business logic: creator buys through own link to earn | block self-purchase; one reward per order unique constraint | CRT-002 |
| T12 | Business logic: loan paid to customer instead of AA | contractual confirmation from Nedbank (CONFIRM); detect and alert on funds not matched within SLA | CON-003 |
| T13 | Supply chain: malicious dependency | lockfile, dependency audit in CI, minimal dependency policy | SEC-001 |
| T14 | Injection and XSS in user content (posts, chat, supplier pages) | output encoding, moderation queue, CSP header, parameterised SQL only | SEC-001, SUP-004 |

Residual risks to accept explicitly: Nedbank availability; manual funds matching; supplier non-performance.
