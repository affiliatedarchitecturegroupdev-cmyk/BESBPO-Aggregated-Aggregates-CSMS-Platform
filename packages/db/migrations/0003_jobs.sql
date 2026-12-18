-- Background jobs: quote expiry scans and lender polling backoff.
CREATE INDEX idx_quotes_expiry ON quotes(status, expires_at);
ALTER TABLE loans ADD COLUMN poll_attempts INTEGER NOT NULL DEFAULT 0;
