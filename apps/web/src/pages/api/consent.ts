import type { APIRoute } from "astro";
import { api } from "../../lib/api.ts";
import { CONSENT_COOKIE, consentCookieValue, safeNext } from "../../lib/consent.ts";
import { sessionToken } from "../../lib/session.ts";

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "save");
  const analytics = intent === "all" ? true : form.get("analytics") === "1";
  const marketing = intent === "all" ? true : form.get("marketing") === "1";
  const next = safeNext(form.get("next"));

  cookies.set(CONSENT_COOKIE, consentCookieValue({ analytics, marketing }), {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: import.meta.env.PROD,
    maxAge: 60 * 60 * 24 * 182,
  });

  const token = sessionToken(cookies);
  if (token) {
    await api("/v1/consent", {
      method: "POST",
      token,
      body: JSON.stringify({ analytics, marketing, source: intent === "banner" ? "banner" : "preferences" }),
    }).catch(() => undefined);
  }
  return redirect(next);
};
