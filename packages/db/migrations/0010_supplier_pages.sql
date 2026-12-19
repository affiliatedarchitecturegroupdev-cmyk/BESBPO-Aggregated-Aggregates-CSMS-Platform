-- Official supplier pages: public profile fields and a moderated content queue.
ALTER TABLE suppliers ADD COLUMN slug TEXT;
ALTER TABLE suppliers ADD COLUMN public_name TEXT;
ALTER TABLE suppliers ADD COLUMN tagline TEXT;
ALTER TABLE suppliers ADD COLUMN description TEXT;
ALTER TABLE suppliers ADD COLUMN logo_key TEXT;
ALTER TABLE suppliers ADD COLUMN website_url TEXT;
ALTER TABLE suppliers ADD COLUMN public_status TEXT NOT NULL DEFAULT 'draft';
CREATE UNIQUE INDEX idx_suppliers_slug ON suppliers(slug) WHERE slug IS NOT NULL;

CREATE TABLE supplier_content (
  id TEXT PRIMARY KEY,
  supplier_id TEXT NOT NULL REFERENCES suppliers(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  headline TEXT NOT NULL,
  body TEXT NOT NULL,
  submitted_by TEXT,
  reviewed_by TEXT,
  review_note TEXT,
  created_at TEXT NOT NULL,
  reviewed_at TEXT
);
CREATE INDEX idx_supplier_content_status ON supplier_content(status, created_at);
