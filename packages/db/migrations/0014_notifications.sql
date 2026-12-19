-- In-app notifications and WhatsApp outbox. WhatsApp sends stay blocked until Meta approves the templates.
CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  href TEXT,
  read_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_notifications_user ON notifications(user_id, created_at DESC);
CREATE INDEX idx_notifications_unread ON notifications(user_id, read_at);

CREATE TABLE whatsapp_outbox (
  id TEXT PRIMARY KEY,
  to_mobile TEXT NOT NULL,
  template TEXT NOT NULL,
  locale TEXT NOT NULL CHECK (locale IN ('en','zu','af')),
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','logged','blocked','failed')),
  provider_id TEXT,
  error TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  sent_at TEXT
);
CREATE INDEX idx_whatsapp_outbox_status ON whatsapp_outbox(status, created_at);
