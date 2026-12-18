import { canTransition, type LoanState } from "@csms/lender-port";
import { audit, newId, nowIso } from "../db.ts";
import type { Env } from "../env.ts";
import { makeLender } from "../lender.ts";

/**
 * Hourly reconciliation (decision D17): polling with backoff, never trusting a webhook alone.
 * Bounded to 50 loans per run so one slow lender cannot stall the cron.
 */
export async function runReconciliation(env: Env): Promise<{ checked: number; moved: number; failed: number }> {
  const lender = makeLender(env);
  const rows = await env.DB.prepare(
    `SELECT id, order_id, lender_ref, state FROM loans
     WHERE lender_ref IS NOT NULL AND state NOT IN ('declined','abandoned','failed','closed')
       AND (next_poll_at IS NULL OR next_poll_at <= ?) ORDER BY updated_at LIMIT 50`,
  )
    .bind(nowIso())
    .all<{ id: string; order_id: string; lender_ref: string; state: LoanState }>();

  let moved = 0;
  let failed = 0;
  for (const loan of rows.results) {
    try {
      const { state } = await lender.getLoanStatus({
        orderRef: loan.order_id,
        idempotencyKey: `${loan.order_id}:status`,
        lenderRef: loan.lender_ref,
      });
      if (state !== loan.state && canTransition(loan.state, state)) {
        await env.DB.prepare("UPDATE loans SET state=?, updated_at=?, last_polled_at=?, next_poll_at=? WHERE id=?")
          .bind(state, nowIso(), nowIso(), nowIso(), loan.id)
          .run();
        await audit(env.DB, {
          actorId: null,
          actorRole: "system",
          action: "loan.reconciled",
          entity: "loan",
          entityId: loan.id,
          detail: { from: loan.state, to: state },
        });
        moved++;
      } else {
        await env.DB.prepare("UPDATE loans SET last_polled_at=?, next_poll_at=? WHERE id=?").bind(nowIso(), nowIso(), loan.id).run();
      }
    } catch {
      failed++;
      await env.DB.prepare("UPDATE loans SET last_polled_at=?, next_poll_at=? WHERE id=?").bind(nowIso(), nowIso(), loan.id).run();
      await audit(env.DB, {
        actorId: null,
        actorRole: "system",
        action: "loan.reconcile_failed",
        entity: "loan",
        entityId: loan.id,
        detail: { reference: newId("rec") },
      });
    }
  }
  return { checked: rows.results.length, moved, failed };
}
