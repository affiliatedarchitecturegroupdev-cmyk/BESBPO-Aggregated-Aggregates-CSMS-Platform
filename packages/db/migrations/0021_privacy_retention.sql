-- LEG-003: retention evidence and the POPIA breach register.
CREATE TABLE retention_runs (
  id TEXT PRIMARY KEY,
  ran_at TEXT NOT NULL,
  dry_run INTEGER NOT NULL DEFAULT 0 CHECK (dry_run IN (0,1)),
  support_tickets_deleted INTEGER NOT NULL DEFAULT 0,
  audit_rows_deleted INTEGER NOT NULL DEFAULT 0,
  consent_rows_deleted INTEGER NOT NULL DEFAULT 0,
  actor_id TEXT,
  notes TEXT
);
CREATE TABLE data_breaches (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  discovered_at TEXT NOT NULL,
  occurred_at TEXT,
  description TEXT NOT NULL,
  data_categories TEXT NOT NULL,
  affected_count INTEGER NOT NULL DEFAULT 0 CHECK (affected_count >= 0),
  risk_level TEXT NOT NULL CHECK (risk_level IN ('low','medium','high')),
  containment TEXT,
  notified_regulator_at TEXT,
  notified_subjects_at TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','contained','closed')),
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_data_breaches_status ON data_breaches(status, discovered_at DESC);
