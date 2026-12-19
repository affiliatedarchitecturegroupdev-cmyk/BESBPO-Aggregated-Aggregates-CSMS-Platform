-- Consent history. The current choice also lives in the csms_consent cookie for signed-out visitors.
CREATE TABLE consent_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  analytics INTEGER NOT NULL DEFAULT 0 CHECK (analytics IN (0,1)),
  marketing INTEGER NOT NULL DEFAULT 0 CHECK (marketing IN (0,1)),
  source TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_consent_events_user ON consent_events(user_id, created_at DESC);
