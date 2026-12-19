-- Email verification without passwords. The raw token is only shown in non-production.
ALTER TABLE users ADD COLUMN email_verified_at TEXT;

CREATE TABLE email_verifications (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  purpose TEXT NOT NULL DEFAULT 'verify' CHECK (purpose IN ('verify','login')),
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_email_verifications_email ON email_verifications(email, created_at);
CREATE INDEX idx_email_verifications_expiry ON email_verifications(expires_at);
