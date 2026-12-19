import type { APIRoute } from "astro";
import { isLang } from "../../i18n/index.ts";
import { field } from "../../lib/http.ts";

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const form = await request.formData();
  const lang = field(form, "lang", 2);
  if (!isLang(lang)) return new Response("lang is required", { status: 400 });
  const requested = field(form, "next", 300) ?? "/";
  const next = requested.startsWith("/") && !requested.startsWith("//") ? requested : "/";
  cookies.set("csms_lang", lang, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: import.meta.env.PROD,
    maxAge: 60 * 60 * 24 * 365,
  });
  return redirect(next, 303);
};
