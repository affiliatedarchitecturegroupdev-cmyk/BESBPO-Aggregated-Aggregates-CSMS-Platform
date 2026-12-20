-- SUP-002: supplier order channel, dispatch evidence and the four-business-hour confirmation clock.
ALTER TABLE supplier_orders ADD COLUMN channel TEXT CHECK (channel IN ('email','portal','whatsapp'));
ALTER TABLE supplier_orders ADD COLUMN contact TEXT;
ALTER TABLE supplier_orders ADD COLUMN sent_at TEXT;
ALTER TABLE supplier_orders ADD COLUMN confirm_due_at TEXT;
ALTER TABLE supplier_orders ADD COLUMN decline_reason TEXT;
ALTER TABLE supplier_orders ADD COLUMN last_reminder_at TEXT;
CREATE INDEX idx_supplier_orders_sla ON supplier_orders(state, confirm_due_at);
