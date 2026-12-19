import type {
  CreatorBankAccount,
  CreatorBankAccountWrite,
  CreatorPayout,
  CreatorPayoutPrepare,
  CreatorStatement,
  CreatorStatements,
} from "@csms/shared";
import { openSecret, payoutDueDate, sealSecret } from "@csms/shared/payout";
import { CreatorError } from "./creators.ts";
import { audit, newId, nowIso } from "./db.ts";

const encoder = new TextEncoder();
const COOLING_OFF_DAYS = 7;
const DAY_MS = 86_400_000;

const sha256 = async (value: string): Promise<string> => {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
};

interface CreatorIdentity {
  id: string;
  handle: string | null;
  status: string;
}

interface BankRow {
  creator_id: string;
  account_holder: string;
  bank_name: string;
  branch_code: string;
  account_number_sealed: string;
  account_number_iv: string;
  account_number_last4: string;
  account_number_hash: string;
  verified_at: string | null;
  verified_by: string | null;
  cooling_off_until: string;
  created_at: string;
  updated_at: string;
}

const creatorForUser = async (db: D1Database, userId: string): Promise<CreatorIdentity> => {
  const row = await db.prepare("SELECT id, handle, status FROM creators WHERE user_id=?").bind(userId).first<CreatorIdentity>();
  if (!row) throw new CreatorError(404, "not_found", "creator profile not found");
  return row;
};

const bankRow = async (db: D1Database, creatorId: string): Promise<BankRow | null> =>
  db.prepare("SELECT * FROM creator_payout_accounts WHERE creator_id=?").bind(creatorId).first<BankRow>();

const mapBank = (row: BankRow): CreatorBankAccount => ({
  accountHolder: row.account_holder,
  bankName: row.bank_name,
  branchCode: row.branch_code,
  last4: row.account_number_last4,
  verified: Boolean(row.verified_at),
  coolingOffUntil: row.cooling_off_until,
  ...(row.verified_at ? { verifiedAt: row.verified_at } : {}),
});

export async function saveBankAccount(
  db: D1Database,
  userId: string,
  input: CreatorBankAccountWrite,
  secret: string,
): Promise<CreatorBankAccount> {
  const creator = await creatorForUser(db, userId);
  const sealed = await sealSecret(input.accountNumber, secret);
  const now = nowIso();
  const coolingOffUntil = new Date(Date.now() + COOLING_OFF_DAYS * DAY_MS).toISOString();
  const last4 = input.accountNumber.slice(-4);
  const hash = await sha256(input.accountNumber);
  await db
    .prepare(
      `INSERT INTO creator_payout_accounts
       (creator_id, account_holder, bank_name, branch_code, account_number_sealed, account_number_iv, account_number_last4, account_number_hash, verified_at, verified_by, cooling_off_until, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,NULL,NULL,?,?,?)
       ON CONFLICT(creator_id) DO UPDATE SET
         account_holder=excluded.account_holder, bank_name=excluded.bank_name, branch_code=excluded.branch_code,
         account_number_sealed=excluded.account_number_sealed, account_number_iv=excluded.account_number_iv,
         account_number_last4=excluded.account_number_last4, account_number_hash=excluded.account_number_hash,
         verified_at=NULL, verified_by=NULL, cooling_off_until=excluded.cooling_off_until, updated_at=excluded.updated_at`,
    )
    .bind(
      creator.id,
      input.accountHolder,
      input.bankName,
      input.branchCode,
      sealed.sealed,
      sealed.iv,
      last4,
      hash,
      coolingOffUntil,
      now,
      now,
    )
    .run();
  await audit(db, {
    actorId: userId,
    actorRole: "customer",
    action: "creator.bank_account_saved",
    entity: "creator",
    entityId: creator.id,
    detail: { bankName: input.bankName, last4, coolingOffUntil },
  });
  const saved = await bankRow(db, creator.id);
  if (!saved) throw new CreatorError(409, "conflict", "bank account could not be saved");
  return mapBank(saved);
}

