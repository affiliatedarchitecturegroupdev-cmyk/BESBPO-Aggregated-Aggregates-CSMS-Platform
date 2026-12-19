import { defineMiddleware } from "astro:middleware";
import { readSession } from "./lib/session.ts";

const UNSAFE = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const isCrossSite = (request: Request, url: URL): boolean => {
  if (request.headers.get("sec-fetch-site") === "cross-site") return true;
  const origin = request.headers.get("origin");
  if (origin && origin !== "null") {
    try {
      return new URL(origin).host !== url.host;
    } catch {
      return true;
    }
  }
  const referer = request.headers.get("referer");
  if (!referer) return true;
  try {
    return new URL(referer).host !== url.host;
  } catch {
    return true;
  }
};

const headers = (secure: boolean): Record<string, string> => ({
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-resource-policy": "same-origin",
  "content-security-policy": [
    "default-src 'self'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "form-action 'self'",
    "img-src 'self' data: https:",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src https://fonts.gstatic.com",
    "script-src 'self' 'unsafe-inline'",
    "connect-src 'self' ws: wss:",
  ].join("; "),
  ...(secure ? { "strict-transport-security": "max-age=31536000; includeSubDomains" } : {}),
});

const withHeaders = (response: Response): Response => {
  for (const [name, value] of Object.entries(headers(import.meta.env.PROD))) response.headers.set(name, value);
  return response;
};

export const onRequest = defineMiddleware(async (context, next) => {
  if (UNSAFE.has(context.request.method) && isCrossSite(context.request, context.url)) {
    const reference = crypto.randomUUID().slice(0, 8).toUpperCase();
    return withHeaders(
      new Response(
        `<!doctype html><meta charset="utf-8"><title>Request rejected</title><h1>Request rejected</h1><p>Reference: ERR-${reference}</p><p>Start again from the console.</p>`,
        { status: 403, headers: { "content-type": "text/html; charset=utf-8" } },
      ),
    );
  }
  if (context.url.pathname === "/login") return withHeaders(await next());
  const session = await readSession(context.cookies);
  if (!session || session.role === "customer" || !session.amr?.includes("totp")) return withHeaders(context.redirect("/login"));
  context.locals.staff = session;
  return withHeaders(await next());
});
