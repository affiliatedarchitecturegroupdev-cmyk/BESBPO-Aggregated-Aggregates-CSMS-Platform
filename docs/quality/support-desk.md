# Support desk

## Scope

The support desk covers contact, FAQ, help, ticket submission, ticket tracking and formal complaints. It is deliberately narrow: no live chat, no outbound email campaign and no attachment upload in this increment.

## Customer flow

1. A customer submits a ticket from `/support/new`, `/contact` or `/complaints`.
2. The API stores the ticket and its first message, then returns a reference in the form `SUP-YYYYMMDD-XXXXXX`.
3. The web app sets a short-lived HttpOnly cookie for the submitted email and opens `/support/{reference}`.
4. A returning customer opens `/support/track`, enters the reference and email, and gets the same view. Both values must match.
5. A signed-in owner can read the ticket without the email cookie. Ownership is checked against `user_id`.
6. The customer can reply while the ticket is not closed. A reply reopens a resolved or waiting ticket.

## Staff flow

- Agents and managers see the queue at `/support` in the console.
- Replying adds a staff message and moves the ticket to waiting for the customer by default.
- Only managers and management can change state or assign an owner, through the existing `status` and `assign` actions.
- State changes and assignments add a system message to the conversation and an audit row.
- Complaints are marked `complaint=1` and priority `high` on creation.

## States

`open` → `in_progress` → `waiting_customer` → `resolved` → `closed`. A closed ticket rejects customer replies with `409`; staff can reopen it by changing the state.

## Privacy

- The public lookup requires both the reference and the email used at submission.
- The email cookie is HttpOnly, SameSite=Lax, scoped to `/` so the reply endpoint can read it, and expires after 30 minutes.
- Staff queue responses include customer name and email because staff need to reply. They are never exposed on a public route.
- The customer-facing pages tell people not to send card numbers, ID numbers or passwords.

## Limits

- No file attachments. Customers are asked to describe the issue and keep the ticket open.
- No automated acknowledgement email in this increment. The reference is shown on screen and the customer sets the email cookie at submission.
- The console notice says a reply was added; it does not claim an email was sent.
