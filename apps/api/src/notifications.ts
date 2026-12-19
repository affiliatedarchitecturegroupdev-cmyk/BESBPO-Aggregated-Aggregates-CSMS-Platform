import type { EmailLocale } from "@csms/shared/emails";
import { type NotificationDto, type NotificationKind, renderWhatsAppBody, type WhatsAppTemplate } from "@csms/shared/notifications";
import { newId, nowIso } from "./db.ts";
import type { Env } from "./env.ts";

interface NotificationRow {
  id: string;
  user_id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  href: string | null;
  read_at: string | null;
  created_at: string;
}

const toDto = (row: NotificationRow): NotificationDto => ({
  id: row.id,
  kind: row.kind,
  title: row.title,
  body: row.body,
  href: row.href,
  readAt: row.read_at,
  createdAt: row.created_at,
});

export async function notify(
  env: Env,
  input: { userId: string; kind: NotificationKind; title: string; body: string; href?: string },
): Promise<NotificationDto> {
  const row: NotificationRow = {
    id: newId("ntf"),
    user_id: input.userId,
    kind: input.kind,
    title: input.title,
    body: input.body,
    href: input.href ?? null,
    read_at: null,
    created_at: nowIso(),
  };
  await env.DB.prepare("INSERT INTO notifications (id, user_id, kind, title, body, href, created_at) VALUES (?,?,?,?,?,?,?)")
    .bind(row.id, row.user_id, row.kind, row.title, row.body, row.href, row.created_at)
    .run();
  return toDto(row);
}

export async function listNotifications(env: Env, userId: string, limit = 50): Promise<NotificationDto[]> {
  const rows = await env.DB.prepare("SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT ?")
    .bind(userId, Math.min(Math.max(limit, 1), 100))
    .all<NotificationRow>();
  return rows.results.map(toDto);
}

export async function unreadNotificationCount(env: Env, userId: string): Promise<number> {
  const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM notifications WHERE user_id=? AND read_at IS NULL")
    .bind(userId)
    .first<{ n: number }>();
  return Number(row?.n ?? 0);
}

export async function markNotificationRead(env: Env, userId: string, id: string): Promise<boolean> {
  const result = await env.DB.prepare("UPDATE notifications SET read_at=COALESCE(read_at,?) WHERE id=? AND user_id=?")
    .bind(nowIso(), id, userId)
    .run();
  return Number(result.meta.changes ?? 0) > 0;
}

export async function markAllNotificationsRead(env: Env, userId: string): Promise<number> {
  const result = await env.DB.prepare("UPDATE notifications SET read_at=? WHERE user_id=? AND read_at IS NULL")
    .bind(nowIso(), userId)
    .run();
  return Number(result.meta.changes ?? 0);
}

export interface WhatsAppRow {
  id: string;
  to_mobile: string;
  template: WhatsAppTemplate;
  locale: EmailLocale;
  payload_json: string;
  status: "queued" | "sent" | "logged" | "blocked" | "failed";
  provider_id: string | null;
  error: string | null;
  attempts: number;
  created_at: string;
  sent_at: string | null;
}

export async function queueWhatsApp(
  env: Env,
  input: { to: string; template: WhatsAppTemplate; locale: EmailLocale; parameters: string[] },
): Promise<WhatsAppRow> {
  const body = renderWhatsAppBody(input.template, input.locale, input.parameters);
  const row: WhatsAppRow = {
    id: newId("wa"),
    to_mobile: input.to.replace(/[^\d+]/g, ""),
    template: input.template,
    locale: input.locale,
    payload_json: JSON.stringify({ language: input.locale, parameters: input.parameters, body }),
    status: "queued",
    provider_id: null,
    error: null,
    attempts: 0,
    created_at: nowIso(),
    sent_at: null,
  };
  await env.DB.prepare(
    "INSERT INTO whatsapp_outbox (id, to_mobile, template, locale, payload_json, status, attempts, created_at) VALUES (?,?,?,?,?,'queued',0,?)",
  )
    .bind(row.id, row.to_mobile, row.template, row.locale, row.payload_json, row.created_at)
    .run();
  return sendWhatsApp(env, row);
}

async function sendWhatsApp(env: Env, row: WhatsAppRow): Promise<WhatsAppRow> {
  if (!env.WHATSAPP_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID) {
    await env.DB.prepare("UPDATE whatsapp_outbox SET status='logged', attempts=attempts+1, sent_at=? WHERE id=?")
      .bind(nowIso(), row.id)
      .run();
    return { ...row, status: "logged", attempts: 1, sent_at: nowIso() };
  }
  if (env.WHATSAPP_TEMPLATES_APPROVED !== "true") {
    const error = "Meta template approval pending";
    await env.DB.prepare("UPDATE whatsapp_outbox SET status='blocked', attempts=attempts+1, error=? WHERE id=?").bind(error, row.id).run();
    return { ...row, status: "blocked", attempts: 1, error };
  }
  const payload = JSON.parse(row.payload_json) as { language: string; parameters: string[] };
  try {
    const response = await fetch(`https://graph.facebook.com/v21.0/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: "POST",
      headers: { authorization: `Bearer ${env.WHATSAPP_TOKEN}`, "content-type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: row.to_mobile,
        type: "template",
        template: {
          name: row.template,
          language: { code: payload.language },
          components: [
            {
              type: "body",
              parameters: payload.parameters.map((text) => ({ type: "text", text })),
            },
          ],
        },
      }),
    });
    if (!response.ok) throw new Error(`meta ${response.status}: ${(await response.text()).slice(0, 300)}`);
    const body = (await response.json()) as { messages?: { id?: string }[] };
    const at = nowIso();
    await env.DB.prepare("UPDATE whatsapp_outbox SET status='sent', attempts=attempts+1, provider_id=?, sent_at=? WHERE id=?")
      .bind(body.messages?.[0]?.id ?? null, at, row.id)
      .run();
    return { ...row, status: "sent", attempts: 1, provider_id: body.messages?.[0]?.id ?? null, sent_at: at };
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 300) : "send failed";
    await env.DB.prepare("UPDATE whatsapp_outbox SET status='failed', attempts=attempts+1, error=? WHERE id=?").bind(message, row.id).run();
    return { ...row, status: "failed", attempts: 1, error: message };
  }
}

export async function listWhatsAppOutbox(env: Env, limit = 50): Promise<WhatsAppRow[]> {
  const rows = await env.DB.prepare("SELECT * FROM whatsapp_outbox ORDER BY created_at DESC LIMIT ?")
    .bind(Math.min(Math.max(limit, 1), 200))
    .all<WhatsAppRow>();
  return rows.results;
}
