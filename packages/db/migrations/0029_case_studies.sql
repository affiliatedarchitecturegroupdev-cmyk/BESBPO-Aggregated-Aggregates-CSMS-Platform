-- GRW-007: project case studies publish only with recorded owner consent.
CREATE TABLE case_studies (
  id TEXT PRIMARY KEY,
  project_id TEXT UNIQUE REFERENCES projects(id),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  challenge TEXT,
  solution TEXT,
  outcome TEXT,
  location TEXT,
  completed_on TEXT,
  budget_cents INTEGER CHECK (budget_cents IS NULL OR budget_cents >= 0),
  owner_name TEXT NOT NULL,
  consent_status TEXT NOT NULL DEFAULT 'pending' CHECK (consent_status IN ('pending','granted','withdrawn')),
  consent_reference TEXT,
  consent_granted_at TEXT,
  consent_withdrawn_at TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  published_at TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (status <> 'published' OR (consent_status = 'granted' AND consent_reference IS NOT NULL AND consent_granted_at IS NOT NULL))
);
CREATE INDEX idx_case_studies_public ON case_studies(status, consent_status, published_at DESC);
