import { audit, nowIso } from "../db.ts";
import type { Env } from "../env.ts";

/**
 * Expires open price locks once the 30-day window closes. Runs from the scheduled worker so a
 * quote cannot stay orderable after its locked price is stale.
 */
export async function runPriceLockExpiry(env: Env, now = new Date()): Promise<{ checked: number; expired: number }> {
  const at = now.toISOString();
  const rows = await env.DB.prepare(
    `SELECT id, expires_at FROM quotes
     WHERE status IN ('open','locked') AND expires_at IS NOT NULL AND expires_at <= ?
     ORDER BY expires_at LIMIT 200`,
  )
    .bind(at)
    .all<{ id: string; expires_at: string }>();

  let expired = 0;
  for (const quote of rows.results) {
    const result = await env.DB.prepare("UPDATE quotes SET status='expired' WHERE id=? AND status IN ('open','locked')")
      .bind(quote.id)
      .run();
    if (!result.meta.changes) continue;
    expired++;
    await audit(env.DB, {
      actorId: null,
      actorRole: "system",
      action: "quote.expired",
      entity: "quote",
      entityId: quote.id,
      detail: { expiresAt: quote.expires_at, expiredAt: nowIso() },
    });
  }
  return { checked: rows.results.length, expired };
}