export async function verifyBankAccount(
  db: D1Database,
  actorId: string | null,
  actorRole: string | null,
  creatorId: string,
): Promise<CreatorBankAccount> {
  const row = await bankRow(db, creatorId);
  if (!row) throw new CreatorError(404, "not_found", "bank account not found");
  if (row.cooling_off_until > nowIso()) {
    throw new CreatorError(409, "conflict", `bank account cooling-off ends ${row.cooling_off_until.slice(0, 10)}`);
  }
  const at = nowIso();
  await db
    .prepare("UPDATE creator_payout_accounts SET verified_at=?, verified_by=?, updated_at=? WHERE creator_id=?")
    .bind(at, actorId, at, creatorId)
    .run();
  await audit(db, {
    actorId,
    actorRole,
    action: "creator.bank_account_verified",
    entity: "creator",
    entityId: creatorId,
    detail: { last4: row.account_number_last4 },
  });
  const saved = await bankRow(db, creatorId);
  if (!saved) throw new CreatorError(404, "not_found", "bank account not found");
  return mapBank(saved);
}

const monthEnd = (period: string): string => {
  const [year = 0, month = 0] = period.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
};

export async function creatorStatements(db: D1Database, userId: string): Promise<CreatorStatements> {
  const creator = await creatorForUser(db, userId);
  const rows = await db
    .prepare(
      `SELECT substr(COALESCE(confirmed_at, created_at),1,7) AS period,
        SUM(CASE WHEN status='confirmed' THEN amount_cents ELSE 0 END) AS confirmed_cents,
        SUM(CASE WHEN status='paid' THEN amount_cents ELSE 0 END) AS paid_cents,
        SUM(CASE WHEN status='confirmed' AND id NOT IN (SELECT earning_id FROM creator_payout_items) THEN amount_cents ELSE 0 END) AS awaiting_cents
       FROM earnings WHERE creator_id=? GROUP BY period ORDER BY period DESC LIMIT 24`,
    )
    .bind(creator.id)
    .all<{ period: string; confirmed_cents: number; paid_cents: number; awaiting_cents: number }>();
  const payouts = await db
    .prepare("SELECT period_start, status FROM creator_payouts WHERE creator_id=? ORDER BY period_start DESC")
    .bind(creator.id)
    .all<{ period_start: string; status: string }>();
  const statusByPeriod = new Map(payouts.results.map((row) => [row.period_start.slice(0, 7), row.status]));
  const items: CreatorStatement[] = rows.results.map((row) => {
    const end = monthEnd(row.period);
    const status = statusByPeriod.get(row.period);
    return {
      period: row.period,
      confirmedCents: Number(row.confirmed_cents),
      paidCents: Number(row.paid_cents),
      awaitingPayoutCents: Number(row.awaiting_cents),
      payoutDueBy: payoutDueDate(end),
      ...(status ? { payoutStatus: status } : {}),
    };
  });
  const bank = await bankRow(db, creator.id);
  return { items, ...(bank ? { bank: mapBank(bank) } : {}) };
}

interface PayoutRow {
  id: string;
  creator_id: string;
  creator_handle: string | null;
  amount_cents: number;
  period_start: string;
  period_end: string;
  status: CreatorPayout["status"];
  prepared_by: string;
  approved_by: string | null;
  paid_by: string | null;
  payment_reference: string | null;
  prepared_at: string;
  approved_at: string | null;
  paid_at: string | null;
}

