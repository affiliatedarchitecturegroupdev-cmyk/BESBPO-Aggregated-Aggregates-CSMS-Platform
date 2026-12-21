ALTER TABLE support_tickets ADD COLUMN reference TEXT;
ALTER TABLE support_tickets ADD COLUMN category TEXT NOT NULL DEFAULT 'order';
ALTER TABLE support_tickets ADD COLUMN priority TEXT NOT NULL DEFAULT 'normal';
ALTER TABLE support_tickets ADD COLUMN full_name TEXT;
ALTER TABLE support_tickets ADD COLUMN email TEXT;
ALTER TABLE support_tickets ADD COLUMN message TEXT;
ALTER TABLE support_tickets ADD COLUMN order_reference TEXT;
ALTER TABLE support_tickets ADD COLUMN complaint INTEGER NOT NULL DEFAULT 0;
ALTER TABLE support_tickets ADD COLUMN assigned_to TEXT;
ALTER TABLE support_tickets ADD COLUMN updated_at TEXT;
ALTER TABLE support_tickets ADD COLUMN closed_at TEXT;

CREATE UNIQUE INDEX support_tickets_reference ON support_tickets(reference);
CREATE INDEX support_tickets_state ON support_tickets(state, created_at);

CREATE TABLE support_ticket_messages (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  author_kind TEXT NOT NULL CHECK (author_kind IN ('customer','staff','system')),
  author_name TEXT,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX support_ticket_messages_ticket ON support_ticket_messages(ticket_id, created_at);
