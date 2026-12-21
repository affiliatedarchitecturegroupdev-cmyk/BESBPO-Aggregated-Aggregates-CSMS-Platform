import { audit, newId, nowIso } from "./db.ts";

/** One point per R100 of materials and labour. Points are a discount, never cash or a credit promise. */
export const LOYALTY_POINTS_PER_RAND = 100;
export const LOYALTY_POINT_VALUE_CENTS = 50;
export const LOYALTY_REDEEM_STEPS = [100, 250, 500, 1000] as const;
export const MIN_VOUCHER_SPEND_CENTS = 500_000;
export const REFERRAL_REFERRER_POINTS = 500;
export const REFERRAL_REFEREE_POINTS = 250;
export const VOUCHER_VALID_MONTHS = 12;

export class LoyaltyError extends Error {
  status: 400 | 404 | 409;
  code: string;

  constructor(status: 400 | 404 | 409, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface LoyaltyAccountRow {
  user_id: string;
  points_balance: number;
  lifetime_points: number;
  referral_code: string;
  referred_by_user_id: string | null;
  created_at: string;
  updated_at: string;
}

const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const randomCode = (prefix: string, length: number): string => {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return `${prefix}${Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("")}`;
};

export async function ensureLoyaltyAccount(db: D1Database, userId: string): Promise<LoyaltyAccountRow> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = randomCode("AA-", 6);
    const at = nowIso();
    await db
      .prepare(
        "INSERT OR IGNORE INTO loyalty_accounts (user_id, points_balance, lifetime_points, referral_code, created_at, updated_at) VALUES (?,0,0,?,?,?)",
      )
      .bind(userId, code, at, at)
      .run();
    const row = await db.prepare("SELECT * FROM loyalty_accounts WHERE user_id=?").bind(userId).first<LoyaltyAccountRow>();
    if (row) return row;
  }
  throw new LoyaltyError(409, "referral_code_unavailable", "referral code could not be allocated");
}

const addEntry = async (
  db: D1Database,
  input: { userId: string; orderId: string | null; points: number; kind: "earn" | "redeem" | "referral" | "adjustment"; reason: string },
): Promise<boolean> => {
  const at = nowIso();
  const result = await db
    .prepare("INSERT OR IGNORE INTO loyalty_entries (id, user_id, order_id, points, kind, reason, created_at) VALUES (?,?,?,?,?,?,?)")
    .bind(newId("loy"), input.userId, input.orderId, input.points, input.kind, input.reason, at)
    .run();
  if (Number(result.meta.changes ?? 0) === 0) return false;
  const lifetime = Math.max(0, input.points);
  await db
    .prepare("UPDATE loyalty_accounts SET points_balance=points_balance+?, lifetime_points=lifetime_points+?, updated_at=? WHERE user_id=?")
    .bind(input.points, lifetime, at, input.userId)
    .run();
  return true;
};

export interface LoyaltySummary {
  pointsBalance: number;
  lifetimePoints: number;
  referralCode: string;
  referralPath: string;
  pointValueCents: number;
  redeemSteps: readonly number[];
  vouchers: {
    id: string;
    code: string;
    kind: string;
    valueCents: number;
    minSpendCents: number;
    expiresAt: string;
  }[];
  entries: { at: string; points: number; kind: string; reason: string; orderRef: string | null }[];
}

export async function loyaltySummary(db: D1Database, userId: string): Promise<LoyaltySummary> {
  const account = await ensureLoyaltyAccount(db, userId);
  const [vouchers, entries] = await Promise.all([
    db
      .prepare(
        "SELECT id, code, kind, value_cents, min_spend_cents, expires_at FROM vouchers WHERE user_id=? AND status='active' AND expires_at>? ORDER BY expires_at ASC LIMIT 20",
      )
      .bind(userId, nowIso())
      .all<{ id: string; code: string; kind: string; value_cents: number; min_spend_cents: number; expires_at: string }>(),
    db
      .prepare(
        `SELECT e.created_at, e.points, e.kind, e.reason, o.order_ref FROM loyalty_entries e
         LEFT JOIN orders o ON o.id=e.order_id WHERE e.user_id=? ORDER BY e.created_at DESC LIMIT 25`,
      )
      .bind(userId)
      .all<{ created_at: string; points: number; kind: string; reason: string; order_ref: string | null }>(),
  ]);
  return {
    pointsBalance: Number(account.points_balance),
    lifetimePoints: Number(account.lifetime_points),
    referralCode: account.referral_code,
    referralPath: `/c/${account.referral_code}`,
    pointValueCents: LOYALTY_POINT_VALUE_CENTS,
    redeemSteps: LOYALTY_REDEEM_STEPS,
    vouchers: vouchers.results.map((row) => ({
      id: row.id,
      code: row.code,
      kind: row.kind,
      valueCents: Number(row.value_cents),
      minSpendCents: Number(row.min_spend_cents),
      expiresAt: row.expires_at,
    })),
    entries: entries.results.map((row) => ({
      at: row.created_at,
      points: Number(row.points),
      kind: row.kind,
      reason: row.reason,
      orderRef: row.order_ref,
    })),
  };
}

