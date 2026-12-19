import { defineMiddleware } from "astro:middleware";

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

const apiOrigin = (() => {
  try {
    if (import.meta.env.API_URL) return new URL(import.meta.env.API_URL).origin;
    return import.meta.env.DEV ? "http://127.0.0.1:8787" : "";
  } catch {
    return "";
  }
})();

const imageSources = ["'self'", "data:", "https:", ...(apiOrigin.startsWith("http:") ? [apiOrigin] : [])];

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
    `img-src ${imageSources.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "connect-src 'self' ws: wss:",
  ].join("; "),
  ...(secure ? { "strict-transport-security": "max-age=31536000; includeSubDomains" } : {}),
});

export const onRequest = defineMiddleware(async (context, next) => {
  if (UNSAFE.has(context.request.method) && isCrossSite(context.request, context.url)) {
    const reference = crypto.randomUUID().slice(0, 8).toUpperCase();
    return context.redirect(`/status/403?ref=ERR-${reference}`, 303);
  }
  const ref = context.url.searchParams.get("ref");
  if (ref && /^[A-Za-z0-9-]{3,40}$/.test(ref)) {
    context.cookies.set("csms_ref", ref, {
      httpOnly: true,
      sameSite: "lax",
      secure: import.meta.env.PROD,
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  }
  const response = await next();
  for (const [name, value] of Object.entries(headers(import.meta.env.PROD))) response.headers.set(name, value);
  return response;
});
