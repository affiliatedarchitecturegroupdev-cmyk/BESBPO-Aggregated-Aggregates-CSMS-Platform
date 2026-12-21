import { errorEnvelope } from "@csms/shared";
import type { MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { AppBindings, Env } from "../env.ts";

const UNSAFE = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const IMAGE_UPLOAD = /^\/v1\/catalogue\/(?:products|classes)\/[^/]+\/image$/;
const DATASHEET_UPLOAD = /^\/v1\/catalogue\/admin\/products\/[^/]+\/datasheet$/;

/** Response headers for a JSON API. The storefront and console set their own CSP. */
export const securityHeaders: MiddlewareHandler<AppBindings> = async (c, next) => {
  c.header("x-content-type-options", "nosniff");
  c.header("x-frame-options", "DENY");
  c.header("referrer-policy", "no-referrer");
  c.header("permissions-policy", "camera=(), microphone=(), geolocation=(), payment=()");
  c.header("cross-origin-opener-policy", "same-origin");
  c.header("cross-origin-resource-policy", "same-origin");
  c.header("content-security-policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  if (c.env.ENVIRONMENT === "production") {
    c.header("strict-transport-security", "max-age=31536000; includeSubDomains");
  }
  await next();
};

/**
 * The API authenticates with bearer tokens, never cookies, so classic CSRF cannot mint a session.
 * These checks still reject cross-site form posts and non-JSON writes before a route sees them.
 */
export const csrfGuard: MiddlewareHandler<AppBindings> = async (c, next) => {
  if (!UNSAFE.has(c.req.method)) return next();
  const reference = c.get("requestId");
  if (c.req.header("sec-fetch-site") === "cross-site") {
    return c.json(errorEnvelope("forbidden", "cross-site request rejected", reference), 403);
  }
  const origin = c.req.header("origin");
  if (origin) {
    try {
      if (new URL(origin).host !== new URL(c.req.url).host) {
        return c.json(errorEnvelope("forbidden", "origin does not match this API", reference), 403);
      }
    } catch {
      return c.json(errorEnvelope("forbidden", "invalid origin", reference), 403);
    }
  }
  const contentType = c.req.header("content-type");
  const path = new URL(c.req.url).pathname;
  const multipartUpload = IMAGE_UPLOAD.test(path) && /^multipart\/form-data\b/i.test(contentType ?? "");
  const datasheetUpload = DATASHEET_UPLOAD.test(path) && /^application\/pdf\b/i.test(contentType ?? "");
  if (contentType && !/^application\/(?:[^;]+\+)?json\b/i.test(contentType) && !multipartUpload && !datasheetUpload) {
    return c.json(errorEnvelope("invalid_request", "writes must use application/json", reference), 415);
  }
  return next();
};

/** Caps request bodies so a hostile payload cannot exhaust isolate memory. Images get a larger, route-scoped cap. */
export const requestBodyLimit: MiddlewareHandler<AppBindings> = (c, next) => {
  const path = new URL(c.req.url).pathname;
  const maxSize = DATASHEET_UPLOAD.test(path) ? 8 * 1024 * 1024 : IMAGE_UPLOAD.test(path) ? 2 * 1024 * 1024 : 64 * 1024;
  return bodyLimit({
    maxSize,
    onError: (ctx) => ctx.json(errorEnvelope("invalid_request", "request body too large", ctx.get("requestId")), 413),
  })(c, next);
};

type Bucket = "general" | "search" | "poll" | "write";

const LIMITS: Record<Bucket, number> = {
  general: 300,
  search: 120,
  poll: 60,
  write: 60,
};

const WINDOW_MS = 60_000;

interface Counter {
  count: number;
  resetAt: number;
}

interface LimiterState {
  memory: Map<string, Counter>;
}

const limiters = new WeakMap<Env, LimiterState>();

const stateFor = (env: Env): LimiterState => {
  let state = limiters.get(env);
  if (!state) {
    state = { memory: new Map() };
    limiters.set(env, state);
  }
  return state;
};

const bucketFor = (method: string, path: string): Bucket => {
  if (method !== "GET" && method !== "HEAD") return "write";
  if (path.startsWith("/v1/catalogue")) return "search";
  if (/^\/v1\/loans\/[^/]+\/(?:status|bank-status|offers|offer-detail)$/.test(path)) return "poll";
  return "general";
};

const clientIp = (c: Parameters<MiddlewareHandler<AppBindings>>[0]): string =>
  c.req.header("cf-connecting-ip") ?? c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";

/**
 * Fixed-window limits per IP and bucket. KV makes the window shared across isolates when bound;
 * the in-memory map keeps local dev, tests and KV outages working.
 */
export const rateLimit: MiddlewareHandler<AppBindings> = async (c, next) => {
  if (c.req.method === "OPTIONS") return next();
  const bucket = bucketFor(c.req.method, new URL(c.req.url).pathname);
  const limit = LIMITS[bucket];
  const now = Date.now();
  const windowStart = Math.floor(now / WINDOW_MS) * WINDOW_MS;
  const resetAt = windowStart + WINDOW_MS;
  const account = c.get("claims")?.sub;
  const key = `${bucket}:${account ? `account:${account}` : `ip:${clientIp(c)}`}:${windowStart}`;
  const state = stateFor(c.env);

  let count = 0;
  let usedKv = false;
  if (c.env.KV) {
    try {
      const stored = Number((await c.env.KV.get(key)) ?? 0);
      count = Number.isFinite(stored) ? stored : 0;
      if (count < limit) {
        await c.env.KV.put(key, String(count + 1), { expirationTtl: 120 });
        count += 1;
      }
      usedKv = true;
    } catch {
      usedKv = false;
    }
  }
  if (!usedKv) {
    const entry = state.memory.get(key);
    if (!entry || entry.resetAt <= now) {
      state.memory.set(key, { count: 1, resetAt });
      count = 1;
    } else {
      entry.count += 1;
      count = entry.count;
    }
    if (state.memory.size > 5_000) {
      for (const [k, v] of state.memory) if (v.resetAt <= now) state.memory.delete(k);
    }
  }

  c.header("x-ratelimit-limit", String(limit));
  c.header("x-ratelimit-remaining", String(Math.max(limit - count, 0)));
  if (count > limit) {
    c.header("retry-after", String(Math.max(Math.ceil((resetAt - now) / 1000), 1)));
    return c.json(errorEnvelope("rate_limited", "too many requests, try again shortly", c.get("requestId")), 429);
  }
  return next();
};
