-- Account profile, POPIA requests and session history.
ALTER TABLE users ADD COLUMN deletion_requested_at TEXT;

CREATE TABLE account_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL CHECK (kind IN ('export','delete')),
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('requested','completed','rejected')),
  reference TEXT NOT NULL UNIQUE,
  detail_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  completed_at TEXT
);
CREATE INDEX idx_account_requests_user ON account_requests(user_id, created_at DESC);

CREATE TABLE auth_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  method TEXT NOT NULL CHECK (method IN ('email','staff_totp')),
  user_agent TEXT,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  revoked_at TEXT
);
CREATE INDEX idx_auth_sessions_user ON auth_sessions(user_id, last_seen_at DESC);