export interface VoucherDto {
  id: string;
  code: string;
  valueCents: number;
  minSpendCents: number;
  expiresAt: string;
}

export async function redeemPoints(db: D1Database, userId: string, points: number): Promise<VoucherDto> {
  if (!LOYALTY_REDEEM_STEPS.includes(points as (typeof LOYALTY_REDEEM_STEPS)[number])) {
    throw new LoyaltyError(400, "invalid_redemption", "choose one of the listed point bundles");
  }
  await ensureLoyaltyAccount(db, userId);
  const valueCents = points * LOYALTY_POINT_VALUE_CENTS;
  const minSpendCents = Math.max(MIN_VOUCHER_SPEND_CENTS, valueCents * 2);
  const at = nowIso();
  const debited = await db
    .prepare("UPDATE loyalty_accounts SET points_balance=points_balance-?, updated_at=? WHERE user_id=? AND points_balance>=?")
    .bind(points, at, userId, points)
    .run();
  if (Number(debited.meta.changes ?? 0) === 0) throw new LoyaltyError(400, "insufficient_points", "not enough points for that bundle");
  const id = newId("vou");
  const code = randomCode("AAV-", 8);
  const expiresAt = new Date(Date.now() + VOUCHER_VALID_MONTHS * 30 * 86_400_000).toISOString();
  try {
    await db.batch([
      db
        .prepare("INSERT INTO loyalty_entries (id, user_id, order_id, points, kind, reason, created_at) VALUES (?,?,?,?,?,?,?)")
        .bind(newId("loy"), userId, null, -points, "redeem", `Redeemed ${points} points`, at),
      db
        .prepare(
          "INSERT INTO vouchers (id, code, user_id, kind, value_cents, min_spend_cents, status, expires_at, created_at) VALUES (?,?,?,'loyalty',?,?,'active',?,?)",
        )
        .bind(id, code, userId, valueCents, minSpendCents, expiresAt, at),
    ]);
  } catch (error) {
    await db.prepare("UPDATE loyalty_accounts SET points_balance=points_balance+? WHERE user_id=?").bind(points, userId).run();
    throw error;
  }
  await audit(db, {
    actorId: userId,
    actorRole: "customer",
    action: "loyalty.redeemed",
    entity: "voucher",
    entityId: id,
    detail: { points, valueCents, minSpendCents, code },
  });
  return { id, code, valueCents, minSpendCents, expiresAt };
}

