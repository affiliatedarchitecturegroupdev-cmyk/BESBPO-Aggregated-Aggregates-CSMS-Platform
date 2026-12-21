# Security control register (SEC-001)

This register closes the first-pass STRIDE model in [`threat-model.md`](./threat-model.md). Every threat is either **closed** with a control that is implemented and tested, or **accepted** with a named residual risk and an owner. The register is reviewed before SEC-002 and before public launch.

| ID | Threat | Status | Implemented control | Evidence |
|---|---|---|---|---|
| T1 | Customer account takeover | Closed | Single-use 15-minute email tokens hashed in D1; signed bearer sessions; per-IP and per-account rate limits; customer tokens rejected after deletion or “sign out everywhere”. Supabase/SMS swap stays behind the same claims. | `apps/api/src/routes/auth.ts`, `apps/api/src/middleware/auth.ts`, `POST /v1/account/sessions/revoke-all`, API tests “signing out everywhere invalidates tokens…” and “deleted accounts cannot keep using an unexpired token” |
| T2 | Fake staff login | Closed | Separate console origin, server-verified TOTP, `amr` must include `totp`, role check on every staff route. Per-person enrolment and Cloudflare Access are an AUTH-003 production hardening item, not a code gap. | `apps/api/src/middleware/auth.ts`, `apps/console/src/lib/session.ts`, API test “staff API sessions need the TOTP authentication method”, console E2E wrong-code test |
| T3 | Browser tampering with prices or fees | Closed | Browser never computes money; API prices from D1 through the fee engine; golden vectors. | PAC-002, `packages/fee-engine/test` |
| T4 | Supplier bank-detail change fraud | Closed | Schedule C call-back, second approver, three-day waiting period, sealed bank details. | SUP-001, SUP-003, `packages/db/test` two-person constraints |
| T5 | Staff repudiation | Closed | Immutable audit log records actor, role and action for every staff mutation. | CON-001, `apps/api/src/db.ts`, admin route tests |
| T6 | Personal data in logs or error pages | Closed | Order reference only, error envelope with reference, no stack traces. | FND-006, ERR-001, system E2E |
| T7 | Lender credential leak | Closed | Secrets are server-side only; token cached in memory; secret scan runs in CI. | `pnpm secrets:scan`, `.github/workflows/ci.yml`, `apps/api/src/lender.ts` |
| T8 | Abusive polling or search | Closed | Fixed-window KV limits per IP for guests and per account for signed-in users, plus route-specific poll/search buckets. | `apps/api/src/middleware/security.ts`, API tests “rate limits stop a request flood…” and “authenticated floods are limited per account…” |
| T9 | Agent records funds or approves own payment | Closed | Action permissions plus database CHECK/trigger enforcing two people. | AUTH-003, SUP-003, `packages/db/test` |
| T10 | Double accept creates two loans | Closed | Idempotency keys, status check before accept, no blind retry. | LND-005, `apps/api/test` polling/reconciliation tests |
| T11 | Creator buys through own link | Closed | Self-purchase blocked; one reward per order unique constraint. | CRT-002, `packages/db/test` |
| T12 | Loan paid to the customer instead of Aggregated Aggregates | Closed | Funds-received restricted to manager/management, reconciliation alerts, contractual confirmation from Nedbank. | CON-003, `apps/api/src/jobs/reconcile.ts` |
| T13 | Malicious dependency | Closed | Lockfile, CI dependency audit with reviewed advisories, minimal dependency policy. | `pnpm audit:deps`, `.github/workflows/ci.yml` |
| T14 | Injection or XSS in user content | Closed | Parameterised SQL, output encoding, CSP, supplier-content moderation queue. | SUP-004, `apps/api/src/middleware/security.ts`, axe E2E |

## Accepted residuals

| Residual | Why accepted now | Owner and trigger |
|---|---|---|
| Supabase hosted auth and SMS verification are not live | Email-only signed sessions meet the current threat model; the claim shape is stable for the production swap. | AUTH-001 owner before public launch |
| Per-person TOTP enrolment and Cloudflare Access are not live | Server-side TOTP already blocks staff sessions without 2FA; shared demo enrolment is a launch-hardening gap. | AUTH-002/003 owner before staff go live |
| No external penetration test yet | Internal controls and tests are in place; independent testing is a separate release gate. | SEC-002 owner before public launch |
| Security contact alias needs provisioning | The policy, `security.txt` and page are published; the mailbox must be monitored before launch. | Operations owner before public launch |

## Verification commands

```sh
pnpm secrets:scan
pnpm audit:deps
pnpm lint
pnpm -r typecheck
pnpm test
pnpm e2e
```

The latest SEC-001 run is recorded in `docs/INCREMENT_LOG.md`.
