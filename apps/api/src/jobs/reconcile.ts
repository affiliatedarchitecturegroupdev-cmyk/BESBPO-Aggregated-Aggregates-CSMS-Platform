import { canMoveOrder, type OrderState } from "@csms/domain";
import { canTransition, type LoanState, pollingDelaysMs, TERMINAL_STATES } from "@csms/lender-port";
import { audit, newId } from "../db.ts";
import type { Env } from "../env.ts";
import { makeLender } from "../lender.ts";

interface LoanRow {
  id: string;
  order_id: string;
  lender_ref: string;
  state: LoanState;
  poll_attempts: number;
  order_state: OrderState;
}

export interface ReconcileResult {
  checked: number;
  moved: number;
  ordersMoved: number;
  failed: number;
}

const delayForAttempt = (attempt: number): number => {
  const delays = pollingDelaysMs();
  return delays[Math.min(Math.max(attempt - 1, 0), delays.length - 1)] ?? 30 * 60_000;
};

const nextPollAt = (fromMs: number, attempt: number, terminal: boolean): string | null =>
  terminal ? null : new Date(fromMs + delayForAttempt(attempt)).toISOString();

/**
 * Keeps the order in step with a lender-confirmed loan. This is what rescues an order when the
 * accept response was lost after the lender had already created the loan.
 */
async function syncOrder(env: Env, loan: LoanRow, status: LoanState, at: string): Promise<boolean> {
  const target: OrderState | null = status === "loan_created" ? "credit_approved" : status === "declined" ? "credit_declined" : null;
  if (!target || loan.order_state === target || !canMoveOrder(loan.order_state, target)) return false;

  const result = await env.DB.prepare("UPDATE orders SET state=?, updated_at=? WHERE id=? AND state=?")
    .bind(target, at, loan.order_id, loan.order_state)
    .run();
  if (!result.meta.changes) return false;

  await audit(env.DB, {
    actorId: null,
    actorRole: "system",
    action: "order.transition",
    entity: "order",
    entityId: loan.order_id,
    detail: { from: loan.order_state, to: target, reason: "lender_reconciliation" },
  });
  return true;
}

async function pollLoan(env: Env, loan: LoanRow, lender: ReturnType<typeof makeLender>, nowMs: number) {
  const at = new Date(nowMs).toISOString();
  try {
    const { state } = await lender.getLoanStatus({
      orderRef: loan.order_id,
      idempotencyKey: `${loan.order_id}:status`,
      lenderRef: loan.lender_ref,
    });
    const loanMoved = state !== loan.state && canTransition(loan.state, state);
    const orderMoved = await syncOrder(env, loan, loanMoved ? state : loan.state, at);

    if (loanMoved) {
      const terminal = TERMINAL_STATES.includes(state);
      await env.DB.prepare("UPDATE loans SET state=?, updated_at=?, last_polled_at=?, next_poll_at=?, poll_attempts=0 WHERE id=?")
        .bind(state, at, at, nextPollAt(nowMs, 1, terminal), loan.id)
        .run();
      await audit(env.DB, {
        actorId: null,
        actorRole: "system",
        action: "loan.reconciled",
        entity: "loan",
        entityId: loan.id,
        detail: { from: loan.state, to: state },
      });
    } else {
      const attempt = (loan.poll_attempts ?? 0) + 1;
      await env.DB.prepare("UPDATE loans SET last_polled_at=?, next_poll_at=?, poll_attempts=? WHERE id=?")
        .bind(at, nextPollAt(nowMs, attempt, TERMINAL_STATES.includes(loan.state)), attempt, loan.id)
        .run();
    }
    return { loanMoved, orderMoved, failed: false };
  } catch {
    const attempt = (loan.poll_attempts ?? 0) + 1;
    await env.DB.prepare("UPDATE loans SET last_polled_at=?, next_poll_at=?, poll_attempts=? WHERE id=?")
      .bind(at, nextPollAt(nowMs, attempt, false), attempt, loan.id)
      .run();
    await audit(env.DB, {
      actorId: null,
      actorRole: "system",
      action: "loan.reconcile_failed",
      entity: "loan",
      entityId: loan.id,
      detail: { reference: newId("rec"), attempt },
    });
    return { loanMoved: false, orderMoved: false, failed: true };
  }
}

async function pollLoans(env: Env, force: boolean, nowMs: number): Promise<ReconcileResult> {
  const lender = makeLender(env);
  const rows = await env.DB.prepare(
    `SELECT l.id, l.order_id, l.lender_ref, l.state, l.poll_attempts, o.state AS order_state
     FROM loans l JOIN orders o ON o.id=l.order_id
     WHERE l.lender_ref IS NOT NULL AND l.state NOT IN ('declined','abandoned','failed','closed')
       AND (? = 1 OR l.next_poll_at IS NULL OR l.next_poll_at <= ?)
     ORDER BY l.updated_at LIMIT ?`,
  )
    .bind(force ? 1 : 0, new Date(nowMs).toISOString(), force ? 250 : 100)
    .all<LoanRow>();

  let moved = 0;
  let ordersMoved = 0;
  let failed = 0;
  for (const loan of rows.results) {
    const result = await pollLoan(env, loan, lender, nowMs);
    if (result.loanMoved) moved++;
    if (result.orderMoved) ordersMoved++;
    if (result.failed) failed++;
  }
  return { checked: rows.results.length, moved, ordersMoved, failed };
}

/** Every-minute pass for loans whose backoff window has elapsed. */
export const runPolling = (env: Env, now = new Date()): Promise<ReconcileResult> => pollLoans(env, false, now.getTime());

/** Hourly full reconciliation (decision D17): ignore backoff and compare every non-terminal loan. */
export const runReconciliation = (env: Env, now = new Date()): Promise<ReconcileResult> => pollLoans(env, true, now.getTime());