const mapPayout = (row: PayoutRow): CreatorPayout => ({
  id: row.id,
  creatorId: row.creator_id,
  creatorHandle: row.creator_handle ?? "",
  amountCents: Number(row.amount_cents),
  periodStart: row.period_start,
  periodEnd: row.period_end,
  status: row.status,
  preparedBy: row.prepared_by,
  ...(row.approved_by ? { approvedBy: row.approved_by } : {}),
  ...(row.paid_by ? { paidBy: row.paid_by } : {}),
  ...(row.payment_reference ? { paymentReference: row.payment_reference } : {}),
  preparedAt: row.prepared_at,
  ...(row.approved_at ? { approvedAt: row.approved_at } : {}),
  ...(row.paid_at ? { paidAt: row.paid_at } : {}),
  dueBy: payoutDueDate(row.period_end),
});

const selectPayout = `SELECT p.id, p.creator_id, c.handle AS creator_handle, p.amount_cents, p.period_start, p.period_end,
  p.status, p.prepared_by, p.approved_by, p.paid_by, p.payment_reference, p.prepared_at, p.approved_at, p.paid_at
  FROM creator_payouts p JOIN creators c ON c.id=p.creator_id`;

export async function listPayouts(db: D1Database, status?: string): Promise<CreatorPayout[]> {
  const allowed = ["prepared", "approved", "paid", "cancelled"].includes(status ?? "") ? status : null;
  const rows = allowed
    ? await db.prepare(`${selectPayout} WHERE p.status=? ORDER BY p.prepared_at DESC LIMIT 100`).bind(allowed).all<PayoutRow>()
    : await db.prepare(`${selectPayout} ORDER BY p.prepared_at DESC LIMIT 100`).all<PayoutRow>();
  return rows.results.map(mapPayout);
}

export async function preparePayout(
  db: D1Database,
  actorId: string | null,
  actorRole: string | null,
  input: CreatorPayoutPrepare,
): Promise<CreatorPayout> {
  const today = nowIso().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.periodStart) || !/^\d{4}-\d{2}-\d{2}$/.test(input.periodEnd)) {
    throw new CreatorError(400, "invalid_request", "period start and end must be dates");
  }
  if (input.periodStart > input.periodEnd) throw new CreatorError(400, "invalid_request", "period start must be before end");
  if (input.periodEnd >= today) throw new CreatorError(409, "conflict", "the payout period must be closed");
  const bank = await bankRow(db, input.creatorId);
  if (!bank?.verified_at) throw new CreatorError(409, "conflict", "the creator bank account is not verified");
  if (bank.cooling_off_until > nowIso()) throw new CreatorError(409, "conflict", "the bank account is still in cooling-off");
  const earnings = await db
    .prepare(
      `SELECT id, amount_cents FROM earnings
       WHERE creator_id=? AND status='confirmed' AND confirmed_at IS NOT NULL
         AND substr(confirmed_at,1,10) BETWEEN ? AND ?
         AND id NOT IN (SELECT earning_id FROM creator_payout_items)
       ORDER BY confirmed_at`,
    )
    .bind(input.creatorId, input.periodStart, input.periodEnd)
    .all<{ id: string; amount_cents: number }>();
  if (earnings.results.length === 0) throw new CreatorError(409, "conflict", "no confirmed earnings in that period");
  const amount = earnings.results.reduce((sum, row) => sum + Number(row.amount_cents), 0);
  const id = newId("po");
  const now = nowIso();
  const statements = [
    db
      .prepare(
        "INSERT INTO creator_payouts (id, creator_id, period_start, period_end, amount_cents, status, prepared_by, prepared_at) VALUES (?,?,?,?,?,'prepared',?,?)",
      )
      .bind(id, input.creatorId, input.periodStart, input.periodEnd, amount, actorId, now),
    ...earnings.results.map((earning) =>
      db
        .prepare("INSERT INTO creator_payout_items (payout_id, earning_id, amount_cents) VALUES (?,?,?)")
        .bind(id, earning.id, earning.amount_cents),
    ),
  ];
  try {
    await db.batch(statements);
  } catch {
    throw new CreatorError(409, "conflict", "a payout already exists for that creator and period");
  }
  await audit(db, {
    actorId,
    actorRole,
    action: "creator.payout_prepared",
    entity: "creator_payout",
    entityId: id,
    detail: { creatorId: input.creatorId, amountCents: amount, periodStart: input.periodStart, periodEnd: input.periodEnd },
  });
  const row = await db.prepare(`${selectPayout} WHERE p.id=?`).bind(id).first<PayoutRow>();
  if (!row) throw new CreatorError(409, "conflict", "payout could not be prepared");
  return mapPayout(row);
}

