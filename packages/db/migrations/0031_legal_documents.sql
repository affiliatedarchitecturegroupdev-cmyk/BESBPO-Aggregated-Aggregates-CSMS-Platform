CREATE TABLE legal_documents (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  current_version INTEGER NOT NULL DEFAULT 1 CHECK (current_version >= 1),
  updated_at TEXT NOT NULL,
  updated_by TEXT
);

CREATE TABLE legal_document_versions (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL REFERENCES legal_documents(slug) ON DELETE CASCADE,
  version INTEGER NOT NULL CHECK (version >= 1),
  title TEXT NOT NULL,
  intro TEXT NOT NULL,
  sections_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  note TEXT,
  review_reference TEXT,
  created_at TEXT NOT NULL,
  created_by TEXT,
  published_at TEXT,
  UNIQUE (slug, version)
);
CREATE INDEX idx_legal_versions_slug ON legal_document_versions(slug, version DESC);
