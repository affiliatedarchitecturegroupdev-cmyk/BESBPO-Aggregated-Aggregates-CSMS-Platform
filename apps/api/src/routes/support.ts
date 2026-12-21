import {
  errorEnvelope,
  parse,
  supportTicketAssignSchema,
  supportTicketLookupSchema,
  supportTicketMessageWriteSchema,
  supportTicketReplySchema,
  supportTicketStateSchema,
  supportTicketWriteSchema,
} from "@csms/shared";
import { Hono } from "hono";
import { audit, newId, nowIso } from "../db.ts";
import type { AppBindings } from "../env.ts";
import { actor, requireAction, requireCustomer, requireStaff } from "../middleware/auth.ts";

interface TicketRow {
  id: string;
  reference: string;
  user_id: string | null;
  subject: string | null;
  state: string;
  category: string;
  priority: string;
  complaint: number;
  full_name: string | null;
  email: string | null;
  order_reference: string | null;
  assigned_to: string | null;
  created_at: string;
  updated_at: string | null;
  closed_at: string | null;
}

interface MessageRow {
  id: string;
  author_kind: string;
  author_name: string | null;
  body: string;
  created_at: string;
}

const STATES = ["open", "in_progress", "waiting_customer", "resolved", "closed"] as const;

const toMessage = (row: MessageRow) => ({
  id: row.id,
  authorKind: row.author_kind,
  authorName: row.author_name,
  body: row.body,
  createdAt: row.created_at,
});

const toSummary = (row: TicketRow) => ({
  reference: row.reference,
  subject: row.subject ?? "",
  state: row.state,
  category: row.category,
  priority: row.priority,
  complaint: row.complaint === 1,
  fullName: row.full_name,
  email: row.email,
  assignedTo: row.assigned_to,
  createdAt: row.created_at,
  updatedAt: row.updated_at ?? row.created_at,
});

const toDto = (row: TicketRow, messages: MessageRow[]) => ({
  ...toSummary(row),
  orderReference: row.order_reference,
  closedAt: row.closed_at,
  messages: messages.map(toMessage),
});

const columns =
  "id, reference, user_id, subject, state, category, priority, complaint, full_name, email, order_reference, assigned_to, created_at, updated_at, closed_at";

async function findTicket(db: D1Database, reference: string): Promise<TicketRow | null> {
  return await db.prepare(`SELECT ${columns} FROM support_tickets WHERE reference=?`).bind(reference).first<TicketRow>();
}

async function messages(db: D1Database, ticketId: string): Promise<MessageRow[]> {
  const rows = await db
    .prepare("SELECT id, author_kind, author_name, body, created_at FROM support_ticket_messages WHERE ticket_id=? ORDER BY created_at, id")
    .bind(ticketId)
    .all<MessageRow>();
  return rows.results;
}

async function addMessage(
  db: D1Database,
  ticketId: string,
  kind: "customer" | "staff" | "system",
  name: string | null,
  body: string,
): Promise<void> {
  await db
    .prepare("INSERT INTO support_ticket_messages (id, ticket_id, author_kind, author_name, body, created_at) VALUES (?,?,?,?,?,?)")
    .bind(newId("msg"), ticketId, kind, name, body, nowIso())
    .run();
}