export async function approvePayout(db: D1Database, actorId: string | null, actorRole: string | null, id: string): Promise<void> {
  const row = await db.prepare("SELECT status, prepared_by FROM creator_payouts WHERE id=?").bind(id).first<{
    status: string;
    prepared_by: string;
  }>();
  if (!row) throw new CreatorError(404, "not_found", "payout not found");
  if (row.status !== "prepared") throw new CreatorError(409, "conflict", `payout is ${row.status}`);
  if (!actorId || row.prepared_by === actorId) throw new CreatorError(409, "conflict", "the approver must differ from the preparer");
  const at = nowIso();
  try {
    await db
      .prepare("UPDATE creator_payouts SET status='approved', approved_by=?, approved_at=? WHERE id=? AND status='prepared'")
      .bind(actorId, at, id)
      .run();
  } catch {
    throw new CreatorError(409, "conflict", "the approver must differ from the preparer");
  }
  await audit(db, { actorId, actorRole, action: "creator.payout_approved", entity: "creator_payout", entityId: id, detail: { at } });
}

export async function payPayout(
  db: D1Database,
  actorId: string | null,
  actorRole: string | null,
  id: string,
  paymentReference: string,
): Promise<void> {
  const row = await db.prepare("SELECT status, approved_by, amount_cents FROM creator_payouts WHERE id=?").bind(id).first<{
    status: string;
    approved_by: string | null;
    amount_cents: number;
  }>();
  if (!row) throw new CreatorError(404, "not_found", "payout not found");
  if (row.status !== "approved") throw new CreatorError(409, "conflict", `payout is ${row.status}`);
  if (!actorId || row.approved_by === actorId) throw new CreatorError(409, "conflict", "the payer must differ from the approver");
  const at = nowIso();
  const statements = [
    db
      .prepare("UPDATE creator_payouts SET status='paid', paid_by=?, paid_at=?, payment_reference=? WHERE id=? AND status='approved'")
      .bind(actorId, at, paymentReference, id),
    db
      .prepare("UPDATE earnings SET status='paid', paid_at=? WHERE id IN (SELECT earning_id FROM creator_payout_items WHERE payout_id=?)")
      .bind(at, id),
  ];
  try {
    await db.batch(statements);
  } catch {
    throw new CreatorError(409, "conflict", "the payer must differ from the approver");
  }
  await audit(db, {
    actorId,
    actorRole,
    action: "creator.payout_paid",
    entity: "creator_payout",
    entityId: id,
    detail: { paymentReference, amountCents: row.amount_cents, at },
  });
}

export async function payoutBankDetails(
  db: D1Database,
  actorId: string | null,
  actorRole: string | null,
  id: string,
  secret: string,
): Promise<{ accountHolder: string; bankName: string; branchCode: string; accountNumber: string }> {
  const row = await db
    .prepare(`SELECT a.* FROM creator_payout_accounts a JOIN creator_payouts p ON p.creator_id=a.creator_id WHERE p.id=?`)
    .bind(id)
    .first<BankRow>();
  if (!row) throw new CreatorError(404, "not_found", "payout bank account not found");
  await audit(db, {
    actorId,
    actorRole,
    action: "creator.payout_bank_viewed",
    entity: "creator_payout",
    entityId: id,
    detail: { last4: row.account_number_last4 },
  });
  return {
    accountHolder: row.account_holder,
    bankName: row.bank_name,
    branchCode: row.branch_code,
    accountNumber: await openSecret(row.account_number_sealed, row.account_number_iv, secret),
  };
}
