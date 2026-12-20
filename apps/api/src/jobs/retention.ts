import { newId, nowIso } from "../db.ts";
import type { Env } from "../env.ts";

export interface RetentionResult {
  ranAt: string;
  dryRun: boolean;
  supportTickets: number;
  auditRows: number;
  consentRows: number;
}

const monthsAgo = (now: Date, months: number): string => {
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - months);
  return cutoff.toISOString();
};

const countOrDelete = async (env: Env, table: string, where: string, cutoff: string, dryRun: boolean): Promise<number> => {
  if (dryRun) {
    const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where} < ?`).bind(cutoff).first<{ n: number }>();
    return Number(row?.n ?? 0);
  }
  const result = await env.DB.prepare(`DELETE FROM ${table} WHERE ${where} < ?`).bind(cutoff).run();
  return Number(result.meta.changes ?? 0);
};

/**
 * POPIA retention proposal from docs/quality/popia-data-map.md.
 * Tickets 24 months; audit log 5 years; consents 3 years after account deletion.
 */
export async function runRetention(
  env: Env,
  input: { now?: Date; dryRun?: boolean; actorId?: string; notes?: string } = {},
): Promise<RetentionResult> {
  const now = input.now ?? new Date();
  const dryRun = input.dryRun ?? false;
  const supportTickets = await countOrDelete(env, "support_tickets", "created_at", monthsAgo(now, 24), dryRun);
  const auditRows = await countOrDelete(env, "audit_log", "at", monthsAgo(now, 60), dryRun);
  const consentCutoff = monthsAgo(now, 36);
  const consentRows = dryRun
    ? Number(
        (
          await env.DB.prepare(
            `SELECT (SELECT COUNT(*) FROM consents WHERE user_id IN (SELECT id FROM users WHERE deleted_at IS NOT NULL AND deleted_at < ?))
                  + (SELECT COUNT(*) FROM consent_events WHERE user_id IN (SELECT id FROM users WHERE deleted_at IS NOT NULL AND deleted_at < ?)) AS n`,
          )
            .bind(consentCutoff, consentCutoff)
            .first<{ n: number }>()
        )?.n ?? 0,
      )
    : (
        await env.DB.batch([
          env.DB.prepare(
            "DELETE FROM consents WHERE user_id IN (SELECT id FROM users WHERE deleted_at IS NOT NULL AND deleted_at < ?)",
          ).bind(consentCutoff),
          env.DB.prepare(
            "DELETE FROM consent_events WHERE user_id IN (SELECT id FROM users WHERE deleted_at IS NOT NULL AND deleted_at < ?)",
          ).bind(consentCutoff),
        ])
      ).reduce((total, result) => total + Number(result.meta.changes ?? 0), 0);
  const ranAt = nowIso();
  if (!dryRun) {
    await env.DB.prepare(
      "INSERT INTO retention_runs (id, ran_at, dry_run, support_tickets_deleted, audit_rows_deleted, consent_rows_deleted, actor_id, notes) VALUES (?,?,0,?,?,?,?,?)",
    )
      .bind(newId("ret"), ranAt, supportTickets, auditRows, consentRows, input.actorId ?? null, input.notes ?? null)
      .run();
  }
  return { ranAt, dryRun, supportTickets, auditRows, consentRows };
}
