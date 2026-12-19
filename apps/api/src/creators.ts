import { creatorCommissionCents, creatorRateBp } from "@csms/fee-engine";
import { audit, newId, nowIso } from "./db.ts";

export type CreatorMode = "voucher" | "cash";
export type CreatorStatus = "pending" | "active" | "suspended";
export type EarningStatus = "pending" | "confirmed" | "paid";

export interface CreatorLinkDto {
  id: string;
  code: string;
  label: string;
  destinationPath: string;
  active: boolean;
  clicks: number;
}

export interface CreatorShowcaseDto {
  id: string;
  title: string;
  description?: string;
  totalCents: number;
}

export interface CreatorDto {
  id: string;
  handle: string;
  displayName: string;
  bio?: string;
  mode: CreatorMode;
  status: CreatorStatus;
  rateBp: number;
  followers: number;
  following: boolean;
  links: CreatorLinkDto[];
  showcases: CreatorShowcaseDto[];
}

export interface CreatorEarningDto {
  id: string;
  creatorId: string;
  orderRef: string;
  basisCents: number;
  rateBp: number;
  amountCents: number;
  status: EarningStatus;
  createdAt: string;
  confirmedAt?: string;
  paidAt?: string;
}

interface CreatorRow {
  id: string;
  user_id: string;
  mode: CreatorMode;
  handle: string | null;
  display_name: string | null;
  bio: string | null;
  status: CreatorStatus;
  created_at: string | null;
}

const RESERVED_HANDLES = new Set(["me", "apply", "links", "dashboard", "admin", "new"]);

