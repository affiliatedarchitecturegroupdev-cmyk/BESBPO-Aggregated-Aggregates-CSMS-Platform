import { nowIso } from "../db.ts";
import { queueEmail } from "../email.ts";
import type { Env } from "../env.ts";

export interface CartReminderResult {
  sent: number;
  failed: number;
  skipped: number;
}

interface ReminderRow {
  id: string;
  email: string;
  cart_json: string;
  locale: "en" | "zu" | "af";
  unsubscribe_token: string;
  attempts: number;
}

const itemCount = (json: string): number => {
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) return 0;
    return parsed.reduce((total, line) => {
      if (!line || typeof line !== "object") return total;
      const quantity = Number((line as { quantity?: unknown }).quantity);
      return total + (Number.isInteger(quantity) && quantity > 0 ? quantity : 0);
    }, 0);
  } catch {
    return 0;
  }
};

/** One consented reminder per basket. The row is claimed before sending so two cron runs cannot double-send. */
export async function runCartReminders(env: Env, now = nowIso(), prune = false): Promise<CartReminderResult> {
  if (prune) {
    const cutoff = new Date(Date.now() - 30 * 86_400_000).toISOString();
    await env.DB.prepare("DELETE FROM cart_reminders WHERE created_at<? AND status IN ('sent','cancelled','unsubscribed','failed')")
      .bind(cutoff)
      .run();
  }
  const rows = await env.DB.prepare(
    "SELECT id, email, cart_json, locale, unsubscribe_token, attempts FROM cart_reminders WHERE status='queued' AND remind_at<=? ORDER BY remind_at ASC LIMIT 50",
  )
    .bind(now)
    .all<ReminderRow>();
  const result: CartReminderResult = { sent: 0, failed: 0, skipped: 0 };
  const base = env.PUBLIC_WEB_URL ?? "https://credit.aggregated.besbpo.co.za";

  for (const row of rows.results) {
    const claimed = await env.DB.prepare("UPDATE cart_reminders SET status='sending', attempts=attempts+1 WHERE id=? AND status='queued'")
      .bind(row.id)
      .run();
    if (Number(claimed.meta.changes ?? 0) === 0) {
      result.skipped += 1;
      continue;
    }
    try {
      const email = await queueEmail(env, {
        to: row.email,
        template: "cart_reminder",
        locale: row.locale,
        data: {
          itemCount: itemCount(row.cart_json),
          url: `${base}/cart`,
          unsubscribeUrl: `${base}/api/cart/reminder/unsubscribe?token=${encodeURIComponent(row.unsubscribe_token)}`,
        },
      });
      const status = email.status === "failed" ? "failed" : "sent";
      await env.DB.prepare("UPDATE cart_reminders SET status=?, sent_at=? WHERE id=?").bind(status, nowIso(), row.id).run();
      if (status === "sent") result.sent += 1;
      else result.failed += 1;
    } catch {
      await env.DB.prepare("UPDATE cart_reminders SET status='failed' WHERE id=?").bind(row.id).run();
      result.failed += 1;
    }
  }
  return result;
}
