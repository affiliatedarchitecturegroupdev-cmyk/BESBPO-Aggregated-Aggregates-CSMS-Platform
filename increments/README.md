# Increments: how later zips build on this master

Agreed rule (owner, 2026-12-16): anything we agree as an incremental development is packaged as a zip that builds on this master.

## Format

`csms-increment-<seq>-<name>.zip` contains:

- `INCREMENT.json`: id, summary, `appliesToMaster` (the master version it expects), list of files with `path`, `action` (added or changed) and `sha256`, and `removed` paths.
- `files/`: only the new or changed files, in the same folder layout as the master.

An increment never contains secrets, `node_modules` or build output, and never silently deletes: removals are listed in `removed` and applied only by a human.

## Applying

```bash
unzip csms-increment-001-xyz.zip -d /tmp/inc
node tools/apply-increment.mjs /tmp/inc   # refuses a wrong master version or a hash mismatch; bumps VERSION.json; appends CHANGELOG.md
node tools/manifest.mjs                   # refresh MANIFEST.sha256
```

## Creating one

```bash
node tools/make-increment.mjs <name> "<summary>" <folder-with-changed-files>
```

## Planned increments (suggested order)

1. Direct Desk, Cash on Delivery and Escrow documents and prototypes (when supplied).
2. Social account links and official brand icons.
3. Staff console sign-in and role landing prototype.
4. Real product data, images and supplier price lists.
5. Nedbank sandbox contract tests and adapter notes.
6. Lawyer-approved policy texts and consent copy.