const referenceFor = (): string => {
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  return `SUP-${day}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
};

const priorityFor = (category: string, complaint: boolean): string => {
  if (complaint || category === "complaint") return "high";
  if (category === "payment") return "high";
  if (category === "product") return "low";
  return "normal";
};

export const support = new Hono<AppBindings>()
  .post("/support/tickets", async (c) => {
    const parsed = parse(supportTicketWriteSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const input = parsed.value;
    const now = nowIso();
    const reference = referenceFor();
    const id = newId("tkt");
    const claims = c.get("claims");
    const userId = claims?.role === "customer" ? claims.sub : null;
    const email = input.email.trim().toLowerCase();
    await c.env.DB.prepare(
      "INSERT INTO support_tickets (id, user_id, channel, state, subject, created_at, reference, category, priority, full_name, email, message, order_reference, complaint, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    )
      .bind(
        id,
        userId,
        "web",
        "open",
        input.subject.trim(),
        now,
        reference,
        input.category,
        priorityFor(input.category, input.complaint ?? false),
        input.fullName.trim(),
        email,
        input.message.trim(),
        input.orderReference?.trim() || null,
        input.complaint ? 1 : 0,
        now,
      )
      .run();
    await addMessage(c.env.DB, id, "customer", input.fullName.trim(), input.message.trim());
    return c.json({ reference, state: "open", createdAt: now }, 201);
  })
  .post("/support/tickets/lookup", async (c) => {
    const parsed = parse(supportTicketLookupSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const row = await findTicket(c.env.DB, parsed.value.reference.trim().toUpperCase());
    if (!row || (row.email ?? "").toLowerCase() !== parsed.value.email.trim().toLowerCase()) {
      return c.json(errorEnvelope("not_found", "ticket not found", c.get("requestId")), 404);
    }
    return c.json(toDto(row, await messages(c.env.DB, row.id)));
  })
  .get("/support/tickets/:reference", requireCustomer, async (c) => {
    const claims = c.get("claims");
    const row = await findTicket(c.env.DB, c.req.param("reference").toUpperCase());
    if (!row || row.user_id !== claims?.sub) return c.json(errorEnvelope("not_found", "ticket not found", c.get("requestId")), 404);
    return c.json(toDto(row, await messages(c.env.DB, row.id)));
  })
  .post("/support/tickets/:reference/reply", async (c) => {
    const body = await c.req.json().catch(() => null);
    const lookup = parse(supportTicketLookupSchema, body);
    const message = parse(supportTicketMessageWriteSchema, body);
    if (!lookup.ok) return c.json(errorEnvelope("invalid_request", lookup.message, c.get("requestId")), 400);
    if (!message.ok) return c.json(errorEnvelope("invalid_request", message.message, c.get("requestId")), 400);
    const row = await findTicket(c.env.DB, c.req.param("reference").toUpperCase());
    if (!row || (row.email ?? "").toLowerCase() !== lookup.value.email.trim().toLowerCase()) {
      return c.json(errorEnvelope("not_found", "ticket not found", c.get("requestId")), 404);
    }
    if (row.state === "closed") return c.json(errorEnvelope("conflict", "this ticket is closed", c.get("requestId")), 409);
    await addMessage(c.env.DB, row.id, "customer", row.full_name, message.value.body.trim());
    await c.env.DB.prepare("UPDATE support_tickets SET state='open', updated_at=? WHERE id=?").bind(nowIso(), row.id).run();
    return c.json({ ok: true }, 201);
  })
  .get("/admin/support", requireStaff, async (c) => {
    const state = c.req.query("state");
    const where = state && STATES.includes(state as (typeof STATES)[number]) ? "WHERE state=?" : "";
    const rows = await c.env.DB.prepare(`SELECT ${columns} FROM support_tickets ${where} ORDER BY created_at DESC LIMIT 200`)
      .bind(...(where ? [state] : []))
      .all<TicketRow>();
    return c.json({ items: rows.results.map(toSummary) });
  })
  .get("/admin/support/:reference", requireStaff, async (c) => {
    const row = await findTicket(c.env.DB, c.req.param("reference").toUpperCase());
    if (!row) return c.json(errorEnvelope("not_found", "ticket not found", c.get("requestId")), 404);
    return c.json(toDto(row, await messages(c.env.DB, row.id)));
  })
  .post("/admin/support/:reference/reply", requireStaff, async (c) => {
    const parsed = parse(supportTicketReplySchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const row = await findTicket(c.env.DB, c.req.param("reference").toUpperCase());
    if (!row) return c.json(errorEnvelope("not_found", "ticket not found", c.get("requestId")), 404);
    const claims = c.get("claims");
    const state = parsed.value.state ?? "waiting_customer";
    await addMessage(c.env.DB, row.id, "staff", claims?.name ?? claims?.email ?? claims?.sub ?? "Staff", parsed.value.body.trim());
    await c.env.DB.prepare("UPDATE support_tickets SET state=?, updated_at=?, closed_at=? WHERE id=?")
      .bind(state, nowIso(), state === "closed" ? nowIso() : null, row.id)
      .run();
    await audit(c.env.DB, {
      actorId: actor(c).id,
      actorRole: actor(c).role,
      action: "support.replied",
      entity: "support_ticket",
      entityId: row.reference,
      detail: { state },
    });
    return c.json({ ok: true }, 201);
  })
  .post("/admin/support/:reference/state", requireAction("status"), async (c) => {
    const parsed = parse(supportTicketStateSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const row = await findTicket(c.env.DB, c.req.param("reference").toUpperCase());
    if (!row) return c.json(errorEnvelope("not_found", "ticket not found", c.get("requestId")), 404);
    const now = nowIso();
    await c.env.DB.prepare("UPDATE support_tickets SET state=?, updated_at=?, closed_at=? WHERE id=?")
      .bind(parsed.value.state, now, parsed.value.state === "closed" ? now : null, row.id)
      .run();
    await addMessage(c.env.DB, row.id, "system", null, `State changed to ${parsed.value.state}.`);
    await audit(c.env.DB, {
      actorId: actor(c).id,
      actorRole: actor(c).role,
      action: "support.state_changed",
      entity: "support_ticket",
      entityId: row.reference,
      detail: { from: row.state, to: parsed.value.state },
    });
    return c.json({ ok: true });
  })
  .post("/admin/support/:reference/assign", requireAction("assign"), async (c) => {
    const parsed = parse(supportTicketAssignSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const row = await findTicket(c.env.DB, c.req.param("reference").toUpperCase());
    if (!row) return c.json(errorEnvelope("not_found", "ticket not found", c.get("requestId")), 404);
    await c.env.DB.prepare("UPDATE support_tickets SET assigned_to=?, updated_at=? WHERE id=?")
      .bind(parsed.value.assignee.trim(), nowIso(), row.id)
      .run();
    await addMessage(c.env.DB, row.id, "system", null, `Assigned to ${parsed.value.assignee.trim()}.`);
    await audit(c.env.DB, {
      actorId: actor(c).id,
      actorRole: actor(c).role,
      action: "support.assigned",
      entity: "support_ticket",
      entityId: row.reference,
    });
    return c.json({ ok: true });
  });