export class CreatorError extends Error {
  status: 400 | 403 | 404 | 409;
  code: "invalid_request" | "forbidden" | "not_found" | "conflict";
  constructor(status: 400 | 403 | 404 | 409, code: "invalid_request" | "forbidden" | "not_found" | "conflict", message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const normaliseHandle = (raw: string): string => raw.trim().toLowerCase();
const validHandle = (handle: string): boolean => /^[a-z0-9][a-z0-9-]{2,29}$/.test(handle) && !RESERVED_HANDLES.has(handle);
const validPath = (raw: string): boolean => raw.startsWith("/") && !raw.startsWith("//") && raw.length <= 200;

const referralCode = (handle: string): string => {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return `${handle}-${Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("")}`;
};

const mapLink = (row: {
  id: string;
  code: string;
  label: string;
  destination_path: string;
  active: number;
  clicks: number;
}): CreatorLinkDto => ({
  id: row.id,
  code: row.code,
  label: row.label,
  destinationPath: row.destination_path,
  active: Boolean(row.active),
  clicks: row.clicks,
});

const mapEarning = (row: {
  id: string;
  creator_id: string;
  order_ref: string;
  basis_cents: number;
  rate_bp: number;
  amount_cents: number;
  status: EarningStatus;
  created_at: string;
  confirmed_at: string | null;
  paid_at: string | null;
}): CreatorEarningDto => ({
  id: row.id,
  creatorId: row.creator_id,
  orderRef: row.order_ref,
  basisCents: row.basis_cents,
  rateBp: row.rate_bp,
  amountCents: row.amount_cents,
  status: row.status,
  createdAt: row.created_at,
  ...(row.confirmed_at ? { confirmedAt: row.confirmed_at } : {}),
  ...(row.paid_at ? { paidAt: row.paid_at } : {}),
});

const confirmedVolume = async (db: D1Database, creatorId: string): Promise<number> => {
  const month = nowIso().slice(0, 7);
  const row = await db
    .prepare(
      "SELECT COALESCE(SUM(basis_cents),0) AS v FROM earnings WHERE creator_id=? AND status IN ('confirmed','paid') AND substr(created_at,1,7)=?",
    )
    .bind(creatorId, month)
    .first<{ v: number }>();
  return Number(row?.v ?? 0);
};

const linksFor = async (db: D1Database, creatorId: string, activeOnly = false): Promise<CreatorLinkDto[]> => {
  const rows = await db
    .prepare(
      `SELECT id, code, label, destination_path, active, clicks FROM creator_links WHERE creator_id=?${activeOnly ? " AND active=1" : ""} ORDER BY created_at`,
    )
    .bind(creatorId)
    .all<{ id: string; code: string; label: string; destination_path: string; active: number; clicks: number }>();
  return rows.results.map(mapLink);
};

const showcasesFor = async (db: D1Database, creatorId: string): Promise<CreatorShowcaseDto[]> => {
  const rows = await db
    .prepare("SELECT id, title, description, total_cents FROM creator_showcases WHERE creator_id=? ORDER BY sort, created_at")
    .bind(creatorId)
    .all<{ id: string; title: string; description: string | null; total_cents: number }>();
  return rows.results.map((row) => ({
    id: row.id,
    title: row.title,
    ...(row.description ? { description: row.description } : {}),
    totalCents: row.total_cents,
  }));
};

const followersFor = async (db: D1Database, creatorId: string): Promise<number> => {
  const row = await db.prepare("SELECT COUNT(*) AS n FROM creator_follows WHERE creator_id=?").bind(creatorId).first<{ n: number }>();
  return Number(row?.n ?? 0);
};

const following = async (db: D1Database, creatorId: string, viewerId?: string): Promise<boolean> => {
  if (!viewerId) return false;
  const row = await db
    .prepare("SELECT 1 AS yes FROM creator_follows WHERE creator_id=? AND user_id=?")
    .bind(creatorId, viewerId)
    .first<{ yes: number }>();
  return Boolean(row);
};

const profile = async (db: D1Database, row: CreatorRow, viewerId?: string): Promise<CreatorDto> => {
  if (!row.handle) throw new CreatorError(404, "not_found", "creator not found");
  const volume = await confirmedVolume(db, row.id);
  return {
    id: row.id,
    handle: row.handle,
    displayName: row.display_name ?? row.handle,
    ...(row.bio ? { bio: row.bio } : {}),
    mode: row.mode,
    status: row.status,
    rateBp: creatorRateBp(row.mode, volume),
    followers: await followersFor(db, row.id),
    following: await following(db, row.id, viewerId),
    links: await linksFor(db, row.id, true),
    showcases: await showcasesFor(db, row.id),
  };
};

export async function listCreators(db: D1Database, viewerId?: string): Promise<CreatorDto[]> {
  const rows = await db
    .prepare("SELECT * FROM creators WHERE status='active' AND handle IS NOT NULL ORDER BY created_at DESC LIMIT 60")
    .all<CreatorRow>();
  return Promise.all(rows.results.map((row) => profile(db, row, viewerId)));
}

export async function getCreatorByHandle(db: D1Database, rawHandle: string, viewerId?: string): Promise<CreatorDto> {
  const row = await db
    .prepare("SELECT * FROM creators WHERE handle=? AND status='active'")
    .bind(normaliseHandle(rawHandle))
    .first<CreatorRow>();
  if (!row) throw new CreatorError(404, "not_found", "creator not found");
  return profile(db, row, viewerId);
}

const creatorRowForUser = async (db: D1Database, userId: string): Promise<CreatorRow | null> =>
  db.prepare("SELECT * FROM creators WHERE user_id=?").bind(userId).first<CreatorRow>();

export async function applyCreator(
  db: D1Database,
  userId: string,
  input: { handle: string; displayName: string; bio?: string; mode: CreatorMode },
): Promise<CreatorDto> {
  const handle = normaliseHandle(input.handle);
  if (!validHandle(handle)) throw new CreatorError(400, "invalid_request", "handle must be 3 to 30 lowercase letters, numbers or dashes");
  const existing = await creatorRowForUser(db, userId);
  const now = nowIso();
  if (existing) {
    if (existing.status === "active") throw new CreatorError(409, "conflict", "you already have an active creator profile");
    try {
      await db
        .prepare("UPDATE creators SET handle=?, display_name=?, bio=?, mode=?, status='pending' WHERE id=?")
        .bind(handle, input.displayName, input.bio ?? null, input.mode, existing.id)
        .run();
    } catch {
      throw new CreatorError(409, "conflict", "that handle is already taken");
    }
    await audit(db, {
      actorId: userId,
      actorRole: "customer",
      action: "creator.applied",
      entity: "creator",
      entityId: existing.id,
      detail: { mode: input.mode },
    });
    return profile(
      db,
      { ...existing, handle, display_name: input.displayName, bio: input.bio ?? null, mode: input.mode, status: "pending" },
      userId,
    );
  }
  const id = newId("cr");
  try {
    await db
      .prepare("INSERT INTO creators (id, user_id, mode, handle, display_name, bio, status, created_at) VALUES (?,?,?,?,?,?,'pending',?)")
      .bind(id, userId, input.mode, handle, input.displayName, input.bio ?? null, now)
      .run();
  } catch {
    throw new CreatorError(409, "conflict", "that handle is already taken");
  }
  await audit(db, {
    actorId: userId,
    actorRole: "customer",
    action: "creator.applied",
    entity: "creator",
    entityId: id,
    detail: { mode: input.mode },
  });
  return profile(
    db,
    {
      id,
      user_id: userId,
      mode: input.mode,
      handle,
      display_name: input.displayName,
      bio: input.bio ?? null,
      status: "pending",
      created_at: now,
    },
    userId,
  );
}

const requireCreator = async (db: D1Database, userId: string): Promise<CreatorRow> => {
  const row = await creatorRowForUser(db, userId);
  if (!row) throw new CreatorError(404, "not_found", "creator profile not found");
  return row;
};

export async function createCreatorLink(
  db: D1Database,
  userId: string,
  input: { label: string; destinationPath: string },
): Promise<CreatorLinkDto> {
  const creator = await requireCreator(db, userId);
  if (creator.status !== "active") throw new CreatorError(403, "forbidden", "creator profile is not active yet");
  if (!validPath(input.destinationPath)) throw new CreatorError(400, "invalid_request", "destination must be a local path starting with /");
  const count = await db.prepare("SELECT COUNT(*) AS n FROM creator_links WHERE creator_id=?").bind(creator.id).first<{ n: number }>();
  if (Number(count?.n ?? 0) >= 20) throw new CreatorError(409, "conflict", "link limit reached");
  const id = newId("cl");
  const code = referralCode(creator.handle ?? "creator");
  await db
    .prepare(
      "INSERT INTO creator_links (id, creator_id, code, label, destination_path, active, clicks, created_at) VALUES (?,?,?,?,?,1,0,?)",
    )
    .bind(id, creator.id, code, input.label, input.destinationPath, nowIso())
    .run();
  await audit(db, {
    actorId: userId,
    actorRole: "customer",
    action: "creator.link_created",
    entity: "creator_link",
    entityId: id,
    detail: {},
  });
  return { id, code, label: input.label, destinationPath: input.destinationPath, active: true, clicks: 0 };
}

export async function deactivateCreatorLink(db: D1Database, userId: string, id: string): Promise<void> {
  const creator = await requireCreator(db, userId);
  const result = await db.prepare("UPDATE creator_links SET active=0 WHERE id=? AND creator_id=?").bind(id, creator.id).run();
  if (Number(result.meta.changes ?? 0) === 0) throw new CreatorError(404, "not_found", "link not found");
  await audit(db, {
    actorId: userId,
    actorRole: "customer",
    action: "creator.link_deactivated",
    entity: "creator_link",
    entityId: id,
    detail: {},
  });
}

export async function trackCreatorClick(db: D1Database, code: string): Promise<{ destinationPath: string }> {
  const row = await db
    .prepare("SELECT id, destination_path FROM creator_links WHERE code=? AND active=1")
    .bind(code)
    .first<{ id: string; destination_path: string }>();
  if (!row) throw new CreatorError(404, "not_found", "link not found");
  await db.prepare("UPDATE creator_links SET clicks=clicks+1 WHERE id=?").bind(row.id).run();
  return { destinationPath: row.destination_path };
}

export async function followCreator(db: D1Database, userId: string, rawHandle: string): Promise<{ followers: number }> {
  const creator = await db
    .prepare("SELECT id FROM creators WHERE handle=? AND status='active'")
    .bind(normaliseHandle(rawHandle))
    .first<{ id: string }>();
  if (!creator) throw new CreatorError(404, "not_found", "creator not found");
  await db
    .prepare("INSERT INTO creator_follows (creator_id, user_id, created_at) VALUES (?,?,?) ON CONFLICT(creator_id,user_id) DO NOTHING")
    .bind(creator.id, userId, nowIso())
    .run();
  return { followers: await followersFor(db, creator.id) };
}

export async function unfollowCreator(db: D1Database, userId: string, rawHandle: string): Promise<{ followers: number }> {
  const creator = await db
    .prepare("SELECT id FROM creators WHERE handle=? AND status='active'")
    .bind(normaliseHandle(rawHandle))
    .first<{ id: string }>();
  if (!creator) throw new CreatorError(404, "not_found", "creator not found");
  await db.prepare("DELETE FROM creator_follows WHERE creator_id=? AND user_id=?").bind(creator.id, userId).run();
  return { followers: await followersFor(db, creator.id) };
}

export async function creatorDashboard(
  db: D1Database,
  userId: string,
): Promise<{
  creator: CreatorDto;
  links: CreatorLinkDto[];
  earnings: CreatorEarningDto[];
  totals: { pendingCents: number; confirmedCents: number; paidCents: number };
}> {
  const row = await requireCreator(db, userId);
  const earnings = await db
    .prepare(
      `SELECT e.id, e.creator_id, o.order_ref, e.basis_cents, e.rate_bp, e.amount_cents, e.status, e.created_at, e.confirmed_at, e.paid_at
       FROM earnings e JOIN orders o ON o.id=e.order_id WHERE e.creator_id=? ORDER BY e.created_at DESC LIMIT 100`,
    )
    .bind(row.id)
    .all<{
      id: string;
      creator_id: string;
      order_ref: string;
      basis_cents: number;
      rate_bp: number;
      amount_cents: number;
      status: EarningStatus;
      created_at: string;
      confirmed_at: string | null;
      paid_at: string | null;
    }>();
  const totals = { pendingCents: 0, confirmedCents: 0, paidCents: 0 };
  for (const earning of earnings.results) {
    if (earning.status === "pending") totals.pendingCents += earning.amount_cents;
    else if (earning.status === "confirmed") totals.confirmedCents += earning.amount_cents;
    else totals.paidCents += earning.amount_cents;
  }
  return {
    creator: await profile(db, row, userId),
    links: await linksFor(db, row.id),
    earnings: earnings.results.map(mapEarning),
    totals,
  };
}

export async function adminListCreators(db: D1Database): Promise<
  {
    id: string;
    handle: string;
    displayName: string;
    mode: CreatorMode;
    status: CreatorStatus;
    rateBp: number;
    followers: number;
    pendingCents: number;
    confirmedCents: number;
    paidCents: number;
    bankLast4?: string;
    bankVerified?: boolean;
    bankCoolingOffUntil?: string;
  }[]
> {
  const rows = await db
    .prepare(
      `SELECT c.*,
        (SELECT COUNT(*) FROM creator_follows f WHERE f.creator_id=c.id) AS followers,
        (SELECT COALESCE(SUM(amount_cents),0) FROM earnings e WHERE e.creator_id=c.id AND e.status='pending') AS pending_cents,
        (SELECT COALESCE(SUM(amount_cents),0) FROM earnings e WHERE e.creator_id=c.id AND e.status='confirmed') AS confirmed_cents,
        (SELECT COALESCE(SUM(amount_cents),0) FROM earnings e WHERE e.creator_id=c.id AND e.status='paid') AS paid_cents,
        (SELECT account_number_last4 FROM creator_payout_accounts a WHERE a.creator_id=c.id) AS bank_last4,
        (SELECT verified_at FROM creator_payout_accounts a WHERE a.creator_id=c.id) AS bank_verified_at,
        (SELECT cooling_off_until FROM creator_payout_accounts a WHERE a.creator_id=c.id) AS bank_cooling_off_until
       FROM creators c WHERE c.handle IS NOT NULL ORDER BY c.created_at DESC`,
    )
    .all<
      CreatorRow & {
        followers: number;
        pending_cents: number;
        confirmed_cents: number;
        paid_cents: number;
        bank_last4: string | null;
        bank_verified_at: string | null;
        bank_cooling_off_until: string | null;
      }
    >();
  return Promise.all(
    rows.results.map(async (row) => ({
      id: row.id,
      handle: row.handle ?? "",
      displayName: row.display_name ?? row.handle ?? "",
      mode: row.mode,
      status: row.status,
      rateBp: creatorRateBp(row.mode, await confirmedVolume(db, row.id)),
      followers: Number(row.followers),
      pendingCents: Number(row.pending_cents),
      confirmedCents: Number(row.confirmed_cents),
      paidCents: Number(row.paid_cents),
      ...(row.bank_last4 ? { bankLast4: row.bank_last4 } : {}),
      ...(row.bank_verified_at ? { bankVerified: true } : { bankVerified: false }),
      ...(row.bank_cooling_off_until ? { bankCoolingOffUntil: row.bank_cooling_off_until } : {}),
    })),
  );
}

export async function setCreatorStatus(
  db: D1Database,
  actorId: string | null,
  actorRole: string | null,
  id: string,
  status: "active" | "suspended",
): Promise<void> {
  const result = await db.prepare("UPDATE creators SET status=? WHERE id=?").bind(status, id).run();
  if (Number(result.meta.changes ?? 0) === 0) throw new CreatorError(404, "not_found", "creator not found");
  await audit(db, { actorId, actorRole, action: `creator.${status}`, entity: "creator", entityId: id, detail: { status } });
}

export async function confirmEarning(db: D1Database, actorId: string | null, actorRole: string | null, id: string): Promise<void> {
  const earning = await db.prepare("SELECT id, status FROM earnings WHERE id=?").bind(id).first<{ id: string; status: EarningStatus }>();
  if (!earning) throw new CreatorError(404, "not_found", "earning not found");
  if (earning.status !== "pending") throw new CreatorError(409, "conflict", `earning is ${earning.status}`);
  const at = nowIso();
  await db.prepare("UPDATE earnings SET status='confirmed', confirmed_at=? WHERE id=?").bind(at, id).run();
  await audit(db, { actorId, actorRole, action: "earning.confirmed", entity: "earning", entityId: id, detail: { at } });
}

/** Called when an order reaches delivered. One reward per order, and never for the creator's own purchase. */
export async function createEarningForDeliveredOrder(db: D1Database, orderId: string): Promise<string | null> {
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
  if (!order?.referrer_code) return null;
  const creator = await db
    .prepare(
      `SELECT c.id, c.user_id, c.mode FROM creator_links l JOIN creators c ON c.id=l.creator_id
       WHERE l.code=? AND c.status='active'`,
    )
    .bind(order.referrer_code)
    .first<{ id: string; user_id: string; mode: CreatorMode }>();
  if (!creator || creator.user_id === order.user_id) return null;
  const existing = await db.prepare("SELECT id FROM earnings WHERE order_id=?").bind(order.id).first<{ id: string }>();
  if (existing) return existing.id;
  const basis = Number(order.materials_cents) + Number(order.labour_cents);
  if (basis <= 0) return null;
  const rateBp = creatorRateBp(creator.mode, await confirmedVolume(db, creator.id));
  const amount = creatorCommissionCents(basis, rateBp);
  const id = newId("earn");
  try {
    await db
      .prepare(
        "INSERT INTO earnings (id, creator_id, order_id, basis_cents, rate_bp, amount_cents, status, created_at) VALUES (?,?,?,?,?,?,'pending',?)",
      )
      .bind(id, creator.id, order.id, basis, rateBp, amount, nowIso())
      .run();
  } catch {
    const raced = await db.prepare("SELECT id FROM earnings WHERE order_id=?").bind(order.id).first<{ id: string }>();
    return raced?.id ?? null;
  }
  await audit(db, {
    actorId: null,
    actorRole: "system",
    action: "earning.created",
    entity: "earning",
    entityId: id,
    detail: { orderRef: order.order_ref, basisCents: basis, rateBp, amountCents: amount },
  });
  return id;
}

export async function adminEarnings(db: D1Database, status: "pending" | "confirmed" | "paid" = "pending"): Promise<CreatorEarningDto[]> {
  const rows = await db
    .prepare(
      `SELECT e.id, e.creator_id, o.order_ref, e.basis_cents, e.rate_bp, e.amount_cents, e.status, e.created_at, e.confirmed_at, e.paid_at
       FROM earnings e JOIN orders o ON o.id=e.order_id WHERE e.status=? ORDER BY e.created_at ASC LIMIT 100`,
    )
    .bind(status)
    .all<{
      id: string;
      creator_id: string;
      order_ref: string;
      basis_cents: number;
      rate_bp: number;
      amount_cents: number;
      status: EarningStatus;
      created_at: string;
      confirmed_at: string | null;
      paid_at: string | null;
    }>();
  return rows.results.map(mapEarning);
}
