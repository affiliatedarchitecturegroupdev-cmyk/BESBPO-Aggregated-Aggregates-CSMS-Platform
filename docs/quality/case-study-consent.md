# Case study consent

A project case study is a public story about a named owner's home or business. Under POPIA the owner's consent must be specific, recorded and withdrawable. The platform treats consent as a gate, not a checkbox on a form.

## Rules

1. A case study starts as a draft. Drafts never appear on public pages or in the sitemap.
2. Publishing requires a recorded consent reference, the time consent was granted and a named owner. The database enforces this with a check constraint, and the API refuses to publish without it.
3. A consent reference is a pointer to evidence held outside the database, for example a signed form number or an email identifier. Do not paste the evidence itself into the reference field.
4. Withdrawing consent immediately unpublishes the case study and clears its publication date. The record and its audit trail stay for accountability.
5. Editing is allowed only while a case study is unpublished. This prevents a bait-and-switch where approved text changes after the owner has seen it.
6. Every create, edit, consent, publish and unpublish action writes an audit row with the staff actor and role.

## Operational steps

- The project owner signs the consent form or replies in writing.
- A manager creates the draft, checks the wording with the owner and records the reference.
- A second staff member reviews the wording against the owner's approval.
- Publish. The public pages and sitemap can now show the story.
- If the owner withdraws, record the withdrawal the same day. The public page returns 404 and the listing drops the card.

## Residual risks

- The consent reference can be wrong or forged by staff. A second-person review before publishing is the control.
- Search engines may cache a withdrawn page for a short period. The page returns 404 and the next crawl removes it. Do not reuse the slug for a different project.
- Photos and quotes are out of scope until the media pipeline can attach per-asset consent. This increment publishes text only.

This note is an engineering control description, not legal advice. Legal review of the consent form wording remains a release gate.
