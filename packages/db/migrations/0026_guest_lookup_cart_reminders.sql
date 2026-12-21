-- GRW-006: guest order lookup and lawful, opt-in cart reminders.
CREATE TABLE cart_reminders (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  cart_json TEXT NOT NULL,
  locale TEXT NOT NULL DEFAULT 'en' CHECK (locale IN ('en','zu','af')),
  consent_version TEXT NOT NULL,
  consented_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sending','sent','cancelled','unsubscribed','failed')),
  remind_at TEXT NOT NULL,
  sent_at TEXT,
  unsubscribe_token TEXT NOT NULL UNIQUE,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_cart_reminders_due ON cart_reminders(status, remind_at);
