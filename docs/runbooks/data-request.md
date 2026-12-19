# Runbook: data request

Use this runbook for a POPIA data subject request (access, correction, deletion, objection, consent withdrawal or a copy of personal data) and for a suspected personal data breach.

## Trigger

- A customer, creator, supplier contact or staff member asks what personal data CSMS holds.
- A person asks to correct, delete or stop using their data, or withdraws consent.
- A person complains about direct marketing.
- A suspected breach, lost device, misdirected email, exposed export or unauthorised staff access is reported.

## Severity and clocks

| Event | Severity | Clock |
| --- | --- | --- |
| Routine access or correction request | SEV-3 | Acknowledge within 2 business days; respond within 30 days. |
| Deletion or objection with an active order | SEV-2 | Acknowledge within 1 business day; legal and Finance review before any deletion. |
| Suspected personal data breach | SEV-1 | Contain now; DPO assessment within 24 hours; notify the Information Regulator without undue delay if the breach is notifiable. |
| Regulator or law-enforcement request | SEV-1 | Route to DPO and legal immediately. Do not respond directly. |

POPIA gives a data subject the right to ask for access, correction, deletion and to object to processing. Do not charge for a request unless the DPO approves a permitted fee.

## Roles

- **DPO / legal** owns the decision, the response and any regulator contact.
- **Support lead** verifies identity, acknowledges and sends the response.
- **Engineering** produces the export or applies an approved deletion.
- **Finance** confirms which records must be retained for tax, accounting or dispute purposes.
- **Management** approves an exception or a public statement.

## Golden rules

1. **Verify identity before disclosing anything.** Use two identifiers already on file, for example the account email plus the order reference or the mobile number. Do not collect an ID copy unless the DPO decides it is necessary.
2. **Never send personal data to an unverified email or WhatsApp number.** Use the verified account channel or a password-protected link with the password sent separately.
3. **Do not delete financial records to satisfy a deletion request.** Retain what the law requires, anonymise the rest, and explain the decision to the data subject.
4. **Do not put the export in a ticket, chat, repository or public bucket.** Use a short-lived, access-controlled transfer.
5. **Log the request and every decision.** Use a support ticket plus the data request register. Do not record the exported data in either.
6. **One breach, one incident commander.** Preserve evidence; do not delete logs or "clean up" before the DPO has assessed the scope.

## Step 1: intake and identity

1. Create a support ticket with the subject `POPIA request — <reference>`.
2. Record the request type, date received, channel and the 30-day due date.
3. Verify identity using existing account data. If verification fails, ask for the minimum additional proof the DPO approves. Do not disclose whether an email or mobile number is on file.
4. Acknowledge the request in writing. Do not promise a specific outcome before the review.
5. If the request comes from someone else on the data subject's behalf, obtain written authority and verify it with the DPO.

## Step 2: locate the data

Search by verified email, mobile, user id and order references. The main tables are:

| Area | Tables |
| --- | --- |
| Account and consent | `users`, `addresses`, `consents` |
| Orders and money | `orders`, `quotes`, `quote_lines`, `funds_receipts`, `cash_invoices` |
| Credit | `loans`, `lender_calls` (no personal data by design) |
| Suppliers | `supplier_orders`, `supplier_payments`, `suppliers` |
| Projects and services | `projects`, `project_tasks`, `project_updates`, `project_payments`, `project_docs`, `project_messages`, `small_works`, `small_work_bids`, `maintenance_subscriptions` |
| Creators | `creators`, `creator_links`, `creator_follows`, `earnings` |
| Support | `support_tickets` |
| Audit | `audit_log` (actor ids and actions, not a customer data export) |

Useful read-only checks:

```sql
SELECT id, email, full_name, mobile, role, created_at
FROM users WHERE email='...' OR mobile='...';

SELECT o.order_ref, o.state, o.total_cents, o.created_at
FROM orders o WHERE o.user_id='...';

SELECT kind, version, granted_at, revoked_at
FROM consents WHERE user_id='...';
```

