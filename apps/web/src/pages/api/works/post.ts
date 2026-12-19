import type { APIRoute } from "astro";
import { api } from "../../../lib/api.ts";
import { field } from "../../../lib/http.ts";
import { sessionToken } from "../../../lib/session.ts";

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const token = sessionToken(cookies);
  if (!token) return redirect("/account?next=/services/small-works", 303);
  const form = await request.formData();
  const title = field(form, "title", 120);
  const town = field(form, "town", 80);
  const budgetCents = Math.round(Number(form.get("budget") ?? 0) * 100);
  if (!title || !town || budgetCents <= 0) return new Response("title, town and budget are required", { status: 400 });
  await api("/v1/works", { method: "POST", token, body: JSON.stringify({ title, town, budgetCents }) }).catch(() => undefined);
  return redirect("/services/small-works", 303);
};
