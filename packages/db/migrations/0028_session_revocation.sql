-- SEC-001 / T1: invalidate every token minted before a customer signs out everywhere.
ALTER TABLE users ADD COLUMN sessions_revoked_at TEXT;
