import type { APIRoute } from "astro";
import { getLang } from "../../../i18n/index.ts";
import { api } from "../../../lib/api.ts";
import { readCart } from "../../../lib/cart.ts";
import { field } from "../../../lib/http.ts";

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const form = await request.formData();
  const email = field(form, "email", 160).toLowerCase();
  const consent = form.get("consent") === "on";
  if (!consent || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return redirect("/cart?reminder=error", 303);
  try {
    await api("/v1/cart/reminders", {
      method: "POST",
      body: JSON.stringify({ email, lines: readCart(cookies), consent: true, locale: getLang(cookies) }),
    });
    return redirect("/cart?reminder=sent", 303);
  } catch {
    return redirect("/cart?reminder=error", 303);
  }
};
