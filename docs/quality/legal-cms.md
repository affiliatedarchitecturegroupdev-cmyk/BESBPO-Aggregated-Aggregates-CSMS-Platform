# Legal and policy CMS

## Sources of truth

- `apps/web/src/data/legal.json` is the checked-in master pack for all fifteen policies. It is the offline fallback for the storefront.
- `legal_documents` and `legal_document_versions` hold the published copy and every draft. The public API reads only the version marked `published`.
- `packages/db/seed_legal.sql` is generated from the JSON. Change the JSON first, then regenerate the seed, so the fallback and first published copy agree.

## Editing and review

- Management opens `/legal` in the console, chooses a document and saves a new draft version. Saving never changes the public page.
- Publishing requires an attorney review reference. A draft without that reference is refused by the API and the console.
- Every draft and publish writes an audit row. Versions are append-only; a correction is a new version.
- A manager or agent cannot edit legal content. The API returns 403 for any role other than `mgmt`.

## Page coverage

The fifteen routes are `/terms-and-conditions`, `/privacy-policy`, `/popia-compliance-notice`, `/paia-manual`, `/cookie-policy`, `/cookie-preferences`, `/returns-and-refunds-policy`, `/delivery-and-shipping-policy`, `/cancellation-policy`, `/payment-policy`, `/warranty-and-guarantees-policy`, `/consumer-rights-policy`, `/electronic-communications-policy`, `/security-and-fraud-policy` and `/dispute-resolution-policy`. The footer links the index at `/legal`.

## Release gate

Every document still carries the master-pack draft notice. Attorney review, company registration details, the Information Officer and the NCR number remain release gates. The CMS records the review reference but does not replace the review.