/** Called once when an order reaches delivered. Both writes are idempotent per user, order and kind. */
export async function awardLoyaltyForDeliveredOrder(db: D1Database, orderId: string): Promise<void> {
  const order = await db
    .prepare(
      `SELECT o.id, o.order_ref, o.user_id, o.referrer_code, q.materials_cents, q.labour_cents
       FROM orders o JOIN quotes q ON q.id=o.quote_id WHERE o.id=?`,
    )
    .bind(orderId)
    .first<{
      id: string;
      order_ref: string;
      user_id: string;
      referrer_code: string | null;
      materials_cents: number;
      labour_cents: number;
    }>();
  if (!order) return;
  const buyer = await ensureLoyaltyAccount(db, order.user_id);
  const basis = Number(order.materials_cents) + Number(order.labour_cents);
  const points = Math.floor(basis / (LOYALTY_POINTS_PER_RAND * 100));
  if (
    points > 0 &&
    (await addEntry(db, {
      userId: order.user_id,
      orderId: order.id,
      points,
      kind: "earn",
      reason: `Order ${order.order_ref} delivered`,
    }))
  ) {
    await audit(db, {
      actorId: null,
      actorRole: "system",
      action: "loyalty.earned",
      entity: "order",
      entityId: order.id,
      detail: { points, basisCents: basis },
    });
  }

  if (!order.referrer_code) return;
  const creatorEarning = await db.prepare("SELECT id FROM earnings WHERE order_id=?").bind(order.id).first<{ id: string }>();
  if (creatorEarning) return;
  const referrer = await db
    .prepare("SELECT user_id FROM loyalty_accounts WHERE referral_code=? AND user_id<>?")
    .bind(order.referrer_code.trim().toUpperCase(), order.user_id)
    .first<{ user_id: string }>();
  if (!referrer || buyer.referred_by_user_id) return;
  const prior = await db
    .prepare("SELECT COUNT(*) AS count FROM orders WHERE user_id=? AND id<>? AND state IN ('delivered','closed')")
    .bind(order.user_id, order.id)
    .first<{ count: number }>();
  if (Number(prior?.count ?? 0) > 0) return;

  await db
    .prepare("UPDATE loyalty_accounts SET referred_by_user_id=?, updated_at=? WHERE user_id=? AND referred_by_user_id IS NULL")
    .bind(referrer.user_id, nowIso(), order.user_id)
    .run();
  await addEntry(db, {
    userId: referrer.user_id,
    orderId: order.id,
    points: REFERRAL_REFERRER_POINTS,
    kind: "referral",
    reason: `Referred ${order.order_ref}`,
  });
  await addEntry(db, {
    userId: order.user_id,
    orderId: order.id,
    points: REFERRAL_REFEREE_POINTS,
    kind: "referral",
    reason: "Joined through a friend",
  });
  await audit(db, {
    actorId: null,
    actorRole: "system",
    action: "loyalty.referral_settled",
    entity: "order",
    entityId: order.id,
    detail: { referrerId: referrer.user_id, referrerPoints: REFERRAL_REFERRER_POINTS, refereePoints: REFERRAL_REFEREE_POINTS },
  });
}

export interface ActiveVoucherRow {
  id: string;
  code: string;
  value_cents: number;
  min_spend_cents: number;
  expires_at: string;
}

export async function findActiveVoucher(db: D1Database, userId: string, code: string): Promise<ActiveVoucherRow | null> {
  return db
    .prepare(
      "SELECT id, code, value_cents, min_spend_cents, expires_at FROM vouchers WHERE upper(code)=? AND user_id=? AND status='active' AND expires_at>?",
    )
    .bind(code.trim().toUpperCase(), userId, nowIso())
    .first<ActiveVoucherRow>();
}

export async function issueCampaignVoucher(
  db: D1Database,
  input: { email: string; valueCents: number; minSpendCents: number; expiresAt: string; kind: "campaign" | "creator" | "referral" },
): Promise<VoucherDto & { userId: string }> {
  const user = await db.prepare("SELECT id FROM users WHERE lower(email)=?").bind(input.email.toLowerCase()).first<{ id: string }>();
  if (!user) throw new LoyaltyError(404, "not_found", "customer not found");
  const id = newId("vou");
  const code = randomCode("AAV-", 8);
  await db
    .prepare(
      "INSERT INTO vouchers (id, code, user_id, kind, value_cents, min_spend_cents, status, expires_at, created_at) VALUES (?,?,?,?,?,?,'active',?,?)",
    )
    .bind(id, code, user.id, input.kind, input.valueCents, input.minSpendCents, input.expiresAt, nowIso())
    .run();
  return {
    id,
    code,
    userId: user.id,
    valueCents: input.valueCents,
    minSpendCents: input.minSpendCents,
    expiresAt: input.expiresAt,
  };
}

export async function adminLoyalty(db: D1Database): Promise<Record<string, unknown>> {
  const [vouchers, accounts] = await Promise.all([
    db
      .prepare(
        `SELECT v.id, v.code, v.kind, v.value_cents, v.min_spend_cents, v.status, v.expires_at, v.created_at, u.email
         FROM vouchers v JOIN users u ON u.id=v.user_id ORDER BY v.created_at DESC LIMIT 50`,
      )
      .all<Record<string, unknown>>(),
    db
      .prepare(
        `SELECT a.user_id, u.email, a.points_balance, a.lifetime_points, a.referral_code
         FROM loyalty_accounts a JOIN users u ON u.id=a.user_id ORDER BY a.lifetime_points DESC LIMIT 30`,
      )
      .all<Record<string, unknown>>(),
  ]);
  return { vouchers: vouchers.results, accounts: accounts.results };
}

export async function voidVoucher(db: D1Database, id: string): Promise<void> {
  const result = await db.prepare("UPDATE vouchers SET status='void' WHERE id=? AND status='active'").bind(id).run();
  if (Number(result.meta.changes ?? 0) === 0) throw new LoyaltyError(409, "conflict", "voucher is not active");
}
