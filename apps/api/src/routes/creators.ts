import { creatorApplicationSchema, creatorBankAccountWriteSchema, creatorLinkWriteSchema, errorEnvelope, parse } from "@csms/shared";
import { localeFromLanguage } from "@csms/shared/emails";
import { Hono } from "hono";
import {
  applyCreator,
  CreatorError,
  createCreatorLink,
  creatorDashboard,
  deactivateCreatorLink,
  followCreator,
  getCreatorByHandle,
  listCreators,
  trackCreatorClick,
  unfollowCreator,
} from "../creators.ts";
import { upsertUser } from "../db.ts";
import { queueEmail } from "../email.ts";
import type { AppBindings } from "../env.ts";
import { requireCustomer } from "../middleware/auth.ts";
import { notify } from "../notifications.ts";
import { creatorStatements, saveBankAccount } from "../payouts.ts";

const failure = (
  c: { json: (body: unknown, status: 400 | 403 | 404 | 409) => Response; get: (key: "requestId") => string },
  error: unknown,
): Response => {
  if (error instanceof CreatorError) return c.json(errorEnvelope(error.code, error.message, c.get("requestId")), error.status);
  throw error;
};

export const creators = new Hono<AppBindings>()
  .get("/", async (c) => {
    const claims = c.get("claims");
    return c.json({ items: await listCreators(c.env.DB, claims?.role === "customer" ? claims.sub : undefined) });
  })
  .post("/apply", requireCustomer, async (c) => {
    const parsed = parse(creatorApplicationSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to apply", c.get("requestId")), 401);
    if (!claims.emailVerified) {
      return c.json(errorEnvelope("forbidden", "verify your email before applying", c.get("requestId")), 403);
    }
    await upsertUser(c.env.DB, {
      id: claims.sub,
      ...(claims.email ? { email: claims.email } : {}),
      ...(claims.name ? { name: claims.name } : {}),
    });
    try {
      const creator = await applyCreator(c.env.DB, claims.sub, parsed.value);
      await notify(c.env, {
        userId: claims.sub,
        kind: "creator",
        title: "Creator application received",
        body: `We received your application for @${creator.handle}.`,
        href: "/creators/dashboard",
      }).catch(() => undefined);
      if (claims.email) {
        await queueEmail(c.env, {
          to: claims.email,
          template: "creator_application_received",
          locale: localeFromLanguage(c.req.header("accept-language")),
          data: { name: claims.name ?? claims.email.split("@")[0], handle: creator.handle },
        }).catch(() => undefined);
      }
      return c.json(creator, 201);
    } catch (error) {
      return failure(c, error);
    }
  })
  .get("/me", requireCustomer, async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to continue", c.get("requestId")), 401);
    try {
      return c.json(await creatorDashboard(c.env.DB, claims.sub));
    } catch (error) {
      return failure(c, error);
    }
  })
  .get("/me/statements", requireCustomer, async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to continue", c.get("requestId")), 401);
    try {
      return c.json(await creatorStatements(c.env.DB, claims.sub));
    } catch (error) {
      return failure(c, error);
    }
  })
  .put("/me/bank-account", requireCustomer, async (c) => {
    const parsed = parse(creatorBankAccountWriteSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to continue", c.get("requestId")), 401);
    const secret = c.env.PAYOUT_SECRET ?? c.env.SESSION_SECRET ?? (c.env.ENVIRONMENT === "production" ? "" : "dev-only-change-me");
    if (!secret) return c.json(errorEnvelope("internal_error", "payout encryption is not configured", c.get("requestId")), 400);
    try {
      return c.json(await saveBankAccount(c.env.DB, claims.sub, parsed.value, secret));
    } catch (error) {
      return failure(c, error);
    }
  })
  .get("/me/links", requireCustomer, async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to continue", c.get("requestId")), 401);
    try {
      return c.json({ items: (await creatorDashboard(c.env.DB, claims.sub)).links });
    } catch (error) {
      return failure(c, error);
    }
  })
  .post("/me/links", requireCustomer, async (c) => {
    const parsed = parse(creatorLinkWriteSchema, await c.req.json().catch(() => null));
    if (!parsed.ok) return c.json(errorEnvelope("invalid_request", parsed.message, c.get("requestId")), 400);
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to continue", c.get("requestId")), 401);
    try {
      return c.json(await createCreatorLink(c.env.DB, claims.sub, parsed.value), 201);
    } catch (error) {
      return failure(c, error);
    }
  })
  .delete("/me/links/:id", requireCustomer, async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to continue", c.get("requestId")), 401);
    try {
      await deactivateCreatorLink(c.env.DB, claims.sub, c.req.param("id"));
      return c.json({ ok: true });
    } catch (error) {
      return failure(c, error);
    }
  })
  .post("/links/:code/click", async (c) => {
    try {
      return c.json(await trackCreatorClick(c.env.DB, c.req.param("code")));
    } catch (error) {
      return failure(c, error);
    }
  })
  .post("/:handle/follow", requireCustomer, async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to follow", c.get("requestId")), 401);
    try {
      return c.json(await followCreator(c.env.DB, claims.sub, c.req.param("handle")));
    } catch (error) {
      return failure(c, error);
    }
  })
  .delete("/:handle/follow", requireCustomer, async (c) => {
    const claims = c.get("claims");
    if (!claims) return c.json(errorEnvelope("unauthorised", "sign in to continue", c.get("requestId")), 401);
    try {
      return c.json(await unfollowCreator(c.env.DB, claims.sub, c.req.param("handle")));
    } catch (error) {
      return failure(c, error);
    }
  })
  .get("/:handle", async (c) => {
    const claims = c.get("claims");
    try {
      return c.json(await getCreatorByHandle(c.env.DB, c.req.param("handle"), claims?.role === "customer" ? claims.sub : undefined));
    } catch (error) {
      return failure(c, error);
    }
  });
