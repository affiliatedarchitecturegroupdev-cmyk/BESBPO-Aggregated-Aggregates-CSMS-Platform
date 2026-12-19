import { errorEnvelope } from "@csms/shared";
import { Hono } from "hono";
import { newId, nowIso } from "../db.ts";
import type { AppBindings } from "../env.ts";

const clampInt = (value: unknown, min: number, max: number, fallback = 0): number => {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(Math.round(n), min), max);
};
const pct = (base: number, low: number, high: number): [number, number] => [
  Math.round((base * low) / 100),
  Math.round((base * high) / 100),
];

export const services = new Hono<AppBindings>()
  .post("/quotes", async (c) => {
    const body = (await c.req.json().catch(() => null)) as {
      materialsCents?: unknown;
      design?: unknown;
      approvals?: unknown;
      contingency?: unknown;
      labour?: unknown;
    } | null;
    const materialsCents = clampInt(body?.materialsCents, 0, 100_000_000, 0);
    if (materialsCents <= 0) return c.json(errorEnvelope("invalid_request", "materialsCents is required", c.get("requestId")), 400);
    const design = body?.design !== false;
    const approvals = body?.approvals !== false;
    const contingency = body?.contingency !== false;
    const labour = body?.labour !== false;
    const [designLow, designHigh] = design ? pct(materialsCents, 5, 22) : [0, 0];
    const [approvalsLow, approvalsHigh] = approvals ? pct(materialsCents, 1, 5) : [0, 0];
    const [contingencyLow, contingencyHigh] = contingency ? pct(materialsCents, 5, 15) : [0, 0];
    const [labourLow, labourHigh] = labour ? pct(materialsCents, 35, 35) : [0, 0];
    const lowCents = materialsCents + designLow + approvalsLow + contingencyLow + labourLow;
    const highCents = materialsCents + designHigh + approvalsHigh + contingencyHigh + labourHigh;
    const claims = c.get("claims");
    const id = newId("sq");
    await c.env.DB.prepare(
      `INSERT INTO service_quotes (id, user_id, materials_cents, design_cents, approvals_cents, contingency_cents, labour_cents, low_cents, high_cents, status, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    )
      .bind(
        id,
        claims?.role === "customer" ? claims.sub : null,
        materialsCents,
        designHigh,
        approvalsHigh,
        contingencyHigh,
        labourHigh,
        lowCents,
        highCents,
        "draft",
        nowIso(),
      )
      .run();
    return c.json(
      {
        id,
        materialsCents,
        selected: { design, approvals, contingency, labour },
        ranges: {
          design: { lowCents: designLow, highCents: designHigh },
          approvals: { lowCents: approvalsLow, highCents: approvalsHigh },
          contingency: { lowCents: contingencyLow, highCents: contingencyHigh },
          labour: { lowCents: labourLow, highCents: labourHigh },
        },
        lowCents,
        highCents,
        status: "draft",
        note: "Ranges are prototype rules from the blueprint. The sales team confirms the final quote.",
      },
      201,
    );
  })
  .get("/quotes/:id", async (c) => {
    const quote = await c.env.DB.prepare("SELECT * FROM service_quotes WHERE id=?")
      .bind(c.req.param("id"))
      .first<Record<string, unknown>>();
    if (!quote) return c.json(errorEnvelope("not_found", "service quote not found", c.get("requestId")), 404);
    return c.json(quote);
  })
  .post("/quotes/:id/send", async (c) => {
    const quote = await c.env.DB.prepare("SELECT id FROM service_quotes WHERE id=?").bind(c.req.param("id")).first<{ id: string }>();
    if (!quote) return c.json(errorEnvelope("not_found", "service quote not found", c.get("requestId")), 404);
    await c.env.DB.prepare("UPDATE service_quotes SET status=? WHERE id=?").bind("sent", quote.id).run();
    return c.json({ id: quote.id, status: "sent", note: "Sent to the sales team. A sales agent will call within one working day." });
  })
  .post("/quotes/:id/quotation", async (c) => {
    const body = (await c.req.json().catch(() => null)) as { filename?: unknown } | null;
    const filename = typeof body?.filename === "string" ? body.filename.trim().slice(0, 160) : "";
    if (!filename) return c.json(errorEnvelope("invalid_request", "filename is required", c.get("requestId")), 400);
    const quote = await c.env.DB.prepare("SELECT id FROM service_quotes WHERE id=?").bind(c.req.param("id")).first<{ id: string }>();
    if (!quote) return c.json(errorEnvelope("not_found", "service quote not found", c.get("requestId")), 404);
    const lines = [
      { productId: "ibr", description: "IBR roof sheet 0.5 mm x 6 m", quantity: 30 },
      { productId: "timber", description: "Timber purlin", quantity: 12 },
      { productId: "screws", description: "Roof screws 65 mm box of 100", quantity: 3 },
    ];
    await c.env.DB.prepare("UPDATE service_quotes SET status=?, quotation_filename=?, parsed_lines_json=? WHERE id=?")
      .bind("quotation_read", filename, JSON.stringify(lines), quote.id)
      .run();
    return c.json({
      id: quote.id,
      status: "quotation_read",
      filename,
      lines,
      note: "Simulated read. A human confirms every line before it enters the PAC.",
    });
  });
