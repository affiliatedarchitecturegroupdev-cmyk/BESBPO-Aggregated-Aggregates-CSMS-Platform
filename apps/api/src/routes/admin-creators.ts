import { creatorPayoutPaySchema, creatorPayoutPrepareSchema, creatorStatusWriteSchema, errorEnvelope, parse } from "@csms/shared";
import { localeFromLanguage } from "@csms/shared/emails";
import { Hono } from "hono";
import { adminEarnings, adminListCreators, CreatorError, confirmEarning, setCreatorStatus } from "../creators.ts";
import { queueEmail } from "../email.ts";
import type { AppBindings } from "../env.ts";
import { actor, requireAction, requireStaff } from "../middleware/auth.ts";
import { notify, queueWhatsApp } from "../notifications.ts";
import { approvePayout, listPayouts, payoutBankDetails, payPayout, preparePayout, verifyBankAccount } from "../payouts.ts";

const failure = (
  c: { json: (body: unknown, status: 400 | 403 | 404 | 409) => Response; get: (key: "requestId") => string },
  error: unknown,
): Response => {
  if (error instanceof CreatorError) return c.json(errorEnvelope(error.code, error.message, c.get("requestId")), error.status);
  throw error;
};

export const adminCreators = new Hono<AppBindings>()
  .use("*", requireStaff)
  .get("/creators", requireAction("view"), async (c) => c.json({ items: await adminListCreators(c.env.DB) }))
  .get("/earnings", requireAction("view"), async (c) => {
    const status = c.req.query("status");
    const allowed = status === "confirmed" || status === "paid" ? status : "pending";
    return c.json({ items: await adminEarnings(c.env.DB, allowed) });
  })
  .post("/creators/:id/status", requireAction("moderate"), async (c) => {
    const parsed = parse(creatorStatusWriteSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    if (parsed.value.status === "pending") {
      return c.json(errorEnvelope("invalid_request", "creators can only be activated or suspended here", c.get("requestId")), 400);
    }
    const who = actor(c);
    try {
      await setCreatorStatus(c.env.DB, who.id, who.role, c.req.param("id"), parsed.value.status);
      if (parsed.value.status === "active") {
        const creator = await c.env.DB.prepare(
          "SELECT c.handle, u.email, u.full_name FROM creators c JOIN users u ON u.id=c.user_id WHERE c.id=?",
        )
          .bind(c.req.param("id"))
          .first<{ handle: string; email: string; full_name: string | null }>();
        if (creator) {
          const row = await c.env.DB.prepare("SELECT user_id FROM creators WHERE id=?")
            .bind(c.req.param("id"))
            .first<{ user_id: string }>();
          if (row) {
            await notify(c.env, {
              userId: row.user_id,
              kind: "creator",
              title: "You are a creator",
              body: `@${creator.handle} is live. Create referral links and start earning.`,
              href: "/creators/dashboard",
            }).catch(() => undefined);
          }
        }
        if (creator?.email) {
          await queueEmail(c.env, {
            to: creator.email,
            template: "creator_approved",
            locale: localeFromLanguage(c.req.header("accept-language")),
            data: {
              name: creator.full_name ?? creator.email.split("@")[0],
              handle: creator.handle,
              url: `${c.env.PUBLIC_WEB_URL ?? new URL(c.req.url).origin}/creators/dashboard`,
            },
          }).catch(() => undefined);
        }
      }
      return c.json({ ok: true, status: parsed.value.status });
    } catch (error) {
      return failure(c, error);
    }
  })
  .get("/payouts", requireAction("view"), async (c) => {
    return c.json({ items: await listPayouts(c.env.DB, c.req.query("status")) });
  })
  .post("/payouts/prepare", requireAction("prepareeft"), async (c) => {
    const parsed = parse(creatorPayoutPrepareSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const who = actor(c);
    try {
      return c.json(await preparePayout(c.env.DB, who.id, who.role, parsed.value), 201);
    } catch (error) {
      return failure(c, error);
    }
  })
  .post("/payouts/:id/approve", requireAction("approveeft"), async (c) => {
    const who = actor(c);
    try {
      await approvePayout(c.env.DB, who.id, who.role, c.req.param("id"));
      return c.json({ ok: true, status: "approved" });
    } catch (error) {
      return failure(c, error);
    }
  })
  .post("/payouts/:id/pay", requireAction("payprepare"), async (c) => {
    const parsed = parse(creatorPayoutPaySchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const who = actor(c);
    try {
      await payPayout(c.env.DB, who.id, who.role, c.req.param("id"), parsed.value.paymentReference);
      const payout = await c.env.DB.prepare(
        `SELECT p.amount_cents, p.period_start, u.email, u.full_name
         FROM creator_payouts p JOIN creators c ON c.id=p.creator_id JOIN users u ON u.id=c.user_id WHERE p.id=?`,
      )
        .bind(c.req.param("id"))
        .first<{ amount_cents: number; period_start: string; email: string; full_name: string | null }>();
      if (payout) {
        const creator = await c.env.DB.prepare(
          "SELECT c.user_id, u.mobile FROM creator_payouts p JOIN creators c ON c.id=p.creator_id JOIN users u ON u.id=c.user_id WHERE p.id=?",
        )
          .bind(c.req.param("id"))
          .first<{ user_id: string; mobile: string | null }>();
        if (creator) {
          await notify(c.env, {
            userId: creator.user_id,
            kind: "creator",
            title: "Creator payout sent",
            body: `R${(payout.amount_cents / 100).toFixed(2)} for ${payout.period_start.slice(0, 7)} was sent. Reference ${parsed.value.paymentReference}.`,
            href: "/creators/dashboard",
          }).catch(() => undefined);
          if (creator.mobile) {
            await queueWhatsApp(c.env, {
              to: creator.mobile,
              template: "creator_payout",
              locale: localeFromLanguage(c.req.header("accept-language")),
              parameters: [
                payout.full_name ?? "creator",
                `R${(payout.amount_cents / 100).toFixed(2)}`,
                payout.period_start.slice(0, 7),
                parsed.value.paymentReference,
              ],
            }).catch(() => undefined);
          }
        }
      }
      if (payout?.email) {
        await queueEmail(c.env, {
          to: payout.email,
          template: "creator_payout_paid",
          locale: localeFromLanguage(c.req.header("accept-language")),
          data: {
            name: payout.full_name ?? payout.email.split("@")[0],
            amountCents: payout.amount_cents,
            period: payout.period_start.slice(0, 7),
            reference: parsed.value.paymentReference,
            url: `${c.env.PUBLIC_WEB_URL ?? new URL(c.req.url).origin}/creators/dashboard`,
          },
        }).catch(() => undefined);
      }
      return c.json({ ok: true, status: "paid" });
    } catch (error) {
      return failure(c, error);
    }
  })
  .get("/payouts/:id/bank", requireAction("prepareeft"), async (c) => {
    const who = actor(c);
    const secret = c.env.PAYOUT_SECRET ?? c.env.SESSION_SECRET ?? (c.env.ENVIRONMENT === "production" ? "" : "dev-only-change-me");
    if (!secret) return c.json(errorEnvelope("internal_error", "payout encryption is not configured", c.get("requestId")), 400);
    try {
      return c.json(await payoutBankDetails(c.env.DB, who.id, who.role, c.req.param("id"), secret));
    } catch (error) {
      return failure(c, error);
    }
  })
  .post("/creators/:id/bank-account/verify", requireAction("prepareeft"), async (c) => {
    const who = actor(c);
    try {
      return c.json(await verifyBankAccount(c.env.DB, who.id, who.role, c.req.param("id")));
    } catch (error) {
      return failure(c, error);
    }
  })
  .post("/earnings/:id/confirm", requireAction("moderate"), async (c) => {
    const who = actor(c);
    try {
      await confirmEarning(c.env.DB, who.id, who.role, c.req.param("id"));
      const earning = await c.env.DB.prepare(
        `SELECT o.order_ref, e.amount_cents, u.email, u.full_name
         FROM earnings e JOIN orders o ON o.id=e.order_id JOIN creators c ON c.id=e.creator_id JOIN users u ON u.id=c.user_id
         WHERE e.id=?`,
      )
        .bind(c.req.param("id"))
        .first<{ order_ref: string; amount_cents: number; email: string; full_name: string | null }>();
      if (earning) {
        const creator = await c.env.DB.prepare("SELECT c.user_id FROM earnings e JOIN creators c ON c.id=e.creator_id WHERE e.id=?")
          .bind(c.req.param("id"))
          .first<{ user_id: string }>();
        if (creator) {
          await notify(c.env, {
            userId: creator.user_id,
            kind: "creator",
            title: "Creator reward confirmed",
            body: `R${(earning.amount_cents / 100).toFixed(2)} from order ${earning.order_ref} joins the next payout.`,
            href: "/creators/dashboard",
          }).catch(() => undefined);
        }
      }
      if (earning?.email) {
        await queueEmail(c.env, {
          to: earning.email,
          template: "creator_earning_confirmed",
          locale: localeFromLanguage(c.req.header("accept-language")),
          data: {
            name: earning.full_name ?? earning.email.split("@")[0],
            orderRef: earning.order_ref,
            amountCents: earning.amount_cents,
            url: `${c.env.PUBLIC_WEB_URL ?? new URL(c.req.url).origin}/creators/dashboard`,
          },
        }).catch(() => undefined);
      }
      return c.json({ ok: true, status: "confirmed" });
    } catch (error) {
      return failure(c, error);
    }
  });
