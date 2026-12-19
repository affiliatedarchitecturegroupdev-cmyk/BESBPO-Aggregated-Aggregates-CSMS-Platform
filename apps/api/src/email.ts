import { type EmailLocale, type EmailTemplateKey, renderEmail } from "@csms/shared/emails";
import { newId, nowIso } from "./db.ts";
import type { Env } from "./env.ts";

export interface EmailInput {
  to: string;
  template: EmailTemplateKey;
  locale?: EmailLocale;
  data?: Record<string, string | number | undefined>;
}

export interface EmailRow {
  id: string;
  to_email: string;
  template: EmailTemplateKey;
  locale: EmailLocale;
  subject: string;
  html: string;
  text: string;
  status: "queued" | "sent" | "logged" | "failed";
  provider_id: string | null;
  error: string | null;
  attempts: number;
  created_at: string;
  sent_at: string | null;
}

const from = (env: Env): string => env.EMAIL_FROM ?? "Aggregated Aggregates <no-reply@credit.aggregated.besbpo.co.za>";

export async function queueEmail(env: Env, input: EmailInput): Promise<EmailRow> {
  const locale = input.locale ?? "en";
  const rendered = renderEmail(input.template, locale, input.data ?? {});
  const row: EmailRow = {
    id: newId("em"),
    to_email: input.to,
    template: input.template,
    locale,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    status: "queued",
    provider_id: null,
    error: null,
    attempts: 0,
    created_at: nowIso(),
    sent_at: null,
  };
  await env.DB.prepare(
    "INSERT INTO email_outbox (id, to_email, template, locale, subject, html, text, status, attempts, created_at) VALUES (?,?,?,?,?,?,?,'queued',0,?)",
  )
    .bind(row.id, row.to_email, row.template, row.locale, row.subject, row.html, row.text, row.created_at)
    .run();
  return sendEmail(env, row);
}

export async function sendEmail(env: Env, row: EmailRow): Promise<EmailRow> {
  if (!env.RESEND_API_KEY) {
    await env.DB.prepare("UPDATE email_outbox SET status='logged', attempts=attempts+1, sent_at=? WHERE id=?").bind(nowIso(), row.id).run();
    return { ...row, status: "logged", attempts: row.attempts + 1, sent_at: nowIso() };
  }
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: from(env), to: [row.to_email], subject: row.subject, html: row.html, text: row.text }),
    });
    if (!response.ok) throw new Error(`resend ${response.status}: ${(await response.text()).slice(0, 300)}`);
    const body = (await response.json()) as { id?: string };
    const at = nowIso();
    await env.DB.prepare("UPDATE email_outbox SET status='sent', attempts=attempts+1, provider_id=?, sent_at=? WHERE id=?")
      .bind(body.id ?? null, at, row.id)
      .run();
    return { ...row, status: "sent", attempts: row.attempts + 1, provider_id: body.id ?? null, sent_at: at };
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 300) : "send failed";
    await env.DB.prepare("UPDATE email_outbox SET status='failed', attempts=attempts+1, error=? WHERE id=?").bind(message, row.id).run();
    return { ...row, status: "failed", attempts: row.attempts + 1, error: message };
  }
}

export async function listEmailOutbox(env: Env, limit = 50): Promise<EmailRow[]> {
  const rows = await env.DB.prepare("SELECT * FROM email_outbox ORDER BY created_at DESC LIMIT ?")
    .bind(Math.min(Math.max(limit, 1), 200))
    .all<EmailRow>();
  return rows.results;
}
