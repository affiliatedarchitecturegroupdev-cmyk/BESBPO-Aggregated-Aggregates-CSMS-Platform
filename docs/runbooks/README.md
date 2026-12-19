# CSMS operations runbooks

These runbooks are for the people on call for the CSMS platform at `credit.aggregated.besbpo.co.za`. They cover the four launch-critical events in OPS-001.

| Runbook | Use when |
| --- | --- |
| [Lender outage](lender-outage.md) | Nedbank calls fail, time out, or return unexpected states |
| [Missed funds](missed-funds.md) | Money reached the AA bank account but the order did not advance |
| [Supplier failure](supplier-failure.md) | A supplier cannot supply, delivers late or delivers the wrong goods |
| [Data request](data-request.md) | A person asks for access, correction, deletion or a copy of their data, or reports a breach |

## Roles

One person may hold more than one role in a small incident. The two-person payment rule still applies: the person who prepares a supplier payment must not approve it.

| Role | Responsibility |
| --- | --- |
| Incident commander (IC) | Owns the timeline, decisions and communication. One IC per incident. |
| On-call engineer | Runs diagnostics, applies the safe recovery step, preserves evidence. |
| Finance | Confirms bank statements, payments and reconciliations. |
| Support lead | Owns customer messages and the support ticket. |
| DPO / legal | Owns POPIA requests, breach assessment and regulator contact. |
| Management | Approves exceptions, refunds, write-offs and public statements. |

## Severity

| Level | Meaning | Response |
| --- | --- | --- |
| SEV-1 | Customers cannot pay, funds are at risk, or personal data may be exposed | Page the IC now. Status page within 30 minutes. |
| SEV-2 | A material journey is degraded, or one customer's money or order is stuck | Respond within 1 hour. Update the customer the same day. |
| SEV-3 | A single low-value issue with a workaround | Handle in business hours. |

## Golden rules

1. **Never edit D1 directly to make an order look correct.** Use the API, console or a reviewed migration. Every state change must have an audit row.
2. **Never retry an accept blindly.** Ask the lender for the loan status first. The polling reconciler is the source of truth until Nedbank confirms webhooks (D17).
3. **Never put a secret, full bank account number, identity number or card number in a ticket, chat or commit.** Use the order reference and the last four digits only.
4. **Do not promise a customer that credit is approved until the lender state is `loan_created`.** An offer is not an approval.
5. **Preserve evidence before changing anything.** Copy the relevant rows and request IDs into the incident ticket.
6. **One incident, one timeline.** Record times in SAST and keep the UTC values from the database next to them.

## Common evidence

```bash
# API health and version
curl -fsS "https://csms-api-<env>.<subdomain>.workers.dev/health"

# Read-only D1 queries (replace <env> and the config path)
pnpm --filter @csms/api exec wrangler d1 execute DB --remote \
  -c .wrangler-deploy/<env>.jsonc \
  --command "SELECT order_ref, state, total_cents, updated_at FROM orders WHERE order_ref='AA-...';"
```

Useful tables: `orders`, `loans`, `lender_calls`, `funds_receipts`, `supplier_orders`, `supplier_payments`, `cash_invoices`, `audit_log`, `support_tickets`, `consents`, `users`.

## After every incident

- Add the timeline and decision record to the incident ticket.
- Open a follow-up task for every missing alert, guard or runbook step.
- If personal data was involved, follow [data-request.md](data-request.md) and notify the DPO immediately.
- Do not close the incident until the customer outcome and the audit trail are both confirmed.