Do not copy the full result set into the ticket. Record counts and the tables searched.

## Step 3: access or copy

1. The DPO approves the scope and the format.
2. Engineering builds a JSON or CSV export of the approved tables. Include a short cover note explaining the fields.
3. Redact data about other people (for example another customer's message in a shared thread, or a supplier contact's personal details).
4. Deliver through an access-controlled link that expires within 7 days, or through the verified account. Send the password separately.
5. Ask the data subject to confirm receipt. Delete the transfer after confirmation or expiry.
6. Record the delivery method, date and the DPO approval in the ticket. Do not record the link or password.

## Step 4: correction

1. Confirm which field is wrong and what the correct value is. Ask for evidence if the correction affects money, identity or credit.
2. Correct the record through the normal application path where one exists. Do not run an unreviewed `UPDATE users` by hand.
3. If the correction affects an order, quote, invoice or credit record, stop and ask Finance and the DPO. Some records must preserve the original value with a correction note.
4. Write an audit row for the change. Tell the data subject what changed and what could not be changed.

## Step 5: deletion or objection

1. Check for active orders, unpaid invoices, disputes, credit obligations and legal retention duties.
2. If no retention duty applies, delete or anonymise the personal fields. Keep the minimum order and financial record needed for accounting and dispute resolution.
3. If retention applies, explain the legal basis and the retention period to the data subject. Do not promise deletion you cannot perform.
4. For direct marketing, stop marketing immediately and record the opt-out. Transactional messages about an active order may continue.
5. For consent withdrawal, update `consents.revoked_at` and stop the processing that relied on consent. Check whether another lawful basis applies before stopping a necessary service.
6. Ask the DPO to approve the final action before it is applied.

## Step 6: suspected breach

1. **Contain:** revoke sessions or tokens, disable the exposed link, remove the public object, or isolate the account. Do not destroy evidence.
2. **Preserve:** keep logs, request IDs, screenshots and the affected record ids. Record times in SAST and UTC.
3. **Assess:** what data, how many people, how sensitive, who received it, and whether it has been contained. The DPO decides whether the breach is notifiable.
4. **Notify:** the DPO contacts the Information Regulator and, where required, the affected data subjects. Do not notify the media or post publicly without management and legal approval.
5. **Remediate:** fix the cause, rotate secrets, add a guard or alert, and open a follow-up task.
6. **Record:** keep the breach register entry, timeline, decisions and notifications. Do not include the exposed data itself.

## Response template

> Dear [name],
>
> We refer to your request received on [date] under the Protection of Personal Information Act.
>
> We have verified your identity and completed our search. [Describe what was found or changed, or the lawful reason why a record is retained.]
>
> [For an access request: attach or link the export. For a correction: state the corrected fields. For deletion: state what was deleted and what is retained, with the reason.]
>
> If you are not satisfied, you may complain to the Information Regulator (South Africa) at [current contact details from the Regulator's website].
>
> Regards,
> [name], on behalf of Aggregated Aggregates

## Closure criteria

- Identity was verified and the verification method is recorded (not the documents themselves).
- The DPO approved the scope and the response.
- The data subject received the outcome within 30 days, or an approved extension with a reason.
- Deletion, correction or opt-out is reflected in the live system.
- The transfer or export was deleted after delivery.
- A breach, if any, has a register entry and a follow-up task.

## Evidence to keep

- The request, acknowledgement and response dates.
- The DPO decision and the legal basis for any retention.
- The list of tables searched and the counts, not the exported rows.
- The delivery method and confirmation, not the link or password.
- For a breach: the timeline, scope, containment actions and notifications.

## Related policy and code

- `docs/legal/` — privacy policy, POPIA notice and PAIA manual drafts.
- `docs/specs/backlog-tasks.csv` — LEG-001, LEG-002, LEG-003 and SEC-002.
- `packages/db/migrations/0001_init.sql` — `users`, `consents`, `audit_log`, `support_tickets`.
- `apps/api/src/middleware/auth.ts` — session and role checks; revoke sessions on a suspected account compromise.
