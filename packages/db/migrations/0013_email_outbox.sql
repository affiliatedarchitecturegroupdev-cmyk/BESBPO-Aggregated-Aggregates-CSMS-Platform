-- Transactional email outbox. A worker drains queued rows through Resend.
CREATE TABLE email_outbox (
  id TEXT PRIMARY KEY,
  to_email TEXT NOT NULL,
  template TEXT NOT NULL,
  locale TEXT NOT NULL CHECK (locale IN ('en','zu','af')),
  subject TEXT NOT NULL,
  html TEXT NOT NULL,
  text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','logged','failed')),
  provider_id TEXT,
  error TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  sent_at TEXT
);
CREATE INDEX idx_email_outbox_status ON email_outbox(status, created_at);
CREATE INDEX idx_email_outbox_recipient ON email_outbox(to_email, created_at);
