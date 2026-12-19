# Runbook: missed funds

Use this runbook when money has reached the Aggregated Aggregates bank account but the CSMS order has not advanced to `funds_received`.

## Trigger

- Finance sees a credit to the AA account with an order reference that is not `funds_received`.
- A customer sends a proof of payment for an order that still shows `credit_approved`.
- The daily bank reconciliation has an unmatched receipt.
- A supplier or support agent reports that an order is paid but stuck.

## Severity

- **SEV-1** if funds are at risk, a supplier payment is due within 24 hours, or the amount is large.
- **SEV-2** for a normal missed receipt with no immediate supplier deadline.
- **SEV-3** for a duplicate notification where the order is already correct.

## Rules

1. **Do not record funds unless the order is `credit_approved`.** The API rejects any other state.
2. **The amount must match the order total to the cent.** The API rejects a mismatch. Never split or force a partial receipt.
3. **Only a sales manager or management may record funds received** (decision D12).
4. **One order, one receipt.** Check for an existing `funds_receipts` row before recording. A duplicate receipt is worse than a delayed one.
5. **Do not pay a supplier from a proof of payment alone.** Wait for the bank statement and the recorded receipt.

## First 15 minutes

1. Open the order by reference in the console. If the console is unavailable, use the read-only API or D1.
2. Confirm the customer, amount and current state:
   ```sql
   SELECT o.id, o.order_ref, o.state, o.total_cents, o.updated_at,
          u.email, u.full_name
   FROM orders o JOIN users u ON u.id=o.user_id
   WHERE o.order_ref='AA-...';
   ```
3. Check whether funds were already recorded:
   ```sql
   SELECT fr.id, fr.amount_cents, fr.bank_reference, fr.received_at, fr.recorded_by
   FROM funds_receipts fr JOIN orders o ON o.id=fr.order_id
   WHERE o.order_ref='AA-...';
   ```
4. Check the loan state. Funds must only follow `credit_approved`:
   ```sql
   SELECT o.order_ref, o.state AS order_state, l.state AS loan_state, l.loan_ref
   FROM orders o LEFT JOIN loans l ON l.order_id=o.id
   WHERE o.order_ref='AA-...';
   ```
5. Match the bank statement line to the order reference, amount, date and payer. If the payer is a third party, record the relationship in the ticket, not in the payment reference.

## Decision table

| Finding | Action |
| --- | --- |
| Order `credit_approved`, amount matches, no receipt | Record the receipt through the console or API. |
| Order `credit_approved`, amount differs | Do not record. Escalate to Finance. The customer may have paid the wrong amount or another order may be involved. |
| Order still `quoted` or `credit_pending` | Do not record. The bank has not approved the credit, or the approval has not reconciled. Follow [lender-outage.md](lender-outage.md). |
| Receipt already exists | Do not record again. Confirm the order advanced; if not, investigate the state transition. |
| Money arrived after cancellation | Do not reopen the order. Finance decides refund or credit; keep the audit trail. |
| Several orders could match the amount | Do not guess. Ask Finance and the customer for the reference. |

## Record the receipt

Use the console **Orders → order → Record funds received** action. The API equivalent is:

```bash
curl -fsS -X POST "https://csms-api-<env>.<subdomain>.workers.dev/v1/admin/orders/AA-.../funds-received" \
  -H "authorization: Bearer <staff-token>" \
  -H "content-type: application/json" \
  -d '{"amountCents":4292130,"bankReference":"NEDBANK-2026-12-19-001"}'
```

The request must come from a sales manager or management session. A successful response returns `state: "funds_received"` and writes:

- a `funds_receipts` row,
- an `order.transition` audit row,
- an `order.funds_received` audit row.

## After recording

1. Confirm the order page now shows `funds_received`.
2. Tell the supplier desk that the order can be placed. Supplier payment is due within 24 hours of funds received (D07).
3. If the order is not placed the same day, open a task for the supplier desk and record the reason.
4. Send the customer a receipt confirmation with the order reference. Do not include full bank details.

## If the API refuses the receipt

| Response | Meaning | Next step |
| --- | --- | --- |
| `403 forbidden` | The session is not a sales manager or management | Ask an authorised person to record it. Do not share sessions. |
| `409 conflict` with `order is ...` | The order is not `credit_approved` | Resolve the credit state first. Do not bypass the guard. |
| `409 conflict` with `amount must match` | The amount is not the order total | Reconcile with Finance. Do not part-pay. |
| `404 not found` | Wrong reference | Search by customer email and amount. |
| `401 unauthorised` | Session expired | Sign in again. |

## Closure criteria

- Exactly one `funds_receipts` row exists for the order.
- The order is `funds_received` or later.
- The bank statement line is marked reconciled in the Finance ledger.
- The supplier desk has the order and the 24-hour payment clock is visible.
- The customer has a confirmation with the order reference.

## Evidence to keep

- Bank statement line (redact the account number; keep date, amount, payer and reference).
- `orders`, `loans`, `funds_receipts` and `audit_log` rows.
- The staff member who recorded the receipt and the approver, if a payment followed.
- Customer messages and proof of payment.

## Related code

- `apps/api/src/routes/admin.ts` — `POST /v1/admin/orders/:id/funds-received`.
- `apps/api/src/routes/admin.ts` — supplier payment prepare and approve.
- `packages/db/migrations/0001_init.sql` — `funds_receipts`, `supplier_orders`, `supplier_payments`.
- `docs/specs/decisions-log.md` — D07 and D12.
