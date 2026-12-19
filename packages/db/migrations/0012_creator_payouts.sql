-- Creator EFT accounts, monthly statements and two-person payouts.
CREATE TABLE creator_payout_accounts (
  creator_id TEXT PRIMARY KEY REFERENCES creators(id) ON DELETE CASCADE,
  account_holder TEXT NOT NULL,
  bank_name TEXT NOT NULL,
  branch_code TEXT NOT NULL,
  account_number_sealed TEXT NOT NULL,
  account_number_iv TEXT NOT NULL,
  account_number_last4 TEXT NOT NULL,
  account_number_hash TEXT NOT NULL,
  verified_at TEXT,
  verified_by TEXT,
  cooling_off_until TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE creator_payouts (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL REFERENCES creators(id),
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  status TEXT NOT NULL DEFAULT 'prepared' CHECK (status IN ('prepared','approved','paid','cancelled')),
  payment_reference TEXT,
  prepared_by TEXT NOT NULL,
  approved_by TEXT,
  paid_by TEXT,
  prepared_at TEXT NOT NULL,
  approved_at TEXT,
  paid_at TEXT,
  note TEXT
);
CREATE UNIQUE INDEX idx_creator_payouts_period ON creator_payouts(creator_id, period_start, period_end);
CREATE INDEX idx_creator_payouts_status ON creator_payouts(status, prepared_at);

CREATE TABLE creator_payout_items (
  payout_id TEXT NOT NULL REFERENCES creator_payouts(id) ON DELETE CASCADE,
  earning_id TEXT NOT NULL UNIQUE REFERENCES earnings(id),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  PRIMARY KEY (payout_id, earning_id)
);
CREATE INDEX idx_creator_payout_items_earning ON creator_payout_items(earning_id);

CREATE TRIGGER creator_payouts_two_person_approve
BEFORE UPDATE OF approved_by ON creator_payouts
FOR EACH ROW WHEN NEW.approved_by IS NOT NULL AND NEW.approved_by = NEW.prepared_by
BEGIN
  SELECT RAISE(ABORT, 'two person rule: approver must differ from preparer');
END;

CREATE TRIGGER creator_payouts_two_person_pay
BEFORE UPDATE OF paid_by ON creator_payouts
FOR EACH ROW WHEN NEW.paid_by IS NOT NULL AND NEW.paid_by = NEW.approved_by
BEGIN
  SELECT RAISE(ABORT, 'two person rule: payer must differ from approver');
END;
