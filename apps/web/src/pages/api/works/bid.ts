import type { APIRoute } from "astro";
import { api } from "../../../lib/api.ts";
import { field } from "../../../lib/http.ts";
import { sessionToken } from "../../../lib/session.ts";

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const token = sessionToken(cookies);
  if (!token) return redirect("/account?next=/services/small-works", 303);
  const form = await request.formData();
  const jobId = field(form, "jobId", 80);
  const amountCents = Math.round(Number(form.get("amount") ?? 0) * 100);
  const days = Math.round(Number(form.get("days") ?? 0));
  const installer = field(form, "installer", 80);
  if (!jobId || amountCents <= 0 || days <= 0) return new Response("jobId, amount and days are required", { status: 400 });
  await api(`/v1/works/${encodeURIComponent(jobId)}/bids`, {
    method: "POST",
    token,
    body: JSON.stringify({ amountCents, days, installer }),
  }).catch(() => undefined);
  return redirect("/services/small-works", 303);
};
