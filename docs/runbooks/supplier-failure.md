# Runbook: supplier failure

Use this runbook when an official supplier cannot supply, delivers late, delivers the wrong goods, or fails after payment.

## Trigger

- The supplier rejects or cannot fulfil a `supplier_orders` line.
- Delivery is late against the customer promise.
- Goods arrive damaged, incomplete or outside the quote.
- The supplier becomes unreachable, insolvent or non-compliant.
- A customer raises a dispute about a supplier's work or materials.

## Severity

- **SEV-1** if customer funds are at risk, a large order is affected, or several orders use the same supplier.
- **SEV-2** for one customer's order with a workable replacement.
- **SEV-3** for a small delay with a confirmed new date.

## Rules

1. **The customer never chases the supplier.** AA owns the remedy.
2. **Do not mark an order `delivered` to close a complaint.** A failed delivery stays in `in_delivery` until AA fixes it.
3. **Do not pay the supplier again to fix the problem.** Use the existing payment and the supplier agreement.
4. **Do not expose the supplier's bank, ID or contract details to the customer.**
5. **Use the unwind path for cancellations.** Do not invent a manual refund outside the cancellation calculator.

## First 15 minutes

1. Open the order and the supplier order. Record the order reference, supplier name, amount and current state.
   ```sql
   SELECT o.order_ref, o.state AS order_state, so.id AS supplier_order_id,
          so.state AS supplier_order_state, so.amount_cents, s.legal_name
   FROM orders o
   JOIN supplier_orders so ON so.order_id=o.id
   JOIN suppliers s ON s.id=so.supplier_id
   WHERE o.order_ref='AA-...';
   ```
2. Check whether the supplier was paid:
   ```sql
   SELECT sp.id, sp.amount_cents, sp.prepared_by, sp.approved_by, sp.paid_at, sp.due_by
   FROM supplier_payments sp
   JOIN supplier_orders so ON so.id=sp.supplier_order_id
   JOIN orders o ON o.id=so.order_id
   WHERE o.order_ref='AA-...';
   ```
3. Confirm the customer's promise date, the delivery method and the site contact from the order.
4. Stop new allocations to the supplier. There is currently no console action to suspend a supplier; ask engineering for a reviewed admin change and record the request in the ticket. Do not run an unreviewed `UPDATE suppliers` by hand.
5. Tell support to acknowledge the customer within the same business day. Do not promise a replacement date until the supplier or an alternate confirms it.

## Remedy decision

| Situation | Customer remedy | Order action |
| --- | --- | --- |
| Supplier can deliver late | New confirmed date and, where appropriate, a goodwill gesture | Keep `suppliers_ordered` or `in_delivery`; update the project/site notes. |
| Supplier cannot supply, alternate available | Replacement of the same specification at no extra cost | Re-place the line with the alternate supplier; keep the original supplier order and audit row. |
| Supplier cannot supply, no alternate | Full cancellation through the unwind calculator | Move to `unwinding` and follow the cancellation policy. |
| Goods damaged or wrong | Replacement or refund after inspection | Keep evidence; do not close the order. |
| Supplier insolvent or unreachable | Finance and legal decide recovery; customer is made whole first | Escalate to management; preserve the supplier agreement and payment evidence. |
| Workmanship dispute | Independent inspection; rework or refund | Keep `in_delivery`; record the inspection and decision. |

## Supplier recovery

1. Put the demand in writing to the supplier: order reference, amount paid, what was not delivered, the remedy required and the deadline.
2. Ask Finance to check whether the payment can be reversed, claimed against the supplier agreement, or recovered from a deposit or retention.
3. If the supplier is insolvent, stop all new orders and ask legal to file a claim. Do not offset a customer refund against a future supplier payment without management approval.
4. Record every supplier contact and response in the ticket. Keep the supplier's written acknowledgement.

## Customer communication

- **Delay:** "We are sorry the delivery date has moved. We are confirming a new date with the supplier and will update you by [time]."
- **Wrong or damaged goods:** "Please keep the goods and send photos. We will arrange inspection and a replacement or refund. You do not need to contact the supplier."
- **Cancellation:** use the approved unwind wording. State what the customer owes the bank and AA separately, and do not net them into one unexplained figure.
- **Supplier insolvency:** do not speculate. Say AA is handling the supplier issue and will confirm the remedy in writing.

## Finance steps

1. Do not release a second payment for the same supplier order.
2. If a refund is due, follow the cancellation and unwind policy. The lender repayment and the customer's cash position are separate lines.
3. If the supplier payment is still `prepared` and not approved, cancel it through the normal payment process. Never approve a payment for goods that will not be supplied.
4. Reconcile the supplier payment against the supplier order and the customer receipt.

## Closure criteria

- The customer has the replacement, refund or written outcome.
- The order state matches reality and has an audit row for every transition.
- The supplier order is closed, replaced or disputed in writing.
- Finance has reconciled the supplier payment and any recovery.
- The supplier is suspended from new allocations if the failure is unresolved.
- A follow-up task exists for the supplier agreement or performance issue.

## Evidence to keep

- Order, supplier order, supplier payment and audit rows.
- Delivery notes, photos, inspection reports and customer messages.
- Supplier correspondence and the supplier agreement clause relied on.
- Finance recovery or refund records.

## Related code and policy

- `packages/domain/src/index.ts` — order transitions; a failed delivery stays in `in_delivery`.
- `apps/api/src/routes/admin.ts` — supplier orders and two-person supplier payments.
- `apps/api/src/routes/orders.ts` — cancellation estimate and unwind.
- `docs/specs/decisions-log.md` — D07, D11 and D18.
